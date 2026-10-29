import { Link } from 'react-router-dom';
import { Flame } from 'lucide-react';
import type { CategorieResumee } from '../../../types/acheteur';
import IconeCategorie from './IconeCategorie';

interface Props {
  categorie: CategorieResumee;
  /** Pastille « tendance » (catégories les plus demandées) */
  tendance?: boolean;
  /** Taille du visuel : panneau (grand) ou bandeau mobile (compact) */
  taille?: 'normale' | 'compacte';
  onClic?: () => void;
}

/**
 * Vignette ronde d'une catégorie : visuel (photo produit) ou icône de repli,
 * nom sur deux lignes et nombre de produits.
 */
export default function VignetteCategorie({ categorie, tendance = false, taille = 'normale', onClic }: Props) {
  const compacte = taille === 'compacte';
  const nb = categorie.nombreProduits ?? 0;

  return (
    <Link
      to={`/catalogue/categorie/${categorie.slug}`}
      onClick={onClic}
      className="group flex flex-col items-center text-center rounded-2xl p-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FC7701]/50"
    >
      <span
        className={`relative block rounded-full bg-[#F3F4F8] ring-1 ring-black/[0.04] transition-all duration-300 group-hover:ring-2 group-hover:ring-[#FC7701]/60 group-hover:shadow-lg group-hover:shadow-[#FC7701]/10 ${
          compacte ? 'w-16 h-16' : 'w-[72px] h-[72px] sm:w-24 sm:h-24'
        }`}
      >
        <span className="absolute inset-0 rounded-full overflow-hidden flex items-center justify-center">
          {categorie.image ? (
            <img
              src={categorie.image}
              alt=""
              loading="lazy"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
            />
          ) : (
            <IconeCategorie
              nom={categorie.nom}
              className={`text-[#011023]/70 transition-colors group-hover:text-[#FC7701] ${compacte ? 'w-6 h-6' : 'w-7 h-7 sm:w-9 sm:h-9'}`}
              strokeWidth={1.5}
            />
          )}
        </span>
        {tendance && (
          <span
            className="absolute -top-0.5 -right-0.5 w-6 h-6 rounded-full bg-white shadow-sm flex items-center justify-center"
            title="Tendance"
          >
            <Flame className="w-3.5 h-3.5 text-[#FC7701] fill-[#FC7701]" aria-hidden="true" />
            <span className="sr-only">Tendance</span>
          </span>
        )}
      </span>
      <span
        className={`mt-2 font-medium text-[#011023] leading-tight line-clamp-2 transition-colors group-hover:text-[#FC7701] ${
          compacte ? 'text-[11px] max-w-[76px]' : 'text-xs sm:text-[13px]'
        }`}
      >
        {categorie.nom}
      </span>
      {!compacte && nb > 0 && (
        <span className="mt-0.5 text-[11px] text-gray-400 tabular-nums">
          {nb} produit{nb > 1 ? 's' : ''}
        </span>
      )}
    </Link>
  );
}
