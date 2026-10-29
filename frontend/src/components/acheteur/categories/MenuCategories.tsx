import { useState } from 'react';
import { ChevronRight, LayoutGrid, Star } from 'lucide-react';
import type { CategorieResumee } from '../../../types/acheteur';
import { ID_POUR_VOUS } from './iconesCategories';
import IconeCategorie from './IconeCategorie';

interface Props {
  categories: CategorieResumee[];
  chargement: boolean;
  /** Ouvre le panneau complet sur une rubrique (ID_POUR_VOUS ou _id racine) */
  onOuvrir: (rubrique?: string) => void;
}

/** Catégories visibles avant défilement, et hauteur fixe d'une ligne (px) */
const NB_VISIBLES = 10;
const HAUTEUR_LIGNE = 48;

const CLASSE_LIGNE =
  'group/ligne w-full flex items-center gap-3 px-4 text-left text-[#011023] hover:bg-[#FFF7ED] hover:text-[#FC7701] ' +
  'transition-colors focus:outline-none focus-visible:bg-[#FFF7ED] focus-visible:text-[#FC7701]';
const CLASSE_ICONE = 'shrink-0 text-[#011023]/80 group-hover/ligne:text-[#FC7701] transition-colors';
const CLASSE_CHEVRON =
  'shrink-0 text-gray-300 group-hover/ligne:text-[#FC7701] group-hover/ligne:translate-x-0.5 transition-all';

/**
 * Menu latéral des catégories (ordinateur).
 *  - « Catégories pour vous » épinglé en tête ;
 *  - 10 catégories visibles, les suivantes accessibles par défilement interne
 *    (ombres haut/bas pour signaler qu'il y en a d'autres) ;
 *  - au survol, « Voir plus » se déplie sous la liste (toujours visible sur écran tactile) ;
 *  - chaque ligne ouvre le panneau complet sur sa rubrique.
 */
export default function MenuCategories({ categories, chargement, onOuvrir }: Props) {
  const [ombreHaut, setOmbreHaut] = useState(false);
  const [ombreBas, setOmbreBas] = useState(true);

  const surDefilement = (e: React.UIEvent<HTMLUListElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    setOmbreHaut(scrollTop > 4);
    setOmbreBas(scrollTop + clientHeight < scrollHeight - 4);
  };

  const defile = categories.length > NB_VISIBLES;

  return (
    <div className="group/menu bg-white rounded-2xl border border-gray-100 shadow-sm shadow-gray-200/60 overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3.5 border-b border-gray-100">
        <LayoutGrid size={17} className="text-[#FC7701]" aria-hidden="true" />
        <h2 className="text-sm font-black text-[#011023] tracking-tight">Catégories</h2>
        {!chargement && categories.length > 0 && (
          <span className="ml-auto text-[11px] font-semibold text-gray-400 tabular-nums">{categories.length}</span>
        )}
      </div>

      {chargement ? (
        <ul className="py-1.5" aria-busy="true">
          {Array.from({ length: NB_VISIBLES + 1 }).map((_, i) => (
            <li key={i} className="px-4 flex items-center" style={{ height: HAUTEUR_LIGNE }}>
              <div className="h-6 w-full rounded-lg bg-gray-100 animate-pulse" />
            </li>
          ))}
        </ul>
      ) : (
        <>
          {/* Rubrique épinglée */}
          <button type="button" onClick={() => onOuvrir(ID_POUR_VOUS)} className={`${CLASSE_LIGNE} border-b border-gray-50`} style={{ height: HAUTEUR_LIGNE }}>
            <Star size={19} strokeWidth={1.6} className={CLASSE_ICONE} aria-hidden="true" />
            <span className="flex-1 min-w-0 text-[13px] font-semibold truncate">Catégories pour vous</span>
            <ChevronRight size={15} className={CLASSE_CHEVRON} aria-hidden="true" />
          </button>

          {/* Liste défilante : 10 lignes visibles */}
          <div className="relative">
            <ul
              onScroll={surDefilement}
              className="defilement-fin"
              style={{ maxHeight: NB_VISIBLES * HAUTEUR_LIGNE }}
              aria-label="Catégories"
              tabIndex={defile ? 0 : undefined}
            >
              {categories.map((c) => (
                <li key={c._id}>
                  <button
                    type="button"
                    onClick={() => onOuvrir(c._id)}
                    className={CLASSE_LIGNE}
                    style={{ height: HAUTEUR_LIGNE }}
                    title={c.nom}
                  >
                    <IconeCategorie nom={c.nom} size={19} strokeWidth={1.6} className={CLASSE_ICONE} />
                    <span className="flex-1 min-w-0 text-[13px] font-medium leading-tight line-clamp-2">{c.nom}</span>
                    <ChevronRight size={15} className={CLASSE_CHEVRON} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {defile && (
              <>
                <div className={`pointer-events-none absolute inset-x-0 top-0 h-6 bg-gradient-to-b from-white to-transparent transition-opacity duration-200 ${ombreHaut ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true" />
                <div className={`pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent transition-opacity duration-200 ${ombreBas ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true" />
              </>
            )}
          </div>

          {/* « Voir plus » : se déplie sous la liste au survol, sans masquer de catégorie */}
          <div className="grid grid-rows-[0fr] group-hover/menu:grid-rows-[1fr] group-focus-within/menu:grid-rows-[1fr] [@media(hover:none)]:grid-rows-[1fr] transition-[grid-template-rows] duration-300 ease-out">
            <div className="overflow-hidden">
              <div className="p-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => onOuvrir(ID_POUR_VOUS)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#011023] hover:bg-[#FC7701] text-white text-sm font-semibold shadow-lg shadow-[#011023]/15 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FC7701]/50"
                >
                  Voir plus
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
