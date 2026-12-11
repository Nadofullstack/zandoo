import { body } from 'express-validator';

export const loginValidators = [
  /* Connexion par e-mail uniquement : c'est le seul identifiant unique d'un compte
     (plusieurs comptes peuvent partager un numéro de téléphone). */
  body('identifier')
    .isString()
    .withMessage("L'adresse e-mail est requise")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("L'adresse e-mail est requise")
    .bail()
    .isLength({ max: 254 })
    .isEmail()
    .withMessage('Adresse e-mail invalide'),

  body('password')
    .isString()
    .withMessage('Le mot de passe est requis')
    .bail()
    .notEmpty()
    .withMessage('Le mot de passe est requis')
    .isLength({ max: 128 })
    .withMessage('Mot de passe trop long'),
];

/** Mise à jour du profil (PUT /api/auth/me) */
export const updateMeValidators = [
  body('fullName')
    .isString()
    .withMessage('Le nom complet est requis')
    .bail()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Le nom doit contenir entre 2 et 100 caractères'),

  body('phone')
    .optional({ values: 'falsy' })
    .isString()
    .withMessage('Numéro de téléphone invalide')
    .bail()
    .trim()
    .matches(/^\+?[0-9\s\-().]{7,25}$/)
    .withMessage('Numéro de téléphone invalide'),
];

export const registerValidators = [
  body('fullName')
    .trim()
    .notEmpty()
    .withMessage('Le nom complet est requis')
    .isLength({ min: 2, max: 100 })
    .withMessage('Le nom doit contenir entre 2 et 100 caractères'),

  /* Pas de normalizeEmail() : pour Gmail il retirait les points et les « +alias »,
     si bien que l'adresse enregistrée différait de celle tapée à la connexion
     et de celle renvoyée par Google (comptes en double, connexion impossible). */
  body('email')
    .isString()
    .withMessage("L'adresse e-mail est requise")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("L'adresse e-mail est requise")
    .bail()
    .isLength({ max: 254 })
    .isEmail()
    .withMessage('Adresse e-mail invalide')
    .toLowerCase(),

  body('phone')
    .isString()
    .withMessage('Le numéro de téléphone est requis')
    .bail()
    .trim()
    .notEmpty()
    .withMessage('Le numéro de téléphone est requis')
    /* Accepte le format E.164 (+22997000000) ou les formats locaux */
    .matches(/^\+?[0-9\s\-().]{7,25}$/)
    .withMessage('Numéro de téléphone invalide'),

  body('password')
    .isString()
    .withMessage('Le mot de passe est requis')
    .bail()
    .notEmpty()
    .withMessage('Le mot de passe est requis')
    .isLength({ min: 8, max: 128 })
    .withMessage('Le mot de passe doit contenir entre 8 et 128 caractères')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage(
      'Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre'
    ),
];
