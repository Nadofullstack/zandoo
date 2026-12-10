/**
 * Outils partagés pour les variantes de produit :
 *  - options     : [{ nom: 'Couleur', valeurs: ['Rouge', 'Bleu'] }]
 *  - combinaisons : chaque assemblage vendable (Rouge / M) avec son stock.
 *
 * Les règles (clé, prix payé) sont identiques à celles du serveur
 * (backend/src/models/Produit.js) : le serveur reste la référence.
 */

export interface ValeurOption { nom: string; valeur: string }
export interface Option { nom: string; valeurs: string[] }

interface AvecPrix { prix: number; prixPromotionnel?: number | null }
interface CombinaisonPrix { prix?: number | null; prixPromotionnel?: number | null }

/** Nombre maximum de combinaisons acceptées par le serveur */
export const MAX_COMBINAISONS = 100;

const normaliser = (s: string) => s.trim().toLowerCase();

/** Clé stable d'une combinaison, insensible à la casse */
export const cleCombinaison = (valeurs: ValeurOption[]) =>
  valeurs.map((v) => `${normaliser(v.nom)}=${normaliser(v.valeur)}`).join('|');

/** Libellé lisible, ex. "Rouge / M" */
export const libelleCombinaison = (valeurs: ValeurOption[]) => valeurs.map((v) => v.valeur).join(' / ');

/** Prix payé : prix propre de la combinaison (et sa promo) sinon ceux du produit */
export function prixPaye(produit: AvecPrix, combinaison?: CombinaisonPrix | null) {
  const aPrixPropre = combinaison?.prix !== null && combinaison?.prix !== undefined;
  const base  = aPrixPropre ? (combinaison!.prix as number) : produit.prix;
  const promo = aPrixPropre ? combinaison!.prixPromotionnel : produit.prixPromotionnel;
  const enPromo = !!promo && promo > 0 && promo < base;
  return { prix: enPromo ? (promo as number) : base, prixBarre: enPromo ? base : null };
}

/** Options exploitables (nom et au moins une valeur) */
export const optionsValides = (options: Option[]) =>
  options.filter((o) => o.nom.trim() && o.valeurs.length > 0);

/** Produit cartésien des options : toutes les combinaisons possibles */
export function produitCartesien(options: Option[]): ValeurOption[][] {
  return optionsValides(options).reduce<ValeurOption[][]>(
    (acc, option) => acc.flatMap((partielle) =>
      option.valeurs.map((valeur) => [...partielle, { nom: option.nom.trim(), valeur }])),
    [[]],
  ).filter((c) => c.length > 0);
}

/**
 * Régénère la liste des combinaisons quand les options changent, en CONSERVANT
 * celles qui existent déjà (stock, prix, référence, identifiant) : modifier les
 * options ne fait jamais perdre une saisie ni casser un panier.
 */
export function synchroniserCombinaisons<T extends { valeurs: ValeurOption[] }>(
  options: Option[],
  existantes: T[],
  creer: (valeurs: ValeurOption[]) => T,
): T[] {
  /* Association par les VALEURS (dans l'ordre des options) et non par le nom
     des options : renommer « Taille » en « Pointure » conserve les saisies */
  const cleValeurs = (valeurs: ValeurOption[]) => valeurs.map((v) => normaliser(v.valeur)).join('|');
  const parCle = new Map(existantes.map((c) => [cleValeurs(c.valeurs), c]));
  return produitCartesien(options).map((valeurs) => {
    const existante = parCle.get(cleValeurs(valeurs));
    /* Valeurs reprises des options (le nom ou la casse ont pu changer) */
    return existante ? { ...existante, valeurs } : creer(valeurs);
  });
}

/** Valeur d'une combinaison pour une option donnée */
export const valeurPour = (c: { valeurs: ValeurOption[] }, nomOption: string) =>
  c.valeurs.find((v) => normaliser(v.nom) === normaliser(nomOption))?.valeur;

/** La combinaison respecte-t-elle la sélection (en ignorant éventuellement une option) ? */
export const correspond = (c: { valeurs: ValeurOption[] }, selection: Record<string, string>, ignorer = '') =>
  Object.entries(selection).every(([nom, valeur]) =>
    nom === ignorer || normaliser(valeurPour(c, nom) ?? '') === normaliser(valeur));

/** Nombre de combinaisons que produiraient ces options */
export const nombreCombinaisons = (options: Option[]) =>
  optionsValides(options).reduce((n, o) => n * o.valeurs.length, optionsValides(options).length ? 1 : 0);
