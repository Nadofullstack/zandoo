import api from './api';
import type {
  ModulesFinanciers,
  ParametresPlateforme,
  ParametresPublics,
  ReponseParametresAdmin,
} from '../types/parametres';
import type { FormuleAbonnement } from '../types/abonnement';

/* ── Public ───────────────────────────────────────────────────────────────── */

let cachePublic: Promise<ParametresPublics> | null = null;

/** Devise et pays actifs (mis en cache pour la session de navigation) */
export function getParametresPublics(): Promise<ParametresPublics> {
  if (!cachePublic) {
    cachePublic = api.get('/parametres')
      .then(({ data }) => data.data as ParametresPublics)
      .catch((e) => { cachePublic = null; throw e; });
  }
  return cachePublic;
}

/* ── Administration ───────────────────────────────────────────────────────── */

export async function getParametresAdmin(): Promise<ReponseParametresAdmin> {
  const { data } = await api.get('/admin/parametres');
  return data.data;
}

export interface ModificationParametres {
  paysActifs?: string[];
  modules?: Partial<ModulesFinanciers>;
  commission?: { tauxDefaut?: number; minimum?: number };
  abonnement?: { formules?: FormuleAbonnement[]; delaiGraceJours?: number };
  horsLigne?: { quotaMinutesParJour: number };
}

export async function modifierParametresAdmin(modif: ModificationParametres): Promise<ParametresPlateforme> {
  const { data } = await api.put('/admin/parametres', modif);
  cachePublic = null;
  return data.data.parametres;
}

/**
 * Attribue une formule à une boutique (paiement hors ligne, geste commercial).
 * formule 'gratuit' : retour immédiat à la formule gratuite.
 */
export async function attribuerAbonnementVendeur(vendeurId: string, formule: string, mois?: number, montant?: number) {
  const { data } = await api.put(`/admin/vendeurs/${vendeurId}/abonnement`, { formule, mois, montant });
  return { message: data.message as string, abonnement: data.data.abonnement as { formule: string; expireAt: string | null } };
}

/** Taux de commission propre à une boutique ; null = taux par défaut */
export async function modifierCommissionVendeur(vendeurId: string, taux: number | null) {
  const { data } = await api.patch(`/admin/vendeurs/${vendeurId}/commission`, { taux });
  return data.data.commission as { taux: number | null };
}
