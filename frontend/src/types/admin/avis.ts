import type { Pagination } from './common';

export type StatutAvis = 'publie' | 'masque';

/** Avis tel que vu par l'administration (données complètes pour la modération) */
export interface AvisAdmin {
  _id: string;
  note: number;
  titre?: string;
  commentaire?: string;
  statut: StatutAvis;
  motifMasquage?: string;
  acheteur: { _id: string; fullName: string; email: string } | null;
  produit: { _id: string; nom: string; slug: string } | null;
  vendeur: { _id: string; nomEntreprise: string } | null;
  reponseVendeur?: { texte: string; reponduAt: string | null };
  createdAt: string;
}

export interface ReponseListeAvisAdmin {
  success: boolean;
  data: { avis: AvisAdmin[]; pagination: Pagination };
}
