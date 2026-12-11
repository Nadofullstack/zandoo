import { useEffect, useRef, useState } from 'react';
import { EMOJIS, STICKERS } from './stickers';

interface Props {
  /** Clic sur un sticker : il est envoyé immédiatement */
  onSticker: (id: string) => void;
  /** Clic sur un émoji : il est inséré dans le texte */
  onEmoji: (emoji: string) => void;
  onFermer: () => void;
}

type Onglet = 'stickers' | 'emojis';

/** Panneau au-dessus de la zone de saisie : stickers (envoi direct) et émojis (insertion). */
export default function PanneauStickers({ onSticker, onEmoji, onFermer }: Props) {
  const [onglet, setOnglet] = useState<Onglet>('stickers');
  const panneau = useRef<HTMLDivElement>(null);

  /* Fermeture : Échap, ou clic en dehors du panneau (et de son bouton d'ouverture) */
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => { if (e.key === 'Escape') onFermer(); };
    const surClic = (e: PointerEvent) => {
      const cible = e.target as HTMLElement;
      if (!panneau.current?.contains(cible) && !cible.closest('[data-ouvre-stickers]')) onFermer();
    };
    document.addEventListener('keydown', surTouche);
    document.addEventListener('pointerdown', surClic);
    return () => {
      document.removeEventListener('keydown', surTouche);
      document.removeEventListener('pointerdown', surClic);
    };
  }, [onFermer]);

  const classeOnglet = (o: Onglet) =>
    `flex-1 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
      onglet === o ? 'bg-white text-[#011023] shadow-sm' : 'text-gray-500 hover:text-[#011023]'
    }`;

  return (
    <div ref={panneau} role="dialog" aria-label="Stickers et émojis"
      className="rounded-2xl border border-gray-100 bg-white shadow-lg overflow-hidden">
      <div className="flex gap-1 p-1 m-2 rounded-xl bg-gray-100" role="tablist">
        <button type="button" role="tab" aria-selected={onglet === 'stickers'} className={classeOnglet('stickers')} onClick={() => setOnglet('stickers')}>
          Stickers
        </button>
        <button type="button" role="tab" aria-selected={onglet === 'emojis'} className={classeOnglet('emojis')} onClick={() => setOnglet('emojis')}>
          Émojis
        </button>
      </div>

      <div className="max-h-64 overflow-y-auto px-3 pb-3" role="tabpanel">
        {onglet === 'stickers' ? (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {STICKERS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSticker(s.id)}
                title={`Envoyer « ${s.libelle} »`}
                className={`group flex flex-col items-center justify-center gap-1 aspect-square rounded-2xl bg-gradient-to-br ${s.fond} cursor-pointer transition-transform hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FC7701]`}
              >
                <span className="text-3xl sm:text-4xl leading-none transition-transform group-hover:-rotate-6" aria-hidden="true">{s.emoji}</span>
                <span className="text-[10px] sm:text-[11px] font-extrabold text-[#011023]/80 text-center leading-tight px-1">{s.libelle}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {EMOJIS.map((groupe) => (
              <div key={groupe.titre}>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-1">{groupe.titre}</p>
                <div className="grid grid-cols-8 gap-0.5">
                  {groupe.liste.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => onEmoji(emoji)}
                      aria-label={`Insérer ${emoji}`}
                      className="h-9 text-xl rounded-lg hover:bg-gray-100 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FC7701]"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
