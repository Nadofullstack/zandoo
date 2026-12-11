import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import type { PieceJointe } from '../../types/messagerie';

interface Props {
  photos: PieceJointe[];
  index: number;
  onChanger: (index: number) => void;
  onFermer: () => void;
}

/** Visionneuse plein écran des photos d'un message (flèches, Échap, clic sur le fond). */
export default function Visionneuse({ photos, index, onChanger, onFermer }: Props) {
  const photo = photos[index];
  const fermer = useRef<HTMLButtonElement>(null);
  const plusieurs = photos.length > 1;

  useEffect(() => {
    const precedentFocus = document.activeElement as HTMLElement | null;
    fermer.current?.focus();
    const ancienDefilement = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = ancienDefilement;
      precedentFocus?.focus?.();
    };
  }, []);

  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFermer();
      if (e.key === 'ArrowLeft' && plusieurs) onChanger((index - 1 + photos.length) % photos.length);
      if (e.key === 'ArrowRight' && plusieurs) onChanger((index + 1) % photos.length);
    };
    document.addEventListener('keydown', surTouche);
    return () => document.removeEventListener('keydown', surTouche);
  }, [index, photos.length, plusieurs, onChanger, onFermer]);

  if (!photo) return null;

  const bouton = 'w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${index + 1} sur ${photos.length}`}
      className="fixed inset-0 z-[120] bg-black/90 flex flex-col"
      onClick={(e) => { if (e.target === e.currentTarget) onFermer(); }}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white">
        <p className="text-sm font-medium truncate">{photo.nom}{plusieurs && <span className="text-white/60"> · {index + 1}/{photos.length}</span>}</p>
        <div className="flex items-center gap-2 shrink-0">
          <a href={photo.urlComplete} target="_blank" rel="noopener noreferrer" className={bouton} aria-label="Ouvrir en grand / télécharger">
            <Download size={18} />
          </a>
          <button ref={fermer} type="button" onClick={onFermer} className={bouton} aria-label="Fermer">
            <X size={20} />
          </button>
        </div>
      </div>

      <div className="relative flex-1 min-h-0 flex items-center justify-center px-2 pb-6" onClick={(e) => { if (e.target === e.currentTarget) onFermer(); }}>
        {plusieurs && (
          <button type="button" onClick={() => onChanger((index - 1 + photos.length) % photos.length)} className={`${bouton} absolute left-3`} aria-label="Photo précédente">
            <ChevronLeft size={22} />
          </button>
        )}
        <img
          key={photo._id}
          src={photo.urlComplete}
          alt={photo.nom}
          className="max-w-full max-h-full object-contain rounded-lg select-none"
          referrerPolicy="no-referrer"
        />
        {plusieurs && (
          <button type="button" onClick={() => onChanger((index + 1) % photos.length)} className={`${bouton} absolute right-3`} aria-label="Photo suivante">
            <ChevronRight size={22} />
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
