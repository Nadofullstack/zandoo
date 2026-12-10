import { query, param } from 'express-validator';
import { TRIS_CATALOGUE, LIMITE_MAX } from '../services/rechercheProduitsService.js';

/**
 * Validation des paramètres de recherche du catalogue public.
 *
 * Chaque paramètre doit être une chaîne simple : un objet ou un tableau
 * (ex. `?vendeur[$ne]=x`, tentative d'injection NoSQL) est refusé.
 * Les valeurs sont nettoyées puis converties (nombres, bornes).
 */

const PRIX_MAX = 1_000_000_000;
const SLUG_OU_ID = /^[a-zA-Z0-9-]{1,100}$/;
/* Lettres (accents compris), espaces, apostrophes, tirets, points */
const VILLE = /^[\p{L}\p{M}\s'’.-]{1,60}$/u;

const texte = (champ) => query(champ).optional({ values: 'falsy' }).isString().withMessage('Paramètre invalide.').bail().trim();

const filtresCommuns = [
  texte('categorie').matches(SLUG_OU_ID).withMessage('Catégorie invalide.'),
  texte('vendeur').matches(SLUG_OU_ID).withMessage('Boutique invalide.'),
  texte('ville').matches(VILLE).withMessage('Localisation invalide.'),

  query(['prixMin', 'prixMax'])
    .optional({ values: 'falsy' })
    .isFloat({ min: 0, max: PRIX_MAX }).withMessage('Le prix doit être un nombre positif.')
    .toFloat(),
  query('prixMax').custom((max, { req }) => {
    const min = Number(req.query.prixMin);
    if (max !== undefined && max !== '' && !Number.isNaN(min) && Number(max) < min) {
      throw new Error('Le prix maximum doit être supérieur au prix minimum.');
    }
    return true;
  }),

  query('tri')
    .optional({ values: 'falsy' })
    .isIn(TRIS_CATALOGUE).withMessage('Tri invalide.'),

  query('page')
    .optional({ values: 'falsy' })
    .isInt({ min: 1, max: 1000 }).withMessage('Page invalide.')
    .toInt(),
  query('limite')
    .optional({ values: 'falsy' })
    .isInt({ min: 1, max: LIMITE_MAX }).withMessage(`La limite doit être comprise entre 1 et ${LIMITE_MAX}.`)
    .toInt(),
];

/** GET /api/acheteur/produits */
export const validerListeProduits = [
  texte('recherche').isLength({ max: 80 }).withMessage('Recherche trop longue (80 caractères max).'),
  ...filtresCommuns,
];

/** GET /api/acheteur/produits/recherche */
export const validerRecherche = [
  query('q')
    .exists({ values: 'falsy' }).withMessage('Terme de recherche requis.').bail()
    .isString().withMessage('Paramètre invalide.').bail()
    .trim()
    .isLength({ min: 1, max: 80 }).withMessage('La recherche doit contenir entre 1 et 80 caractères.'),
  ...filtresCommuns,
];

/** GET /api/acheteur/produits/categories/:slug/produits */
export const validerProduitsCategorie = [
  param('slug').isString().trim().matches(SLUG_OU_ID).withMessage('Catégorie invalide.'),
  ...filtresCommuns,
];
