import mongoose from 'mongoose';
import Produit, { FILTRE_PRODUIT_PUBLIC } from '../models/Produit.js';
import Categorie from '../models/Categorie.js';
import Vendeur from '../models/Vendeur.js';
import { idsVendeursApprouves } from './vendeursActifsService.js';

/**
 * Moteur de recherche du catalogue public.
 *
 * Filtres : mot-clé, catégorie (sous-catégories incluses), vendeur, localisation
 * (ville de la boutique), fourchette de prix ; tri et pagination.
 *
 * Sécurité :
 *  - les paramètres arrivent déjà validés et typés (validators/catalogueValidators.js) ;
 *  - toute valeur libre utilisée dans une expression régulière est échappée ;
 *  - seuls les produits publics de boutiques APPROUVÉES sont renvoyés : un vendeur
 *    suspendu ou en attente n'apparaît plus dans les résultats ;
 *  - les champs internes (notes admin, modération, historique) ne sortent jamais.
 *
 * Le prix filtré et trié est le prix réellement payé (`prixEffectif`) :
 * le prix promotionnel quand il existe, sinon le prix normal ; pour un produit
 * à combinaisons, le plus bas des combinaisons actives (« à partir de »), le
 * filtre tenant compte de toute la fourchette de prix.
 */

export const TRIS_CATALOGUE = ['pertinence', 'recent', 'prix_asc', 'prix_desc', 'nom_asc', 'note'];
export const LIMITE_MAX = 60;
const LIMITE_DEFAUT = 24;

/** Champs renvoyés pour une carte produit (liste blanche) */
const PROJECTION_CARTE = {
  nom: 1, slug: 1, photoCouverture: 1, variantesPhotos: 1,
  prix: 1, prixPromotionnel: 1, prixEffectif: 1, prixVariable: 1,
  categorie: 1, vendeur: 1, enStock: 1, statut: 1,
  noteMoyenne: 1, nombreAvis: 1, createdAt: 1, aCombinaisons: 1,
};

/** Prix payé : promo si valide (> 0 et < prix), sinon prix normal — même règle que prixPaye() */
const prixPayeExpr = (prix, promo) => ({
  $cond: [
    /* null / absent < 0 dans l'ordre BSON : `$gt 0` écarte aussi l'absence de promo */
    { $and: [{ $gt: [promo, 0] }, { $lt: [promo, prix] }] },
    promo,
    prix,
  ],
});

const EXPRESSION_PRIX_PRODUIT = prixPayeExpr('$prix', '$prixPromotionnel');

/**
 * Prix payés de chaque combinaison ACTIVE : son prix propre (et sa promo) s'il
 * existe, sinon le prix du produit. Tableau vide pour un produit sans combinaison.
 */
const EXPRESSION_PRIX_COMBINAISONS = {
  $map: {
    input: {
      $filter: { input: { $ifNull: ['$combinaisons', []] }, as: 'c', cond: { $ne: ['$$c.actif', false] } },
    },
    as: 'c',
    in: {
      $cond: [
        { $gt: ['$$c.prix', null] }, // prix propre renseigné
        prixPayeExpr('$$c.prix', '$$c.prixPromotionnel'),
        EXPRESSION_PRIX_PRODUIT,
      ],
    },
  },
};

export const echapperRegex = (texte) => String(texte).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Boutiques approuvées correspondant aux filtres vendeur / ville.
 * Retourne la liste d'identifiants à imposer à `produit.vendeur`.
 */
const resoudreVendeurs = async ({ vendeur, ville }) => {
  if (!vendeur && !ville) return idsVendeursApprouves();

  const filtre = { statut: 'approuve' };
  if (vendeur) {
    filtre.$or = mongoose.isObjectIdOrHexString(vendeur)
      ? [{ _id: vendeur }, { slug: vendeur.toLowerCase() }]
      : [{ slug: vendeur.toLowerCase() }];
  }
  if (ville) {
    /* Correspondance exacte, insensible à la casse ("cotonou" = "Cotonou") */
    filtre['adresse.ville'] = new RegExp(`^${echapperRegex(ville)}$`, 'i');
  }
  return Vendeur.distinct('_id', filtre);
};

/** Catégorie (id ou slug) + ses sous-catégories ; null si introuvable */
const resoudreCategories = async (valeur) => {
  const brut = String(valeur).trim();
  /* isObjectIdOrHexString et non isValidObjectId : ce dernier accepte toute
     chaîne de 12 caractères (ex. le slug « electronique ») */
  const categorie = mongoose.isObjectIdOrHexString(brut)
    ? await Categorie.findOne({ _id: brut, active: true }).select('_id').lean()
    : await Categorie.findOne({ slug: brut.toLowerCase(), active: true }).select('_id').lean();
  if (!categorie) return null;

  const sous = await Categorie.find({ parent: categorie._id, active: true }).select('_id').lean();
  return [categorie._id, ...sous.map((c) => c._id)];
};

const triMongo = (tri, avecTexte) => {
  switch (tri) {
    case 'prix_asc':  return { prixEffectif: 1, _id: 1 };
    case 'prix_desc': return { prixEffectif: -1, _id: 1 };
    case 'nom_asc':   return { nom: 1, _id: 1 };
    case 'note':      return { noteMoyenne: -1, nombreAvis: -1, _id: 1 };
    case 'recent':    return { createdAt: -1, _id: 1 };
    case 'pertinence':
    default:
      return avecTexte ? { score: -1, createdAt: -1, _id: 1 } : { createdAt: -1, _id: 1 };
  }
};

