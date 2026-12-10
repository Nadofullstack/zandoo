/**
 * Formatage des montants selon la devise (préparation V2 multi-devises).
 *
 * Seul point d'entrée pour afficher un prix : ne jamais écrire « FCFA » en dur.
 * - formatMontant(m)          → dans la devise de la plateforme (chargée au démarrage)
 * - formatMontant(m, 'EUR')   → dans une devise précise (ex. celle figée sur une commande)
 * - symboleDevise()           → pour les libellés de champs : « Prix (FCFA) »
 */

import type { Devise } from '../types/parametres';

interface FormatDevise { symbole: string; decimales: number; avant?: boolean }

/** Valeurs connues (miroir de backend/src/config/referentiel.js), utilisées hors ligne */
const DEVISES: Record<string, FormatDevise> = {
  XOF: { symbole: 'FCFA', decimales: 0 },
  XAF: { symbole: 'FCFA', decimales: 0 },
  NGN: { symbole: '₦', decimales: 2, avant: true },
  GHS: { symbole: 'GH₵', decimales: 2, avant: true },
  GNF: { symbole: 'FG', decimales: 0 },
  EUR: { symbole: '€', decimales: 2 },
  USD: { symbole: '$', decimales: 2, avant: true },
};

/** Devise de la plateforme ; XOF tant que les paramètres ne sont pas chargés (= V1) */
let deviseCourante = 'XOF';

/** Appelé au démarrage avec la devise renvoyée par GET /api/parametres */
export function definirDeviseCourante(devise: Devise | string): void {
  if (typeof devise === 'string') {
    deviseCourante = devise.toUpperCase();
    return;
  }
  deviseCourante = devise.code;
  DEVISES[devise.code] = { ...DEVISES[devise.code], symbole: devise.symbole, decimales: devise.decimales };
}

export const getDeviseCourante = (): string => deviseCourante;

const format = (devise?: string | null): FormatDevise =>
  DEVISES[devise || deviseCourante] ?? { symbole: devise || deviseCourante, decimales: 0 };

/** Symbole seul, pour les libellés : « FCFA », « € »… */
export const symboleDevise = (devise?: string | null): string => format(devise).symbole;

/** 12500 → « 12 500 FCFA » ; 12.5 en EUR → « 12,50 € » */
export function formatMontant(montant: number, devise?: string | null): string {
  const d = format(devise);
  const nombre = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: d.decimales,
    maximumFractionDigits: d.decimales,
  }).format(Number(montant) || 0);
  return d.avant ? `${d.symbole}${nombre}` : `${nombre} ${d.symbole}`;
}
