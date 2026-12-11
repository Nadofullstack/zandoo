import { limiteurDebit } from './limiteurDebit.js';
import { formeCanoniqueGmail } from '../utils/email.js';

/**
 * Clé de comptage d'une adresse : toutes les variantes Gmail d'une même boîte
 * (points, « +alias », googlemail.com) partagent un seul compteur, sinon un attaquant
 * obtiendrait 5 nouveaux essais par variante sur le même compte.
 */
const cleAdresse = (valeur) => {
  const email = String(valeur ?? '').trim().toLowerCase().replace(/\s+/g, '');
  if (!email) return '';
  return formeCanoniqueGmail(email) ?? email;
};

/**
 * Limites appliquées aux routes d'authentification.
 *
 * Deux niveaux pour la connexion :
 *  - par adresse IP : freine les attaques massives depuis une même machine ;
 *  - par compte (e-mail visé) : verrouille temporairement un compte
 *    après plusieurs mots de passe erronés, même si l'attaquant change d'IP.
 */

const MINUTE = 60 * 1000;

/** Identifiant de compte normalisé (e-mail en minuscules, sans espaces) */
const identifiantCompte = (req) => {
  const id = cleAdresse(req.body?.identifier);
  return id ? `compte:${id}` : null;
};

export const limiteConnexionIp = limiteurDebit({
  max: 20,
  fenetreMs: 15 * MINUTE,
  message: 'Trop de tentatives de connexion depuis cet appareil. Réessayez dans 15 minutes.',
});

export const limiteConnexionCompte = limiteurDebit({
  max: 5,
  fenetreMs: 15 * MINUTE,
  cle: identifiantCompte,
  compterEchecsSeulement: true,
  message: 'Trop de tentatives échouées sur ce compte. Par sécurité, réessayez dans 15 minutes.',
});

export const limiteInscription = limiteurDebit({
  max: 10,
  fenetreMs: 60 * MINUTE,
  message: "Trop d'inscriptions depuis cet appareil. Réessayez plus tard.",
});

export const limiteGoogle = limiteurDebit({
  max: 30,
  fenetreMs: 15 * MINUTE,
  message: 'Trop de tentatives de connexion. Réessayez dans quelques minutes.',
});

/** Activation des comptes livreurs (jeton dans l'URL + choix du mot de passe) */
export const limiteActivation = limiteurDebit({
  max: 10,
  fenetreMs: 15 * MINUTE,
  message: 'Trop de tentatives. Réessayez dans 15 minutes.',
});

/* ── Sécurité du compte ───────────────────────────────────────────────────── */

const adresseVisee = (req) => {
  const email = cleAdresse(req.body?.email);
  return email ? `oubli:${email}` : null;
};

/** Mot de passe oublié : par IP, et par adresse visée (évite d'inonder une boîte mail) */
export const limiteOubliIp = limiteurDebit({
  max: 10, fenetreMs: 60 * MINUTE,
  message: 'Trop de demandes de réinitialisation. Réessayez dans une heure.',
});
export const limiteOubliAdresse = limiteurDebit({
  max: 3, fenetreMs: 60 * MINUTE, cle: adresseVisee,
  message: 'Plusieurs e-mails ont déjà été envoyés à cette adresse. Vérifiez vos courriers indésirables ou réessayez dans une heure.',
});

export const limiteReinitialisation = limiteurDebit({
  max: 10, fenetreMs: 15 * MINUTE,
  message: 'Trop de tentatives. Réessayez dans 15 minutes.',
});

/** Actions d'un utilisateur connecté (clé = compte) */
export const limiteChangementMotDePasse = limiteurDebit({
  max: 5, fenetreMs: 15 * MINUTE, cle: (req) => `mdp:${req.user?._id}`, compterEchecsSeulement: true,
  message: 'Trop de tentatives de changement de mot de passe. Réessayez dans 15 minutes.',
});
export const limiteRenvoiVerification = limiteurDebit({
  max: 3, fenetreMs: 60 * MINUTE, cle: (req) => `verif:${req.user?._id}`,
  message: 'Plusieurs liens ont déjà été envoyés. Vérifiez vos courriers indésirables ou réessayez dans une heure.',
});
