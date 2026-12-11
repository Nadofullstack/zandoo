import User from '../models/User.js';

/**
 * Recherche d'un compte par e-mail, compatible avec les anciens comptes Gmail.
 *
 * Historique : l'inscription utilisait autrefois normalizeEmail(), qui enregistrait
 * les adresses Gmail sans points ni « +alias » (jean.dupont+x@gmail.com → jeandupont@gmail.com).
 * Les nouveaux comptes sont enregistrés tels que tapés (en minuscules). Gmail ignorant
 * les points et les « +alias », toutes ces formes désignent la même boîte, donc le même
 * titulaire : on cherche d'abord l'adresse exacte, puis sa forme Gmail « canonique ».
 */

const DOMAINES_GMAIL = new Set(['gmail.com', 'googlemail.com']);

/** Adresse en minuscules sans espaces autour ; '' si ce n'est pas une chaîne */
export const nettoyerEmail = (email) => (typeof email === 'string' ? email.trim().toLowerCase() : '');

/**
 * Forme canonique Gmail (identique à l'ancien normalizeEmail) ou null si ce n'est
 * pas une adresse Gmail. L'adresse doit déjà être nettoyée.
 */
export const formeCanoniqueGmail = (email) => {
  const arobase = email.lastIndexOf('@');
  if (arobase <= 0) return null;
  const domaine = email.slice(arobase + 1);
  if (!DOMAINES_GMAIL.has(domaine)) return null;
  const local = email.slice(0, arobase).split('+')[0].replace(/\./g, '');
  return local ? `${local}@gmail.com` : null;
};

/**
 * Adresses à chercher, par ordre de priorité : exacte, puis canonique Gmail si différente.
 */
export const variantesEmail = (email) => {
  const exact = nettoyerEmail(email);
  if (!exact) return [];
  const canonique = formeCanoniqueGmail(exact);
  return canonique && canonique !== exact ? [exact, canonique] : [exact];
};

/**
 * Trouve le compte correspondant à un e-mail (adresse exacte en priorité).
 * @param {string} email
 * @param {object} [options]
 * @param {string} [options.select] - projection Mongoose (ex. '+password')
 * @param {object} [options.filtre] - conditions supplémentaires (ex. { isActive: true })
 * @returns {Promise<import('mongoose').Document|null>}
 */
export const trouverUtilisateurParEmail = async (email, { select, filtre = {} } = {}) => {
  for (const variante of variantesEmail(email)) {
    const requete = User.findOne({ ...filtre, email: variante });
    if (select) requete.select(select);
    const user = await requete;
    if (user) return user;
  }
  return null;
};

/** Vrai si un compte (autre que exclureId) utilise déjà cette adresse ou sa forme Gmail canonique */
export const emailDejaUtilise = async (email, exclureId) => {
  const variantes = variantesEmail(email);
  if (!variantes.length) return false;
  const filtre = { email: { $in: variantes } };
  if (exclureId) filtre._id = { $ne: exclureId };
  return Boolean(await User.exists(filtre));
};
