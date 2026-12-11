/**
 * Recherche textuelle sûre à partir d'une saisie utilisateur.
 *
 * Ne jamais faire `new RegExp(req.query.recherche)` : un motif comme `(a+)+$`
 * bloque le serveur (ReDoS), un `(` provoque une erreur 500, et `.*` contourne
 * le filtre. Ici, le texte est :
 *   - accepté uniquement s'il s'agit d'une chaîne (`?recherche=a&recherche=b`
 *     donne un tableau : ignoré au lieu de faire planter la requête) ;
 *   - tronqué à une longueur maximale ;
 *   - échappé : chaque caractère est cherché littéralement.
 */

const LONGUEUR_MAX_DEFAUT = 100;

/** Échappe les caractères spéciaux des expressions régulières */
export const echapperRegex = (texte) => String(texte).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Texte de recherche nettoyé ('' si absent ou invalide) */
export const texteRecherche = (valeur, longueurMax = LONGUEUR_MAX_DEFAUT) =>
  typeof valeur === 'string' ? valeur.trim().slice(0, longueurMax) : '';

/**
 * Expression régulière « contient », insensible à la casse, ou null si la recherche est vide.
 * @param {unknown} valeur - typiquement req.query.recherche
 * @param {number} [longueurMax]
 * @returns {RegExp|null}
 */
export const motifRecherche = (valeur, longueurMax = LONGUEUR_MAX_DEFAUT) => {
  const texte = texteRecherche(valeur, longueurMax);
  return texte ? new RegExp(echapperRegex(texte), 'i') : null;
};
