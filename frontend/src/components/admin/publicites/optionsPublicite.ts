import { ImageIcon, Package, Store, type LucideIcon } from 'lucide-react';
import type { EmplacementDiffuse, FormulairePublicite, StatutPublicite, TypePublicite } from '../../../types/admin';

export const TYPES_CAMPAGNE: { valeur: TypePublicite; libelle: string; description: string; icone: LucideIcon }[] = [
  { valeur: 'banniere',              libelle: 'Bannière',          description: 'Votre visuel et votre lien (promo, événement…)',  icone: ImageIcon },
  { valeur: 'mise_en_avant_produit', libelle: 'Produit à la une',  description: 'Met en avant un produit, lien vers sa fiche',     icone: Package },
  { valeur: 'mise_en_avant_vendeur', libelle: 'Boutique à la une', description: 'Met en avant une boutique, lien vers sa vitrine', icone: Store },
];

export const EMPLACEMENTS_CAMPAGNE: { valeur: EmplacementDiffuse; libelle: string; description: string; dimensions: string }[] = [
  { valeur: 'accueil_haut',   libelle: 'Carrousel (grand visuel)', description: "Grand visuel défilant en haut de l'accueil, à gauche (8 max.)", dimensions: '1600 × 640 px' },
  { valeur: 'accueil_milieu', libelle: 'Encart à droite',          description: "Petits visuels à droite du carrousel, 2 affichés à la fois (4 max., ils alternent)", dimensions: '800 × 500 px' },
];

export const STATUTS_SAISIS: { valeur: Exclude<StatutPublicite, 'expiree'>; libelle: string }[] = [
  { valeur: 'brouillon', libelle: 'Brouillon' },
  { valeur: 'active',    libelle: 'Active' },
  { valeur: 'pausee',    libelle: 'En pause' },
];

export const LIBELLE_TYPE: Record<TypePublicite, string> = {
  banniere: 'Bannière', mise_en_avant_produit: 'Produit à la une', mise_en_avant_vendeur: 'Boutique à la une',
};

export const LIBELLE_EMPLACEMENT: Record<string, string> = {
  accueil_haut: 'Carrousel (grand visuel)',
  accueil_milieu: 'Encart à droite',
  sidebar: 'Non diffusé (ancien)',
  page_categorie: 'Non diffusé (ancien)',
  page_produit: 'Non diffusé (ancien)',
};

/* ── Dates : le champ <input type="date"> travaille en date locale ─────────── */

const deuxChiffres = (n: number) => String(n).padStart(2, '0');

/** Date ISO (serveur) → « AAAA-MM-JJ » dans le fuseau du navigateur */
export function versChampDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`;
}

/** Aujourd'hui au format du champ date */
export const aujourdhui = () => versChampDate(new Date().toISOString());

/** Début de journée locale (la campagne démarre à 00:00) */
export const debutJournee = (jour: string) => new Date(`${jour}T00:00:00`).toISOString();
/** Fin de journée locale (la campagne reste visible toute la dernière journée) */
export const finJournee = (jour: string) => new Date(`${jour}T23:59:59`).toISOString();

/** Nombre de jours de diffusion, bornes incluses (null si dates incomplètes ou incohérentes) */
export function dureeJours(debut: string, fin: string): number | null {
  if (!debut || !fin) return null;
  const jours = Math.round((new Date(`${fin}T12:00:00`).getTime() - new Date(`${debut}T12:00:00`).getTime()) / 86_400_000) + 1;
  return jours > 0 ? jours : null;
}

/* ── Validation côté client (miroir des règles serveur) ─────────────────── */

export type ErreursFormulaire = Partial<Record<keyof FormulairePublicite, string>>;

export function validerFormulaire(f: FormulairePublicite): ErreursFormulaire {
  const e: ErreursFormulaire = {};
  if (!f.titre.trim()) e.titre = 'Donnez un nom à la campagne.';
  if (f.type === 'banniere' && !f.imageUrl) e.imageUrl = 'Une bannière a besoin d\'une image.';
  if (f.type === 'mise_en_avant_produit' && !f.produit) e.produit = 'Choisissez le produit à mettre en avant.';
  if (f.type === 'mise_en_avant_vendeur' && !f.vendeur) e.vendeur = 'Choisissez la boutique à mettre en avant.';
  if (f.lienCible && !/^\/(?!\/)/.test(f.lienCible) && !/^https?:\/\//i.test(f.lienCible)) {
    e.lienCible = 'Indiquez une page du site (commençant par « / ») ou une adresse http(s).';
  }
  if (!f.dateDebut) e.dateDebut = 'Choisissez la date de début.';
  if (!f.dateFin) e.dateFin = 'Choisissez la date de fin.';
  else if (f.dateDebut && f.dateFin < f.dateDebut) e.dateFin = 'La fin doit être après le début.';
  else if (f.statut === 'active' && f.dateFin < aujourdhui()) e.dateFin = 'Cette date est passée : la campagne ne serait jamais diffusée.';
  return e;
}
