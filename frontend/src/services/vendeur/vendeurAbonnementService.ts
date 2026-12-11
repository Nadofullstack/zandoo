import api from '../api';
import type { MonAbonnement, VerificationPaiementAbonnement } from '../../types/abonnement';

export async function getMonAbonnement(): Promise<MonAbonnement> {
  const { data } = await api.get('/vendeur/abonnement');
  return data.data;
}

/** Crée la transaction FedaPay et renvoie le lien de la page de paiement */
export async function payerAbonnement(formule: string, mois: number): Promise<string> {
  const { data } = await api.post('/vendeur/abonnement/paiement', { formule, mois });
  return data.data.urlPaiement;
}

/** Retour de FedaPay : le serveur relit le statut réel (jamais celui de l'URL) */
export async function verifierPaiementAbonnement(transactionId: string): Promise<VerificationPaiementAbonnement> {
  const { data } = await api.post(`/vendeur/abonnement/paiement/${encodeURIComponent(transactionId)}/verifier`);
  return data.data;
}

/** Met un produit en ligne (dans la limite de la formule) ou hors ligne */
export async function modifierVisibiliteProduit(produitId: string, visible: boolean): Promise<{ masque: boolean; message: string }> {
  const { data } = await api.patch(`/vendeur/produits/${produitId}/visibilite`, { visible });
  return { masque: data.data.masque, message: data.message };
}
