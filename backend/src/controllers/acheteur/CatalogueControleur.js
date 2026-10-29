import mongoose from 'mongoose';
import Produit, { FILTRE_PRODUIT_PUBLIC } from '../../models/Produit.js';
import Categorie from '../../models/Categorie.js';

/**
 * Résout le paramètre « categorie » du catalogue : identifiant OU slug
 * (les liens /catalogue/categorie/:slug transmettent un slug).
 * Retourne null si la catégorie n'existe pas.
 */
const resoudreCategorie = async (valeur) => {
  const brut = String(valeur).trim();
  if (mongoose.isValidObjectId(brut)) return brut;
  const cat = await Categorie.findOne({ slug: brut.toLowerCase(), active: true }).select('_id').lean();
  return cat ? String(cat._id) : null;
};

/** Projection publique — on n'expose pas les champs internes admin */
const PROJECTION_PUBLIQUE = {
  motifRejet: 0,
  notesAdmin: 0,
  historiqueStatut: 0,
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/acheteur/produits
   Liste paginée des produits en stock avec filtres : catégorie, recherche,
   tri, fourchette de prix.
───────────────────────────────────────────────────────────────────────────── */
export const getProduits = async (req, res) => {
  try {
    const {
      categorie,
      recherche = '',
      tri = 'recent',        // recent | prix_asc | prix_desc | nom_asc
      prixMin,
      prixMax,
      page  = 1,
      limite = 100,
    } = req.query;

    /* Les produits en stock et à stock faible sont visibles */
    const filtre = { ...FILTRE_PRODUIT_PUBLIC };

    if (categorie) {
      const idCategorie = await resoudreCategorie(categorie);
      if (!idCategorie) {
        return res.status(200).json({
          success: true,
          data: { produits: [], pagination: { total: 0, page: 1, limite: Number(limite), totalPages: 0 } },
        });
      }
      /* Cherche aussi les produits des sous-catégories */
      const sousIds = await Categorie.find({ parent: idCategorie })
        .select('_id')
        .lean();
      const ids = [idCategorie, ...sousIds.map((c) => String(c._id))];
      filtre.categorie = { $in: ids };
    }

    if (recherche.trim()) {
      filtre.$text = { $search: recherche.trim() };
    }

    if (prixMin || prixMax) {
      filtre.prix = {};
      if (prixMin) filtre.prix.$gte = Number(prixMin);
      if (prixMax) filtre.prix.$lte = Number(prixMax);
    }

    const TRIS = {
      recent:    { createdAt: -1 },
      prix_asc:  { prix: 1 },
      prix_desc: { prix: -1 },
      nom_asc:   { nom: 1 },
    };
    const triMongo = TRIS[tri] ?? TRIS.recent;

    const saut = (Number(page) - 1) * Number(limite);

    const [produits, total] = await Promise.all([
      Produit.find(filtre, PROJECTION_PUBLIQUE)
        .populate('categorie', 'nom slug')
        .populate('vendeur', 'nomEntreprise')
        .sort(triMongo)
        .skip(saut)
        .limit(Number(limite))
        .lean(),
      Produit.countDocuments(filtre),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        produits,
        pagination: {
          total,
          page:       Number(page),
          limite:     Number(limite),
          totalPages: Math.ceil(total / Number(limite)),
        },
      },
    });
  } catch (erreur) {
    console.error('Erreur getProduits (acheteur):', erreur);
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
      .populate('vendeur', 'nomEntreprise logo slug')
      .lean();

    if (!produit) {
      return res.status(404).json({ success: false, message: 'Produit introuvable.' });
    }

    /* Produits similaires (même catégorie, jusqu'à 4) */
    const similaires = await Produit.find(
      { ...FILTRE_PRODUIT_PUBLIC, enStock: true, categorie: produit.categorie._id, _id: { $ne: produit._id } },
      PROJECTION_PUBLIQUE
    )
      .select('nom slug photoCouverture variantesPhotos prix prixPromotionnel categorie vendeur noteMoyenne nombreAvis')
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
  const [toutes, statsProduits] = await Promise.all([
    Categorie.find({ active: true })
      .select('nom slug icone image parent ordre')
      .sort({ ordre: 1, nom: 1 })
      .lean(),

    /* Par catégorie : nombre de produits visibles + photo du plus récent qui en a une */
    Produit.aggregate([
      { $match: FILTRE_PRODUIT_PUBLIC },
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

    /* Inclut les sous-catégories */
    const sousIds = await Categorie.find({ parent: categorie._id }).select('_id').lean();
    const ids = [String(categorie._id), ...sousIds.map((c) => String(c._id))];

    const { tri = 'recent', prixMin, prixMax, page = 1, limite = 20 } = req.query;

    const filtre = { ...FILTRE_PRODUIT_PUBLIC, categorie: { $in: ids } };
    if (prixMin || prixMax) {
      filtre.prix = {};
      if (prixMin) filtre.prix.$gte = Number(prixMin);
      if (prixMax) filtre.prix.$lte = Number(prixMax);
    }

    const TRIS = { recent: { createdAt: -1 }, prix_asc: { prix: 1 }, prix_desc: { prix: -1 }, nom_asc: { nom: 1 } };

    const saut = (Number(page) - 1) * Number(limite);
    const [produits, total] = await Promise.all([
      Produit.find(filtre, PROJECTION_PUBLIQUE)
        .populate('categorie', 'nom slug')
        .populate('vendeur', 'nomEntreprise')
        .sort(TRIS[tri] ?? TRIS.recent)
        .skip(saut)
        .limit(Number(limite))
        .lean(),
      Produit.countDocuments(filtre),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        categorie,
        produits,
        pagination: {
          total,
          page:       Number(page),
          limite:     Number(limite),
          totalPages: Math.ceil(total / Number(limite)),
        },
      },
    });
  } catch (erreur) {
    console.error('Erreur getProduitsParCategorie:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/acheteur/recherche?q=...
   Recherche plein texte sur nom, description, référence.
───────────────────────────────────────────────────────────────────────────── */
export const rechercherProduits = async (req, res) => {
  try {
    const { q = '', page = 1, limite = 20 } = req.query;

    if (!q.trim()) {
      return res.status(422).json({ success: false, message: 'Terme de recherche requis.' });
    }

    const filtre = { ...FILTRE_PRODUIT_PUBLIC, $text: { $search: q.trim() } };
    const saut = (Number(page) - 1) * Number(limite);

    const [produits, total] = await Promise.all([
      Produit.find(filtre, { ...PROJECTION_PUBLIQUE, score: { $meta: 'textScore' } })
        .populate('categorie', 'nom slug')
        .populate('vendeur', 'nomEntreprise')
        .sort({ score: { $meta: 'textScore' } })
        .skip(saut)
        .limit(Number(limite))
        .lean(),
      Produit.countDocuments(filtre),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        terme: q.trim(),
        produits,
        pagination: {
          total,
          page:       Number(page),
          limite:     Number(limite),
          totalPages: Math.ceil(total / Number(limite)),
        },
      },
    });
  } catch (erreur) {
    console.error('Erreur rechercherProduits:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};
