/**
 * Référentiel international (préparation V2 : plusieurs pays et devises).
 *
 * Liste FERMÉE : l'administration active des pays / devises parmi ces valeurs,
 * elle n'en invente pas. Codes ISO 3166-1 alpha-2 (pays) et ISO 4217 (devises).
 * En V1, seul le Bénin (XOF) est actif.
 */

export const DEVISES = Object.freeze({
  XOF: { code: 'XOF', nom: 'Franc CFA (UEMOA)',  symbole: 'FCFA', decimales: 0 },
  XAF: { code: 'XAF', nom: 'Franc CFA (CEMAC)',  symbole: 'FCFA', decimales: 0 },
  NGN: { code: 'NGN', nom: 'Naira nigérian',     symbole: '₦',    decimales: 2 },
  GHS: { code: 'GHS', nom: 'Cedi ghanéen',       symbole: 'GH₵',  decimales: 2 },
  GNF: { code: 'GNF', nom: 'Franc guinéen',      symbole: 'FG',   decimales: 0 },
  EUR: { code: 'EUR', nom: 'Euro',               symbole: '€',    decimales: 2 },
  USD: { code: 'USD', nom: 'Dollar américain',   symbole: '$',    decimales: 2 },
});

export const PAYS = Object.freeze({
  BJ: { code: 'BJ', nom: 'Bénin',         devise: 'XOF', indicatif: '+229' },
  TG: { code: 'TG', nom: 'Togo',          devise: 'XOF', indicatif: '+228' },
  CI: { code: 'CI', nom: "Côte d'Ivoire", devise: 'XOF', indicatif: '+225' },
  SN: { code: 'SN', nom: 'Sénégal',       devise: 'XOF', indicatif: '+221' },
  BF: { code: 'BF', nom: 'Burkina Faso',  devise: 'XOF', indicatif: '+226' },
  ML: { code: 'ML', nom: 'Mali',          devise: 'XOF', indicatif: '+223' },
  NE: { code: 'NE', nom: 'Niger',         devise: 'XOF', indicatif: '+227' },
  GW: { code: 'GW', nom: 'Guinée-Bissau', devise: 'XOF', indicatif: '+245' },
  NG: { code: 'NG', nom: 'Nigeria',       devise: 'NGN', indicatif: '+234' },
  GH: { code: 'GH', nom: 'Ghana',         devise: 'GHS', indicatif: '+233' },
  GN: { code: 'GN', nom: 'Guinée',        devise: 'GNF', indicatif: '+224' },
  CM: { code: 'CM', nom: 'Cameroun',      devise: 'XAF', indicatif: '+237' },
});

export const CODES_DEVISES = Object.keys(DEVISES);
export const CODES_PAYS = Object.keys(PAYS);

export const PAYS_DEFAUT = 'BJ';
export const DEVISE_DEFAUT = 'XOF';

/** Plafond du taux de commission accepté (en %) : protège d'une erreur de saisie */
export const TAUX_COMMISSION_MAX = 30;

/**
 * Devise d'un pays (option A du multi-devises : une boutique vend dans la devise
 * de son pays, sans conversion). Pays inconnu ou absent → devise par défaut.
 */
export function deviseDuPays(codePays) {
  return PAYS[codePays]?.devise ?? DEVISE_DEFAUT;
}

/** Code pays à partir d'un nom libre (« Bénin », « benin », « BJ ») ; null si inconnu */
export function codePaysDepuis(valeur) {
  const brut = String(valeur ?? '').trim();
  if (!brut) return null;
  if (PAYS[brut.toUpperCase()]) return brut.toUpperCase();
  const simple = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  const cible = simple(brut);
  return Object.values(PAYS).find((p) => simple(p.nom) === cible)?.code ?? null;
}

/** Devises dont le symbole se place avant le nombre (« ₦1 200,00 ») */
const SYMBOLE_AVANT = new Set(['NGN', 'GHS', 'USD']);

/** 12500 → « 12 500 FCFA » ; à utiliser dans les e-mails et notifications */
export function formatMontant(montant, codeDevise = DEVISE_DEFAUT) {
  const d = DEVISES[codeDevise] ?? DEVISES[DEVISE_DEFAUT];
  const nombre = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: d.decimales,
    maximumFractionDigits: d.decimales,
  }).format(Number(montant) || 0);
  return SYMBOLE_AVANT.has(d.code) ? `${d.symbole}${nombre}` : `${nombre} ${d.symbole}`;
}

/**
 * Arrondit un montant selon la devise (0 décimale pour le FCFA, 2 pour l'euro…).
 * Toujours utiliser cette fonction pour les montants calculés (commission, net…).
 */
export function arrondirMontant(montant, codeDevise = DEVISE_DEFAUT) {
  const decimales = DEVISES[codeDevise]?.decimales ?? 0;
  const facteur = 10 ** decimales;
  return Math.round((Number(montant) || 0) * facteur) / facteur;
}
