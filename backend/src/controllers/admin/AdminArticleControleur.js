import Article from '../../models/Article.js';
import { validationResult } from 'express-validator';
import { motifRecherche } from '../../utils/recherche.js';
import { lirePagination } from '../../utils/pagination.js';

function getErreurs(req) {
  const e = validationResult(req);
  return e.isEmpty() ? null : e.array();
}

/** 422 avec un message lisible (le premier problème) en plus du détail par champ */
const repondreErreurs = (res, errs) =>
  res.status(422).json({ success: false, message: errs[0]?.msg ?? 'Données invalides.', errors: errs });

/** Champs qu'un admin peut renseigner (jamais `vues`, `slug`, `auteur`…) */
const CHAMPS_ARTICLE = ['titre', 'resume', 'contenu', 'imageCouverture', 'categorieEditoriale',
  'tags', 'statut', 'publieAt', 'metaTitre', 'metaDescription'];

function lireChamps(corps) {
  const donnees = {};
  for (const c of CHAMPS_ARTICLE) if (corps[c] !== undefined) donnees[c] = corps[c];
  if (Array.isArray(donnees.tags)) {
    donnees.tags = [...new Set(donnees.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
  }
  if (donnees.imageCouverture === '') donnees.imageCouverture = null;
  if (donnees.publieAt === '') donnees.publieAt = null;
  return donnees;
}

/** Adresse unique dérivée du titre : « mon-article », puis « mon-article-2 »… */
async function slugUnique(titre) {
  const base = String(titre)
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80) || 'article';
  let slug = base;
  for (let n = 2; await Article.exists({ slug }); n += 1) slug = `${base}-${n}`;
  return slug;
}

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/admin/articles/statistiques
───────────────────────────────────────────────────────────────────────────── */
export const getStatistiquesArticles = async (_req, res) => {
  try {
    const [brouillons, publies, archives, total] = await Promise.all([
      Article.countDocuments({ statut: 'brouillon' }),
      Article.countDocuments({ statut: 'publie'    }),
      Article.countDocuments({ statut: 'archive'   }),
      Article.countDocuments(),
    ]);
    const aggr = await Article.aggregate([{ $group: { _id: null, vues: { $sum: '$vues' } } }]);
    const vues = aggr[0]?.vues ?? 0;

    return res.status(200).json({
      success: true,
      data: { statistiques: { brouillons, publies, archives, total, vues } },
    });
  } catch (err) {
    console.error('Erreur getStatistiquesArticles:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/admin/articles
───────────────────────────────────────────────────────────────────────────── */
export const getArticles = async (req, res) => {
  const errs = getErreurs(req);
  if (errs) return repondreErreurs(res, errs);

  try {
    const { statut, categorieEditoriale } = req.query;
    const { page, limite, saut } = lirePagination(req.query, { defaut: 15 });
    const filtre = {};
    if (statut)              filtre.statut              = statut;
    if (categorieEditoriale) filtre.categorieEditoriale = categorieEditoriale;
    const rx = motifRecherche(req.query.recherche);
    if (rx) filtre.$or = [{ titre: rx }, { tags: rx }];

    const [articles, total] = await Promise.all([
      Article.find(filtre, { contenu: 0 })
        .populate('auteur', 'fullName email')
        .sort({ createdAt: -1 })
        .skip(saut)
        .limit(limite)
        .lean(),
      Article.countDocuments(filtre),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        articles,
        pagination: { total, page, limite, totalPages: Math.ceil(total / limite) },
      },
    });
  } catch (err) {
    console.error('Erreur getArticles:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/admin/articles/:id
───────────────────────────────────────────────────────────────────────────── */
export const getArticleParId = async (req, res) => {
  const errs = getErreurs(req);
  if (errs) return repondreErreurs(res, errs);

  try {
    const article = await Article.findById(req.params.id)
      .populate('auteur', 'fullName email avatar')
      .lean();

    if (!article) return res.status(404).json({ success: false, message: 'Article introuvable.' });
    return res.status(200).json({ success: true, data: { article } });
  } catch (err) {
    console.error('Erreur getArticleParId:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   POST /api/admin/articles
───────────────────────────────────────────────────────────────────────────── */
export const creerArticle = async (req, res) => {
  const errs = getErreurs(req);
  if (errs) return repondreErreurs(res, errs);

  try {
    const donnees = lireChamps(req.body ?? {});
    /* Publié directement : la date de publication est celle du jour si aucune n'est donnée */
    if (donnees.statut === 'publie' && !donnees.publieAt) donnees.publieAt = new Date();

    const article = await Article.create({ ...donnees, slug: await slugUnique(donnees.titre), auteur: req.user._id });
    return res.status(201).json({ success: true, message: 'Article créé.', data: { article } });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ success: false, message: 'Un article porte déjà ce titre. Réessayez.' });
    }
    console.error('Erreur creerArticle:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   PUT /api/admin/articles/:id
───────────────────────────────────────────────────────────────────────────── */
export const modifierArticle = async (req, res) => {
  const errs = getErreurs(req);
  if (errs) return repondreErreurs(res, errs);

  try {
    const miseAJour = lireChamps(req.body ?? {});

    /* Première publication sans date choisie : on pose la date du jour
       (une date déjà enregistrée est conservée) */
    if (miseAJour.statut === 'publie' && !miseAJour.publieAt) {
      const actuel = await Article.findById(req.params.id).select('publieAt').lean();
      miseAJour.publieAt = actuel?.publieAt ?? new Date();
    }

    const article = await Article.findByIdAndUpdate(req.params.id, miseAJour, { returnDocument: 'after', runValidators: true })
      .populate('auteur', 'fullName email')
      .lean();

    if (!article) return res.status(404).json({ success: false, message: 'Article introuvable.' });
    return res.status(200).json({ success: true, message: 'Article mis à jour.', data: { article } });
  } catch (err) {
    console.error('Erreur modifierArticle:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   DELETE /api/admin/articles/:id
───────────────────────────────────────────────────────────────────────────── */
export const supprimerArticle = async (req, res) => {
  const errs = getErreurs(req);
  if (errs) return repondreErreurs(res, errs);

  try {
    const article = await Article.findByIdAndDelete(req.params.id);
    if (!article) return res.status(404).json({ success: false, message: 'Article introuvable.' });
    return res.status(200).json({ success: true, message: 'Article supprimé.' });
  } catch (err) {
    console.error('Erreur supprimerArticle:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};
