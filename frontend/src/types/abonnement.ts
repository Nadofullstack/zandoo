/** Abonnement vendeur (module V2 « abonnementVendeur ») */

export interface FormuleAbonnement {
  code: string;
  nom: string;
  description: string;
  /** Prix d'un mois, en devise principale (0 = gratuite) */
  prixMensuel: number;
  /** Produits en ligne autorisés ; null = illimité */
  limiteProduits: number | null;
  actif: boolean;
}

export type EtatAbonnement = 'inactif' | 'gratuit' | 'actif' | 'grace' | 'expire';

export interface PaiementAbonnement {
  _id: string;
  formule: { code: string; nom: string };
  mois: number;
  montant: number;
  devise: string;
  passerelle: 'fedapay' | 'admin';
  statut: 'pending' | 'approved' | 'declined' | 'canceled' | 'refunded' | 'transferred' | 'expired';
  paye: boolean;
  periode?: { debut: string | null; fin: string | null };
  transactionId: string | null;
  createdAt: string;
}

export interface MonAbonnement {
  moduleActif: boolean;
  paiementDisponible: boolean;
  etat: EtatAbonnement;
  /** Formule réellement appliquée (gratuite une fois la grâce passée) */
  formuleCourante: { code: string; nom: string; limiteProduits: number | null };
  formuleSouscrite: string;
  expireAt: string | null;
  finGraceAt: string | null;
  delaiGraceJours: number;
  devise: string;
  produits: { enLigne: number; limite: number | null; masquesAbonnement: number; masquesVendeur: number };
  formules: (Omit<FormuleAbonnement, 'actif'> & { enVente: boolean })[];
  durees: number[];
  paiements: PaiementAbonnement[];
}

export interface VerificationPaiementAbonnement {
  statut: PaiementAbonnement['statut'] | 'montant_incorrect';
  paye: boolean;
  paiement: PaiementAbonnement;
}