/** Exécute le pipeline et renvoie { produits, total } */
const executer = async ({ correspondance, prixMin, prixMax, tri, avecTexte, page, limite }) => {
  /* Fourchette du produit [prixEffectif ; prixMaxEffectif] : il correspond si elle
     chevauche celle demandée (un t-shirt de 3 000 à 6 000 FCFA ressort pour « ≤ 4 000 ») */
  const filtrePrix = {};
  if (prixMax !== undefined) filtrePrix.prixEffectif = { $lte: prixMax };
  if (prixMin !== undefined) filtrePrix.prixMaxEffectif = { $gte: prixMin };

  const pipeline = [
    { $match: correspondance }, // doit rester la 1re étape quand $text est utilisé
    {
      $addFields: {
        _prixCombinaisons: EXPRESSION_PRIX_COMBINAISONS,
        /* Score figé dans un champ : il reste ainsi disponible dans le $facet */
        ...(avecTexte ? { score: { $meta: 'textScore' } } : {}),
      },
    },
    {
      $addFields: {
        /* « À partir de » : prix le plus bas réellement payable */
        prixEffectif: {
          $cond: [{ $gt: [{ $size: '$_prixCombinaisons' }, 0] }, { $min: '$_prixCombinaisons' }, EXPRESSION_PRIX_PRODUIT],
        },
        prixMaxEffectif: {
          $cond: [{ $gt: [{ $size: '$_prixCombinaisons' }, 0] }, { $max: '$_prixCombinaisons' }, EXPRESSION_PRIX_PRODUIT],
        },
      },
    },
    { $addFields: { prixVariable: { $gt: ['$prixMaxEffectif', '$prixEffectif'] } } },
    ...(Object.keys(filtrePrix).length ? [{ $match: filtrePrix }] : []),
    {
      $facet: {
        produits: [
          { $sort: triMongo(tri, avecTexte) },
          { $skip: (page - 1) * limite },
          { $limit: limite },
          { $project: PROJECTION_CARTE },
        ],
        total: [{ $count: 'n' }],
      },
    },
  ];

  const [resultat] = await Produit.aggregate(pipeline);
  const produits = await Produit.populate(resultat.produits, [
    { path: 'categorie', select: 'nom slug' },
    { path: 'vendeur', select: 'nomEntreprise slug adresse.ville' },
  ]);
  return { produits, total: resultat.total[0]?.n ?? 0 };
};

/**
 * @param {object} f - filtres validés
 * @returns {Promise<{ produits: object[], pagination: object }>}
 */
export async function rechercherCatalogue(f) {
  const page   = f.page ?? 1;
  const limite = Math.min(f.limite ?? LIMITE_DEFAUT, LIMITE_MAX);
  const terme  = f.recherche?.trim() ?? '';
  const reponseVide = () => ({
    produits: [],
    pagination: { total: 0, page, limite, totalPages: 0 },
  });

  const [vendeurs, categories] = await Promise.all([
    resoudreVendeurs(f),
    f.categorie ? resoudreCategories(f.categorie) : Promise.resolve(undefined),
  ]);
  if (!vendeurs.length || categories === null) return reponseVide();

  const base = { ...FILTRE_PRODUIT_PUBLIC, vendeur: { $in: vendeurs } };
  if (categories) base.categorie = { $in: categories };

  const options = { prixMin: f.prixMin, prixMax: f.prixMax, tri: f.tri ?? 'pertinence', page, limite };

  let resultat;
  if (terme) {
    /* 1) Recherche plein texte (index français, classement par pertinence) */
    try {
      resultat = await executer({ ...options, correspondance: { ...base, $text: { $search: terme } }, avecTexte: true });
    } catch (erreur) {
      /* Index texte absent (ex. reconstruction au démarrage) : on passe au repli */
      if (erreur?.code !== 27 && !/text index/i.test(erreur?.message ?? '')) throw erreur;
      resultat = { produits: [], total: 0 };
    }

    /* 2) Repli sur une recherche partielle ("tel" → "téléphone") si rien n'est trouvé */
    if (resultat.total === 0 && terme.length >= 2) {
      const regex = new RegExp(echapperRegex(terme), 'i');
      resultat = await executer({
        ...options,
        correspondance: { ...base, $or: [{ nom: regex }, { reference: regex }, { 'combinaisons.reference': regex }] },
        avecTexte: false,
      });
    }
  } else {
    resultat = await executer({ ...options, correspondance: base, avecTexte: false });
  }

  return {
    produits: resultat.produits,
    pagination: {
      total: resultat.total,
      page,
      limite,
      totalPages: Math.ceil(resultat.total / limite),
    },
  };
}

/* ── Valeurs proposées dans les filtres (villes des boutiques actives) ───── */
const DUREE_CACHE_FILTRES_MS = 60 * 1000;
let cacheFiltres = { expire: 0, donnees: null };

export async function getOptionsFiltres() {
  if (!cacheFiltres.donnees || Date.now() > cacheFiltres.expire) {
    const villes = await Vendeur.distinct('adresse.ville', {
      statut: 'approuve',
      'adresse.ville': { $nin: [null, ''] },
    });
    /* Dédoublonnage insensible à la casse ("Cotonou" / "cotonou") */
    const uniques = new Map();
    for (const v of villes) {
      const propre = String(v).trim();
      const cle = propre.toLowerCase();
      if (propre && !uniques.has(cle)) uniques.set(cle, propre);
    }
    cacheFiltres = {
      donnees: { villes: [...uniques.values()].sort((a, b) => a.localeCompare(b, 'fr')) },
      expire: Date.now() + DUREE_CACHE_FILTRES_MS,
    };
  }
  return cacheFiltres.donnees;
}
