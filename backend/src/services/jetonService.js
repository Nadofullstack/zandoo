import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';

/**
 * Jetons de session (JWT en cookie httpOnly) et jetons à usage unique (e-mails).
 * Point d'entrée unique : toute connexion passe par poserSession().
 */

const NOM_COOKIE = 'token';
const DUREE_COOKIE_MS = 7 * 24 * 60 * 60 * 1000;

/* SameSite=None n'est accepté par les navigateurs qu'avec Secure (HTTPS) */
const optionsCookie = () => ({
  httpOnly: true,
  secure:   env.server.nodeEnv === 'production' || env.server.cookieSameSite === 'none',
  sameSite: env.server.cookieSameSite,
});

/** JWT de session : identifiant + version de session (révocation globale possible). */
export const genererJetonSession = (user) =>
  jwt.sign({ id: user._id, v: user.versionSession ?? 0 }, env.jwt.secret, { expiresIn: env.jwt.expiresIn });

/**
 * Ouvre une session : pose le cookie httpOnly (le jeton n'est jamais renvoyé dans le corps).
 * La durée du cookie suit l'expiration réelle du JWT (JWT_EXPIRES_IN) : avant, le cookie
 * vivait 7 jours même quand le jeton expirait au bout de 24 h, d'où des sessions
 * « fantômes » côté navigateur. Plafonnée à 7 jours.
 */
export const poserSession = (res, user) => {
  const jeton = genererJetonSession(user);
  const exp = jwt.decode(jeton)?.exp;
  const maxAge = exp ? Math.min(DUREE_COOKIE_MS, exp * 1000 - Date.now()) : DUREE_COOKIE_MS;
  return res.cookie(NOM_COOKIE, jeton, { ...optionsCookie(), maxAge });
};

export const effacerSession = (res) => res.clearCookie(NOM_COOKIE, optionsCookie());

/**
 * Vérifie un JWT de session et la version attendue.
 * @returns {{ id: string, v: number }} — lève une erreur si invalide.
 */
export const verifierJetonSession = (jeton) => jwt.verify(jeton, env.jwt.secret);

/** Une session est valide si elle porte la version courante du compte. */
export const sessionAJour = (payload, user) => (payload.v ?? 0) === (user.versionSession ?? 0);

/* ── Jetons à usage unique (lien de réinitialisation, vérification d'e-mail) ── */

export const hacherJeton = (jeton) => crypto.createHash('sha256').update(String(jeton)).digest('hex');

/** Jeton aléatoire envoyé par e-mail ; seule son empreinte est stockée en base. */
export const genererJetonUnique = () => {
  const jeton = crypto.randomBytes(32).toString('hex');
  return { jeton, empreinte: hacherJeton(jeton) };
};

/** Lien vers une page du front (CLIENT_URL) */
export const lienFront = (chemin) => `${(env.server.clientUrl || 'http://localhost:5173').replace(/\/$/, '')}${chemin}`;
