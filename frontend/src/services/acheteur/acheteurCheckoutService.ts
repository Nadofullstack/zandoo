import api from '../api';
import type { ChampsAdresse, ModeLivraison, ReponseOptionsLivraison } from '../../types/acheteur';

export type MethodePaiementCheckout = 'en_ligne' | 'mobile_money' | 'especes';

export interface CommandeCheckout {
  /** Adresse enregistrée (prioritaire) ou adresse saisie */
  adresseId?: string;
  adresseLivraison?: ChampsAdresse;
  /** Mode de livraison choisi par boutique (vendeurId → mode) */
  livraisons: Record<string, ModeLivraison>;
  paiement: { methode: MethodePaiementCheckout; numeroMobile?: string };
  notesClient?: string;
}

export interface ReponseCheckout {
  success: boolean;
  message: string;
  data: {
    groupeCommandeId: string;
    /** Paiement en ligne : page FedaPay où rediriger l'acheteur (null si indisponible) */
    urlPaiement?: string | null;
    commandes: { _id: string; numero: string; fraisLivraison: number; total: number; statut: string }[];
  };
}

/** Options et frais de livraison de chaque boutique du panier pour une ville. */
export async function getOptionsLivraison(ville: string): Promise<ReponseOptionsLivraison> {
  const { data } = await api.post('/acheteur/checkout/options-livraison', { ville });
  return data;
}

/** Nouveau lien de paiement FedaPay pour un passage en caisse non payé */
export async function relancerPaiement(groupeCommandeId: string): Promise<string> {
  const { data } = await api.post(`/acheteur/paiements/${groupeCommandeId}`);
  return data.data.urlPaiement;
}

export interface ResultatPaiement {
  groupeCommandeId: string;
  /** Statut FedaPay relu par le serveur : approved, pending, declined, canceled, expired… */
  statut: string;
  payee: boolean;
}

/** Vérifie le paiement au retour de FedaPay (le serveur relit le statut chez FedaPay) */
export async function verifierPaiement(groupeCommandeId: string, transactionId?: string | null): Promise<ResultatPaiement> {
  const { data } = await api.get(`/acheteur/paiements/${groupeCommandeId}/verifier`, {
    params: transactionId ? { id: transactionId } : undefined,
  });
  return data.data;
}

/** Passage en caisse : crée une commande par boutique. Les frais sont recalculés côté serveur. */
export async function passerCommande(commande: CommandeCheckout): Promise<ReponseCheckout> {
  const { data } = await api.post('/acheteur/checkout', commande);
  return data;
}
