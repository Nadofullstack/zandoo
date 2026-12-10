/** Paramètres de la plateforme (préparation V2 : pays, devises, commission) */

export interface Devise {
  code: string;
  nom: string;
  symbole: string;
  decimales: number;
}

export interface Pays {
  code: string;
  nom: string;
  devise: string;
  indicatif: string;
}

export interface ModulesFinanciers {
  commission: boolean;
  paiementEnLigne: boolean;
  abonnementVendeur: boolean;
}

export interface ParametresPlateforme {
  devisePrincipale: string;
  paysActifs: string[];
  modules: ModulesFinanciers;
  commission: { tauxDefaut: number; minimum: number };
  historique: { resume: string; modifieAt: string; auteur: string }[];
  updatedAt?: string;
}

export interface ReponseParametresAdmin {
  parametres: ParametresPlateforme;
  referentiel: { devises: Devise[]; pays: Pays[]; tauxCommissionMax: number };
  /** État de la passerelle de paiement (la clé n'est jamais transmise) */
  passerelles?: { fedapay: { configuree: boolean; environnement: 'sandbox' | 'live' } };
  statistiques: {
    boutiquesParPays: Record<string, number>;
    commissions: { total: number; commandes: number };
  };
}

/** Vue publique (site acheteur / vendeur) */
export interface ParametresPublics {
  devise: Devise;
  pays: Pays[];
  paiementEnLigne: boolean;
}

/** Commission figée sur une commande */
export interface CommissionCommande {
  active: boolean;
  taux: number;
  montant: number;
}
