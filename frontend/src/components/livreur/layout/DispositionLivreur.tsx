import type { ReactNode } from 'react';
import SidebarLivreur from './SidebarLivreur';
import NavigationMobileLivreur from './NavigationMobileLivreur';

interface Props {
  children: ReactNode;
}

/**
 * Disposition de l'espace livreur.
 * - Ordinateur (lg+) : sidebar fixe à gauche.
 * - Mobile / tablette : barre supérieure + onglets en bas (le contenu réserve leur hauteur).
 */
export default function DispositionLivreur({ children }: Props) {
  return (
    <div className="flex min-h-dvh bg-[#f4f6fb]">
      <SidebarLivreur />
      <div className="flex-1 min-w-0 flex flex-col">
        <NavigationMobileLivreur />
        <main className="flex-1">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
