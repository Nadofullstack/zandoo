/**
 * Lecture sûre des paramètres de pagination (?page=&limite=).
 *
 * Sans plafond, `?limite=1000000` fait charger toute une collection en mémoire
 * (déni de service, extraction massive de données) et `?page=-1` ou `?limite=abc`
 * produit un skip négatif / NaN qui fait échouer la requête MongoDB (500).
 * Les valeurs invalides (tableau, texte, négatif, décimal) retombent sur les défauts.
 */

const PAGE_MAX = 10_000;

const entierPositif = (valeur) => {
  if (typeof valeur !== 'string' && typeof valeur !== 'number') return null;
  const n = Number(valeur);
  return Number.isInteger(n) && n >= 1 ? n : null;
};

/**
 * @param {object} query        req.query
 * @param {object} [options]
 * @param {number} [options.defaut=20] taille de page par défaut
 * @param {number} [options.max=100]   taille de page maximale
 * @returns {{ page: number, limite: number, saut: number }}
 */
export function lirePagination(query = {}, { defaut = 20, max = 100 } = {}) {
  const page   = Math.min(PAGE_MAX, entierPositif(query.page) ?? 1);
  const limite = Math.min(max, entierPositif(query.limite) ?? defaut);
  return { page, limite, saut: (page - 1) * limite };
}
