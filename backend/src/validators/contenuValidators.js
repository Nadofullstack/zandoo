import { body, param, query } from 'express-validator';
import { estUrlMediaAutorisee } from '../utils/urlsMedias.js';

/* ── Pages statiques ─────────────────────────────────────────────────── */
export const validerIdPage = [
  param('id').isMongoId().withMessage('Identifiant invalide.'),
];

export const validerCreerPage = [
  body('slug')
    .notEmpty().withMessage('Le slug est requis.')
    .matches(/^[a-z0-9-]+$/).withMessage('Slug invalide (lettres minuscules, chiffres, tirets).'),
  body('titre')
    .notEmpty().withMessage('Le titre est requis.')
    .isString().trim().isLength({ max: 200 }),
  body('contenu')
    .notEmpty().withMessage('Le contenu est requis.'),
  body('metaTitre').optional().isString().trim().isLength({ max: 70 }),
  body('metaDescription').optional().isString().trim().isLength({ max: 160 }),
  body('publiee').optional().isBoolean(),
  body('ordre').optional().isInt({ min: 0 }),
];

export const validerModifierPage = [
  param('id').isMongoId().withMessage('Identifiant invalide.'),
  body('titre').optional().isString().trim().isLength({ max: 200 }),
  body('contenu').optional().isString(),
  body('metaTitre').optional().isString().trim().isLength({ max: 70 }),
  body('metaDescription').optional().isString().trim().isLength({ max: 160 }),
  body('publiee').optional().isBoolean(),
  body('ordre').optional().isInt({ min: 0 }),
];

/* ── Articles blog ───────────────────────────────────────────────────── */
export const validerIdArticle = [
  param('id').isMongoId().withMessage('Identifiant invalide.'),
];

/* Règles communes à la création et à la modification d'un article */
const LONGUEUR_MAX_CONTENU = 100000;
const tagsValides = (tags) =>
  Array.isArray(tags) && tags.length <= 15 && tags.every((t) => typeof t === 'string' && t.trim().length <= 40);
/* Couverture affichée publiquement : uniquement une image de notre Cloudinary */
const couvertureValide = (url) => estUrlMediaAutorisee(url);

export const validerCreerArticle = [
  body('titre')
    .isString().withMessage('Le titre est requis.').bail()
    .trim().notEmpty().withMessage('Le titre est requis.')
    .isLength({ max: 200 }).withMessage('Titre trop long (200 caractères maximum).'),
  body('contenu')
    .isString().withMessage('Le contenu est requis.').bail()
    .trim().notEmpty().withMessage('Le contenu est requis.')
    .isLength({ max: LONGUEUR_MAX_CONTENU }).withMessage('Contenu trop long (100 000 caractères maximum).'),
  body('resume').optional().isString().trim().isLength({ max: 500 }).withMessage('Résumé trop long (500 caractères maximum).'),
  body('categorieEditoriale')
    .optional()
    .isIn(['actualite', 'conseil', 'mise_a_jour', 'autre']),
  body('statut').optional().isIn(['brouillon', 'publie', 'archive']),
  body('tags').optional().custom(tagsValides).withMessage('15 tags maximum, 40 caractères chacun.'),
  body('imageCouverture').optional({ nullable: true }).custom(couvertureValide).withMessage("Image de couverture invalide : utilisez l'envoi de fichier."),
  body('publieAt').optional({ nullable: true }).isISO8601().withMessage('Date de publication invalide.'),
  body('metaTitre').optional().isString().trim().isLength({ max: 70 }).withMessage('Méta-titre trop long (70 caractères maximum).'),
  body('metaDescription').optional().isString().trim().isLength({ max: 160 }).withMessage('Méta-description trop longue (160 caractères maximum).'),
];

export const validerModifierArticle = [
  param('id').isMongoId().withMessage('Identifiant invalide.'),
  body('titre').optional().isString().bail().trim().notEmpty().withMessage('Le titre est requis.')
    .isLength({ max: 200 }).withMessage('Titre trop long (200 caractères maximum).'),
  body('contenu').optional().isString().bail().trim().notEmpty().withMessage('Le contenu est requis.')
    .isLength({ max: LONGUEUR_MAX_CONTENU }).withMessage('Contenu trop long (100 000 caractères maximum).'),
  body('resume').optional().isString().trim().isLength({ max: 500 }).withMessage('Résumé trop long (500 caractères maximum).'),
  body('categorieEditoriale').optional().isIn(['actualite', 'conseil', 'mise_a_jour', 'autre']),
  body('statut').optional().isIn(['brouillon', 'publie', 'archive']),
  body('tags').optional().custom(tagsValides).withMessage('15 tags maximum, 40 caractères chacun.'),
  body('imageCouverture').optional({ nullable: true }).custom(couvertureValide).withMessage("Image de couverture invalide : utilisez l'envoi de fichier."),
  body('publieAt').optional({ nullable: true }).isISO8601().withMessage('Date de publication invalide.'),
  body('metaTitre').optional().isString().trim().isLength({ max: 70 }).withMessage('Méta-titre trop long (70 caractères maximum).'),
  body('metaDescription').optional().isString().trim().isLength({ max: 160 }).withMessage('Méta-description trop longue (160 caractères maximum).'),
];

export const validerFiltresArticles = [
  query('statut').optional().isIn(['brouillon', 'publie', 'archive']),
  query('categorieEditoriale').optional().isIn(['actualite', 'conseil', 'mise_a_jour', 'autre']),
  query('page').optional().isInt({ min: 1 }),
  query('limite').optional().isInt({ min: 1, max: 100 }),
];
