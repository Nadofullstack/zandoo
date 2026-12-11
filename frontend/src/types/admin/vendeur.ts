import type { Pagination, HistoriqueStatut } from './common';
import type { UtilisateurAdmin } from './utilisateur';

/* ─── Vendeur ────────────────────────────────────────────────────────────── */

export type StatutVendeur = 'en_attente' | 'approuve' | 'suspendu';

export interface DocumentsVendeur {
  rccm?: string | null;
  ifu?: string | null;
  carteIdentite?: string | null;
  autresDocuments?: string[];
}

export interface Vendeur {
  _id: string;
  utilisateur: UtilisateurAdmin;
  nomEntreprise: string;
  slug?: string | null;
  logo?: string | null;
  typeEntreprise: 'individuel'|'organisation'|'autre';
  secteurActivite?: string;
  adresse?: { rue?: string; ville?: string; pays?: string; codePays?: string };
  /** Taux de commission propre (V2) ; null = taux par défaut de la plateforme */
  commission?: { taux: number | null };
  /** Abonnement vendeur (V2) : formule en cours et fin de la période payée */
  abonnement?: { formule?: string; expireAt?: string | null };
  emailContact?: string;
  telephoneContact?: string;
  documents?: DocumentsVendeur;
  statut: StatutVendeur;
  notesAdmin?: string;
  historiqueStatut?: HistoriqueStatut[];
  createdAt: string;
  updatedAt: string;
}

export interface StatistiquesVendeurs {
  enAttente: number;
  approuves: number;
  suspendus: number;
  total: number;
}

export interface ReponseListeVendeurs {
  success: boolean;
  data: { vendeurs: Vendeur[]; pagination: Pagination };
}

export interface ReponseVendeur {
  success: boolean;
  data: { vendeur: Vendeur };
  message?: string;
}

export interface ReponseStatistiques {
  success: boolean;
  data: { statistiques: StatistiquesVendeurs };
}
