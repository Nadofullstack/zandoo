import { LayoutDashboard, Truck, ClockArrowDown, User } from 'lucide-react';

/** Navigation de l'espace livreur — partagée entre la sidebar (ordinateur) et les onglets du bas (mobile). */
export interface LienNavLivreur {
  vers: string;
  libelle: string;
  /** Libellé court pour les onglets du bas sur mobile */
  court: string;
  icone: typeof Truck;
  exact?: boolean;
}

export const LIENS_LIVREUR: LienNavLivreur[] = [
  { vers: '/livreur/tableau-de-bord', libelle: 'Tableau de bord', court: 'Accueil',    icone: LayoutDashboard, exact: true },
  { vers: '/livreur/mes-livraisons',  libelle: 'Mes livraisons',  court: 'Livraisons', icone: Truck },
  { vers: '/livreur/historique',      libelle: 'Historique',      court: 'Historique', icone: ClockArrowDown },
  { vers: '/livreur/profil',          libelle: 'Mon profil',      court: 'Profil',     icone: User },
];
