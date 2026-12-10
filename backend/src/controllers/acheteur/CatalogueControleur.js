import { matchedData } from 'express-validator';
import Produit, { FILTRE_PRODUIT_PUBLIC } from '../../models/Produit.js';
import Categorie from '../../models/Categorie.js';
import { rechercherCatalogue, getOptionsFiltres } from '../../services/rechercheProduitsService.js';
import { filtreProduitsPublics } from '../../services/vendeursActifsService.js';

/**
 * Paramètres de recherche validés et convertis par validators/catalogueValidators.js.
 * (Avec Express 5, req.query est en lecture seule : les valeurs nettoyées
 * ne sont disponibles que via matchedData.)
 */
const filtresValides = (req) => matchedData(req, { locations: ['query'], includeOptionals: false });

/** Projection publique — on n'expose pas les champs internes admin */
const PROJECTION_PUBLIQUE = {
  motifRejet: 0,
  notesAdmin: 0,
  historiqueStatut: 0,
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/acheteur/produits
   ?recherche=&categorie=&vendeur=&ville=&prixMin=&prixMax=&tri=&page=&limite=
   Liste paginée des produits publics de boutiques approuvées.
   Filtres : mot-clé, catégorie, boutique (slug ou id), localisation (ville
   de la boutique), prix réellement payé (promo incluse) ; tri.
───────────────────────────────────────────────────────────────────────────── */
export const getProduits = async (req, res) => {
  try {
    const data = await rechercherCatalogue(filtresValides(req));
    return res.status(200).json({ success: true, data });
  } catch (erreur) {
    console.error('Erreur getProduits (acheteur):', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/acheteur/produits/filtres
   Valeurs disponibles pour les filtres du catalogue (villes des boutiques).
───────────────────────────────────────────────────────────────────────────── */
export const getFiltresCatalogue = async (_req, res) => {
  try {
    return res.status(200).json({ success: true, data: await getOptionsFiltres() });
  } catch (erreur) {
    console.error('Erreur getFiltresCatalogue:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/acheteur/produits/:slug
   Détail d'un produit par son slug (URL SEO-friendly).
───────────────────────────────────────────────────────────────────────────── */
export const getProduitParSlug = async (req, res) => {
  try {
    const produit = await Produit.findOne(
      { slug: req.params.slug, ...FILTRE_PRODUIT_PUBLIC },
      PROJECTION_PUBLIQUE
    )
      .populate('categorie', 'nom slug attributs')
      .populate('vendeur', 'nomEntreprise logo slug statut')
      .lean();

    /* Boutique suspendue ou non approuvée : le produit n'est pas public */
    if (!produit || produit.vendeur?.statut !== 'approuve') {
      return res.status(404).json({ success: false, message: 'Produit introuvable.' });
    }
    delete produit.vendeur.statut;

    /* Combinaisons proposées à l'acheteur : actives uniquement, sans champ technique */
    produit.combinaisons = (produit.combinaisons ?? [])
      .filter((c) => c.actif !== false)
      .map(({ cle: _cle, actif: _actif, ...c }) => c);

    /* Produits similaires (même catégorie, boutiques approuvées, jusqu'à 4) */
    const similaires = await Produit.find(
      { ...(await filtreProduitsPublics()), enStock: true, categorie: produit.categorie._id, _id: { $ne: produit._id } },
      PROJECTION_PUBLIQUE
    )
      .select('nom slug photoCouverture variantesPhotos prix prixPromotionnel categorie vendeur noteMoyenne nombreAvis aCombinaisons')
      .populate('categorie', 'nom slug')
      .populate('vendeur', 'nomEntreprise')
      .limit(4)
      .lean();

    return res.status(200).json({
      success: true,
      data: { produit, similaires },
    });
  } catch (erreur) {
    console.error('Erreur getProduitParSlug:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/acheteur/categories
   Arborescence des catégories actives pour la navigation, enrichie pour la
   vitrine :
     - image          : visuel admin, sinon photo d'un produit récent de la catégorie
     - nombreProduits : produits visibles (sous-catégories incluses pour une racine)
     - pourVous       : sous-catégories les plus fournies (sélection d'accueil)
   Résultat mis en cache 60 s : la route est publique et appelée à chaque visite.
───────────────────────────────────────────────────────────────────────────── */
const DUREE_CACHE_CATEGORIES_MS = 60 * 1000;
const NB_POUR_VOUS = 18;
let cacheCategories = { expire: 0, donnees: null };

const construireVitrineCategories = async () => {
  /* Compteurs et visuels calculés sur les seuls produits de boutiques approuvées */
  const filtrePublic = await filtreProduitsPublics();
  const [toutes, statsProduits] = await Promise.all([
    Categorie.find({ active: true })
      .select('nom slug icone image parent ordre')
      .sort({ ordre: 1, nom: 1 })
      .lean(),

    /* Par catégorie : nombre de produits visibles + photo du plus récent qui en a une */
    Produit.aggregate([
      { $match: filtrePublic },
      {
        $addFields: {
          aPhoto: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$photoCouverture', ''] } }, 0] }, 1, 0] },
        },
      },
      { $sort: { aPhoto: -1, createdAt: -1 } },
      {
        $group: {
          _id: '$categorie',
          nombre: { $sum: 1 },
          photo: { $first: { $cond: [{ $eq: ['$aPhoto', 1] }, '$photoCouverture', null] } },
        },
      },
    ]),
  ]);

  const stats = new Map(statsProduits.map((s) => [String(s._id), s]));
  const enrichir = (c) => {
    const st = stats.get(String(c._id));
    return {
      _id: c._id,
      nom: c.nom,
      slug: c.slug,
      icone: c.icone ?? null,
      image: c.image || st?.photo || null,
      nombreProduits: st?.nombre ?? 0,
    };
  };

  const sous = toutes.filter((c) => c.parent).map((c) => ({ ...enrichir(c), parent: String(c.parent) }));

  const arbre = toutes
    .filter((c) => !c.parent)
    .map((racine) => {
      const base = enrichir(racine);
      const enfants = sous
        .filter((sc) => sc.parent === String(racine._id))
        .map(({ parent: _p, ...sc }) => sc);
      /* Visuel de repli : celui de la sous-catégorie la plus fournie */
      const meilleurEnfant = [...enfants].sort((a, b) => b.nombreProduits - a.nombreProduits).find((e) => e.image);
      return {
        ...base,
        image: base.image || meilleurEnfant?.image || null,
        nombreProduits: base.nombreProduits + enfants.reduce((t, e) => t + e.nombreProduits, 0),
        sousCategories: enfants,
      };
    });

  /* « Pour vous » : sous-catégories (ou racines sans enfant) qui ont des produits, les plus fournies d'abord */
  const feuilles = [
    ...sous.map(({ parent: _p, ...sc }) => sc),
    ...arbre.filter((r) => r.sousCategories.length === 0).map(({ sousCategories: _s, ...r }) => r),
  ];
  const pourVous = feuilles
    .filter((c) => c.nombreProduits > 0)
    .sort((a, b) => b.nombreProduits - a.nombreProduits)
    .slice(0, NB_POUR_VOUS);

  return { categories: arbre, pourVous };
};

export const getCategories = async (_req, res) => {
  try {
    if (!cacheCategories.donnees || Date.now() > cacheCategories.expire) {
      cacheCategories = {
        donnees: await construireVitrineCategories(),
        expire: Date.now() + DUREE_CACHE_CATEGORIES_MS,
      };
    }
    return res.status(200).json({ success: true, data: cacheCategories.donnees });
  } catch (erreur) {
    console.error('Erreur getCategories (acheteur):', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* helper interne — icônes emoji par mot-clé */
const ICONES_CATEGORIES = [
  { mots: ['vêtement', 'vetement', 'habit', 'mode', 'tissu', 'robe', 'chemise', 'pantalon'], icone: '👗' },
  { mots: ['chaussure', 'sandale', 'botte', 'sneaker', 'basket'], icone: '👟' },
  { mots: ['électronique', 'electronique', 'téléphone', 'telephone', 'smartphone', 'mobile'], icone: '📱' },
  { mots: ['ordinateur', 'laptop', 'pc', 'informatique', 'tablette'], icone: '💻' },
  { mots: ['télévision', 'television', 'tv', 'écran', 'ecran'], icone: '📺' },
  { mots: ['alimentation', 'nourriture', 'repas', 'cuisine', 'épicerie', 'epicerie', 'boisson'], icone: '🍎' },
  { mots: ['beauté', 'beaute', 'cosmétique', 'cosmetique', 'parfum', 'maquillage', 'soin'], icone: '💄' },
  { mots: ['bijou', 'bijouterie', 'montre', 'collier', 'bague', 'bracelet'], icone: '💍' },
  { mots: ['meuble', 'décoration', 'decoration', 'maison', 'intérieur', 'interieur'], icone: '🛋️' },
  { mots: ['sport', 'fitness', 'gym', 'athletisme', 'athlétisme'], icone: '⚽' },
  { mots: ['jouet', 'jeux', 'enfant', 'bébé', 'bebe'], icone: '🧸' },
  { mots: ['livre', 'papeterie', 'bureau', 'scolaire', 'fourniture'], icone: '📚' },
  { mots: ['sac', 'sacoche', 'valise', 'bagage', 'cartable'], icone: '👜' },
  { mots: ['auto', 'voiture', 'moto', 'véhicule', 'vehicule', 'pièce', 'piece'], icone: '🚗' },
  { mots: ['santé', 'sante', 'pharmacie', 'médecine', 'medecine', 'hygiène', 'hygiene'], icone: '💊' },
  { mots: ['jardinage', 'plante', 'fleur', 'agriculture', 'jardin'], icone: '🌱' },
  { mots: ['musique', 'instrument', 'audio', 'casque', 'enceinte'], icone: '🎵' },
  { mots: ['photo', 'appareil', 'caméra', 'camera', 'photographie'], icone: '📷' },
  { mots: ['électroménager', 'electromenager', 'réfrigérateur', 'refrigerateur', 'lave', 'four', 'micro-onde'], icone: '🏠' },
  { mots: ['animal', 'animaux', 'pet', 'chien', 'chat', 'veterinaire'], icone: '🐾' },
];

/**
 * Génère un emoji icône à partir du nom d'une catégorie.
 * Retourne un emoji générique si aucun mot-clé ne correspond.
 */
export const genererIconeCategorie = (nomCategorie) => {
  const nomNormalise = nomCategorie.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const { mots, icone } of ICONES_CATEGORIES) {
    if (mots.some((mot) => nomNormalise.includes(mot))) return icone;
  }
  return '🛒'; // icône générique par défaut
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/acheteur/categories/:slug/produits
   Produits d'une catégorie donnée par son slug.
───────────────────────────────────────────────────────────────────────────── */
export const getProduitsParCategorie = async (req, res) => {
  try {
    const categorie = await Categorie.findOne({ slug: req.params.slug, active: true }).lean();
    if (!categorie) {
      return res.status(404).json({ success: false, message: 'Catégorie introuvable.' });
    }

    /* Sous-catégories incluses par le service de recherche */
    const { produits, pagination } = await rechercherCatalogue({
      ...filtresValides(req),
      categorie: String(categorie._id),
    });

    return res.status(200).json({ success: true, data: { categorie, produits, pagination } });
  } catch (erreur) {
    console.error('Erreur getProduitsParCategorie:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/acheteur/produits/recherche?q=...
   Recherche plein texte (nom, description, référence) avec repli partiel,
   et les mêmes filtres / tris que la liste.
───────────────────────────────────────────────────────────────────────────── */
export const rechercherProduits = async (req, res) => {
  try {
    const { q, ...filtres } = filtresValides(req);
    const { produits, pagination } = await rechercherCatalogue({ ...filtres, recherche: q });

    return res.status(200).json({ success: true, data: { terme: q, produits, pagination } });
  } catch (erreur) {
    console.error('Erreur rechercherProduits:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};
