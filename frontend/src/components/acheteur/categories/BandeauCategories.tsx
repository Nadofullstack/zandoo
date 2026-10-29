import { ArrowRight, LayoutGrid } from 'lucide-react';
import type { CategorieResumee } from '../../../types/acheteur';
import VignetteCategorie from './VignetteCategorie';

interface Props {
  categories: CategorieResumee[];
  pourVous: CategorieResumee[];
  chargement: boolean;
  onOuvrir: () => void;
}

/**
 * Bandeau horizontal des catégories (mobile et tablette) :
 * vignettes rondes défilantes + accès au panneau complet.
 */
export default function BandeauCategories({ categories, pourVous, chargement, onOuvrir }: Props) {
  const vignettes = (pourVous.length ? pourVous : categories).slice(0, 14);

  return (
    <section aria-labelledby="titre-bandeau-categories" className="bg-white rounded-2xl border border-gray-100 shadow-sm py-4">
      <div className="flex items-center justify-between gap-3 px-4 mb-3">
        <h2 id="titre-bandeau-categories" className="text-sm font-black text-[#011023]">Catégories pour vous</h2>
        <button
          type="button"
          onClick={onOuvrir}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#FC7701] py-1"
        >
          Tout voir <ArrowRight size={13} aria-hidden="true" />
        </button>
      </div>

      <ul className="flex gap-1 overflow-x-auto px-2.5 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {chargement
          ? Array.from({ length: 6 }).map((_, i) => (
              <li key={i} className="shrink-0 w-[84px] flex flex-col items-center gap-2 p-1.5">
                <div className="w-16 h-16 rounded-full bg-gray-100 animate-pulse" />
                <div className="h-2.5 w-12 rounded bg-gray-100 animate-pulse" />
              </li>
            ))
          : (
            <>
              <li className="shrink-0 w-[84px] snap-start">
                <button type="button" onClick={onOuvrir} className="group w-full flex flex-col items-center p-1.5">
                  <span className="w-16 h-16 rounded-full bg-[#011023] flex items-center justify-center group-active:scale-95 transition-transform">
                    <LayoutGrid size={24} className="text-white" strokeWidth={1.6} aria-hidden="true" />
                  </span>
                  <span className="mt-2 text-[11px] font-semibold text-[#011023] leading-tight">Toutes</span>
                </button>
              </li>
              {vignettes.map((c) => (
                <li key={c._id} className="shrink-0 w-[84px] snap-start">
                  <VignetteCategorie categorie={c} taille="compacte" />
                </li>
              ))}
            </>
          )}
      </ul>
    </section>
  );
}
