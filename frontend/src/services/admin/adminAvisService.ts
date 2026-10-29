import api from '../api';
import type { AvisAdmin, ReponseListeAvisAdmin, StatutAvis } from '../../types/admin';

/** Avis clients pour la modération (filtres : statut, note). */
export async function getAvisAdmin(params: { statut?: StatutAvis; note?: number; page?: number; limite?: number } = {}): Promise<ReponseListeAvisAdmin> {
  const { data } = await api.get('/admin/avis', { params });
  return data;
}

/** Masque (motif conservé) ou republie un avis ; la note du produit est recalculée côté serveur. */
export async function modifierStatutAvis(id: string, statut: StatutAvis, motif = ''): Promise<AvisAdmin> {
  const { data } = await api.patch(`/admin/avis/${id}/statut`, { statut, motif });
  return data.data.avis;
}
