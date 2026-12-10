import api from './api';
import type {
  ModulesFinanciers,
  ParametresPlateforme,
  ParametresPublics,
  ReponseParametresAdmin,
} from '../types/parametres';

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
}

export async function modifierParametresAdmin(modif: ModificationParametres): Promise<ParametresPlateforme> {
  const { data } = await api.put('/admin/parametres', modif);
  cachePublic = null;
  return data.data.parametres;
}

/** Taux de commission propre à une boutique ; null = taux par défaut */
export async function modifierCommissionVendeur(vendeurId: string, taux: number | null) {
  const { data } = await api.patch(`/admin/vendeurs/${vendeurId}/commission`, { taux });
  return data.data.commission as { taux: number | null };
}
