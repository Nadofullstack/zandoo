import { body, param, query } from 'express-validator';

const TYPES_VALIDES   = ['banniere', 'mise_en_avant_produit', 'mise_en_avant_vendeur'];
const STATUTS_VALIDES = ['brouillon', 'active', 'pausee', 'expiree'];
/** Statuts que l'admin peut choisir (« expirée » est posé automatiquement par le serveur) */
const STATUTS_SAISIS  = ['brouillon', 'active', 'pausee'];
/**
 * Emplacements réellement affichés sur le site (voir vitrineService).
 * Les anciennes valeurs (sidebar, page_categorie, page_produit) restent lisibles
 * en base mais ne peuvent plus être choisies.
 */
export const EMPLACEMENTS_DIFFUSES = ['accueil_haut', 'accueil_milieu'];
const EMPLACEMENTS_CONNUS = [...EMPLACEMENTS_DIFFUSES, 'sidebar', 'page_categorie', 'page_produit'];

/* Un champ vide ('' ou null) est traité comme absent */
const facultatif = { values: 'falsy' };

export const validerIdPublicite = [
  param('id').isMongoId().withMessage('Identifiant invalide.'),
];

/** Champs communs à la création et à la modification (tous facultatifs ici) */
const validateursCommuns = [
  body('titre').optional().isString().trim()
    .notEmpty().withMessage('Le nom de la campagne est requis.')
    .isLength({ max: 150 }).withMessage('Le nom de la campagne ne peut pas dépasser 150 caractères.'),
  body('type').optional().isIn(TYPES_VALIDES).withMessage('Type de campagne invalide.'),
  body('emplacement').optional().isIn(EMPLACEMENTS_DIFFUSES).withMessage('Emplacement invalide.'),
  body('statut').optional().isIn(STATUTS_SAISIS).withMessage('Statut invalide.'),
  body('dateDebut').optional().isISO8601().withMessage('Date de début invalide.'),
  body('dateFin').optional().isISO8601().withMessage('Date de fin invalide.')
    .custom((fin, { req }) => {
      if (req.body.dateDebut && new Date(fin) < new Date(req.body.dateDebut)) {
        throw new Error('La date de fin doit être postérieure à la date de début.');
      }
      return true;
    }),
  body('imageUrl').optional(facultatif)
    .isURL({ protocols: ['https'], require_protocol: true }).withMessage("L'adresse de l'image est invalide (https requis)."),
  body('produit').optional(facultatif).isMongoId().withMessage('Produit invalide.'),
  body('vendeur').optional(facultatif).isMongoId().withMessage('Boutique invalide.'),
  body('lienCible').optional(facultatif).isString().trim()
    .custom((v) => /^\/(?!\/)/.test(v) || /^https?:\/\//i.test(v))
    .withMessage('Le lien doit être une page du site (/catalogue…) ou une adresse http(s).'),
  body('texteAlt').optional().isString().trim().isLength({ max: 200 }),
  body('accroche').optional().isString().trim().isLength({ max: 80 }).withMessage("L'accroche ne peut pas dépasser 80 caractères."),
  body('description').optional().isString().trim().isLength({ max: 160 }).withMessage('La description ne peut pas dépasser 160 caractères.'),
  body('libelleBouton').optional().isString().trim().isLength({ max: 30 }).withMessage('Le libellé du bouton ne peut pas dépasser 30 caractères.'),
  body('ordre').optional().isInt({ min: 0, max: 999 }).withMessage("La priorité doit être un nombre entre 0 et 999.").toInt(),
];

export const validerCreerPublicite = [
  body('titre').exists({ values: 'falsy' }).withMessage('Le nom de la campagne est requis.'),
  body('type').exists({ values: 'falsy' }).withMessage('Le type de campagne est requis.'),
  body('emplacement').exists({ values: 'falsy' }).withMessage("L'emplacement est requis."),
  body('dateDebut').exists({ values: 'falsy' }).withMessage('La date de début est requise.'),
  body('dateFin').exists({ values: 'falsy' }).withMessage('La date de fin est requise.'),
  ...validateursCommuns,
];

export const validerModifierPublicite = [
  param('id').isMongoId().withMessage('Identifiant invalide.'),
  ...validateursCommuns,
];

export const validerFiltresPublicites = [
  query('statut').optional().isIn(STATUTS_VALIDES),
  query('type').optional().isIn(TYPES_VALIDES),
  query('emplacement').optional().isIn(EMPLACEMENTS_CONNUS),
  query('page').optional().isInt({ min: 1 }),
  query('limite').optional().isInt({ min: 1, max: 100 }),
];
