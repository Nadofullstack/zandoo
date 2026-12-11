/**
 * Validation des URL de médias (logo, bannière, photos, vidéo) enregistrées par
 * les vendeurs puis affichées à tous les visiteurs.
 *
 * Les fichiers sont toujours envoyés par les routes d'upload, qui renvoient une
 * URL https de NOTRE compte Cloudinary. Accepter n'importe quelle URL permettrait :
 *  - `javascript:` / `data:` (injection si l'URL finit dans un lien) ;
 *  - un pixel de suivi sur un serveur tiers (IP et navigateur de chaque visiteur) ;
 *  - du contenu interdit hébergé ailleurs, hors de toute modération ;
 *  - du contenu http (mixed content).
 */

const LONGUEUR_MAX = 500;

/** Nom du compte Cloudinary (absent en développement : on exige alors seulement https) */
const compteCloudinary = () => (process.env.CLOUDINARY_CLOUD_NAME ?? '').trim();

/**
 * @param {unknown} valeur
 * @returns {boolean} true si vide (champ facultatif) ou URL de média autorisée
 */
export function estUrlMediaAutorisee(valeur) {
  if (valeur === null || valeur === undefined || valeur === '') return true;
  if (typeof valeur !== 'string' || valeur.length > LONGUEUR_MAX) return false;

  let url;
  try {
    url = new URL(valeur);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return false;

  const compte = compteCloudinary();
  if (!compte) return true;

  return url.hostname === 'res.cloudinary.com' && url.pathname.startsWith(`/${compte}/`);
}

/** Validateur Mongoose réutilisable */
export const validateurUrlMedia = {
  validator: estUrlMediaAutorisee,
  message:   'Adresse de média invalide : utilisez l\'envoi de fichier de ZANDOO.',
};

/** Validateur Mongoose pour un tableau d'URL */
export const validateurListeUrlsMedia = {
  validator: (liste) => Array.isArray(liste) && liste.every(estUrlMediaAutorisee),
  message:   'Adresse de photo invalide : utilisez l\'envoi de fichier de ZANDOO.',
};
