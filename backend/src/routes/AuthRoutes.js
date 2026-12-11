import { Router } from 'express';
import { register, login, logout, googleLogin, getMe, updateMe } from '../controllers/auth/AuthController.js';
import validate from '../middlewares/validate.js';
import { registerValidators, loginValidators, updateMeValidators } from '../validators/authValidators.js';
import { protect } from '../middlewares/authentification.js';
import {
  limiteConnexionIp,
  limiteConnexionCompte,
  limiteInscription,
  limiteGoogle,
  limiteOubliIp,
  limiteOubliAdresse,
  limiteReinitialisation,
  limiteChangementMotDePasse,
  limiteRenvoiVerification,
} from '../middlewares/limitesAuthentification.js';
import {
  motDePasseOublie,
  reinitialiserMotDePasse,
  changerMotDePasse,
  renvoyerVerification,
  verifierEmail,
  deconnecterAutresAppareils,
} from '../controllers/auth/CompteControleur.js';

const router = Router();

/* Limites anti force brute : par IP, et par compte visé pour la connexion (échecs uniquement) */
router.post('/register', limiteInscription,                        registerValidators, validate, register);
router.post('/login',    limiteConnexionIp, limiteConnexionCompte, loginValidators,    validate, login);
router.post('/logout',   logout);
router.post('/google',   limiteGoogle, googleLogin);
router.get('/me',        protect, getMe);
router.put('/me',        protect, updateMeValidators, validate, updateMe);

/* ── Sécurité du compte ───────────────────────────────────────────────────── */
router.post('/mot-de-passe-oublie',          limiteOubliIp, limiteOubliAdresse, motDePasseOublie);
router.post('/reinitialiser-mot-de-passe',   limiteReinitialisation, reinitialiserMotDePasse);
router.post('/verifier-email',               limiteReinitialisation, verifierEmail);
router.post('/verification-email',           protect, limiteRenvoiVerification, renvoyerVerification);
router.put('/mot-de-passe',                  protect, limiteChangementMotDePasse, changerMotDePasse);
router.post('/deconnexion-autres-appareils', protect, deconnecterAutresAppareils);

export default router;
