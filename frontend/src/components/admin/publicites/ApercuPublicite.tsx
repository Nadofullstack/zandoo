import { ArrowRight, ImageOff } from 'lucide-react';
import type { EmplacementDiffuse } from '../../../types/admin';

interface Props {
  emplacement: EmplacementDiffuse;
  image: string | null;
  accroche: string;
  description: string;
  libelleBouton: string;
}

/**
 * Aperçu fidèle (en réduit) de la campagne telle qu'elle apparaîtra sur l'accueil :
 *  - carrousel principal : dégradé à gauche, texte et bouton orange ;
 *  - bannières partenaires : dégradé en bas, texte en bas.
 */
export default function ApercuPublicite({ emplacement, image, accroche, description, libelleBouton }: Props) {
  const aDuTexte = !!(accroche || description);
  const carrousel = emplacement === 'accueil_haut';

  return (
    <div className={`relative ${carrousel ? 'aspect-[3/1]' : 'aspect-[12/5]'} rounded-xl overflow-hidden bg-[#011023] ring-1 ring-black/5`}>
      {image ? (
        <img src={image} alt="" className="absolute inset-0 w-full h-full object-cover" />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-white/40">
          <ImageOff size={22} />
          <span className="text-[11px]">Aucun visuel</span>
        </div>
      )}

      {aDuTexte && (carrousel ? (
        <>
          <div className="absolute inset-0 bg-gradient-to-r from-[#011023]/90 via-[#011023]/55 to-transparent" />
          <div className="absolute inset-y-0 left-0 w-3/4 flex flex-col justify-center px-4">
            {accroche && <p className="text-white font-black text-sm leading-tight line-clamp-2">{accroche}</p>}
            {description && <p className="text-white/75 text-[10px] leading-snug mt-1 line-clamp-2">{description}</p>}
            <span className="mt-2 inline-flex w-fit items-center gap-1 bg-[#FC7701] text-white text-[10px] font-bold px-2.5 py-1 rounded-md">
              {libelleBouton || 'Découvrir'} <ArrowRight size={10} />
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="absolute inset-0 bg-gradient-to-t from-[#011023]/85 via-[#011023]/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-3">
            {accroche && <p className="text-white font-black text-sm leading-tight line-clamp-2">{accroche}</p>}
            {description && <p className="text-white/75 text-[10px] leading-snug mt-0.5 line-clamp-1">{description}</p>}
            {libelleBouton && <p className="mt-1 text-[10px] font-semibold text-[#FC7701]">{libelleBouton}</p>}
          </div>
        </>
      ))}
    </div>
  );
}
