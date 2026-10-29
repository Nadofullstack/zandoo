import { createElement } from 'react';
import type { LucideProps } from 'lucide-react';
import { iconeCategorie } from './iconesCategories';

interface Props extends LucideProps {
  /** Nom de la catégorie : l'icône en est déduite */
  nom: string;
}

/** Icône au trait d'une catégorie (voir iconesCategories.ts) */
export default function IconeCategorie({ nom, ...props }: Props) {
  return createElement(iconeCategorie(nom), { 'aria-hidden': true, ...props });
}
