import { useState } from 'react';
import { Download, FileSpreadsheet, FileText, FileType } from 'lucide-react';
import type { PieceJointe, PieceLocale } from '../../types/messagerie';
import Visionneuse from './Visionneuse';
import { formatTaille } from './piecesJointes';
import { trouverSticker } from './stickers';

/* ─── Sticker ─────────────────────────────────────────────────────────────── */

export function StickerMessage({ id }: { id: string }) {
  const s = trouverSticker(id);
  return (
    <div
      role="img"
      aria-label={`Sticker : ${s.libelle}`}
      className={`w-32 h-32 sm:w-36 sm:h-36 rounded-3xl bg-gradient-to-br ${s.fond} flex flex-col items-center justify-center gap-1.5 shadow-sm`}
    >
      <span className="text-6xl leading-none drop-shadow-sm" aria-hidden="true">{s.emoji}</span>
      <span className="text-sm font-black text-[#011023]/85">{s.libelle}</span>
    </div>
  );
}

/* ─── Pièces jointes ──────────────────────────────────────────────────────── */

const iconeDocument = (nom: string) => {
  const ext = nom.split('.').pop()?.toLowerCase();
  if (ext === 'xlsx') return FileSpreadsheet;
  if (ext === 'pdf') return FileType;
  return FileText;
};

function CarteDocument({ nom, taille, url, surFondSombre }: { nom: string; taille: number; url?: string; surFondSombre: boolean }) {
  const Icone = iconeDocument(nom);
  const ext = nom.split('.').pop()?.toUpperCase() ?? '';
  const contenu = (
    <>
      <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${surFondSombre ? 'bg-white/10 text-[#FC7701]' : 'bg-orange-50 text-[#FC7701]'}`}>
        <Icone size={20} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm font-semibold truncate ${surFondSombre ? 'text-white' : 'text-[#011023]'}`}>{nom}</span>
        <span className={`block text-[11px] ${surFondSombre ? 'text-white/60' : 'text-gray-400'}`}>{ext} · {formatTaille(taille)}</span>
      </span>
      {url && <Download size={16} className={surFondSombre ? 'text-white/70' : 'text-gray-400'} aria-hidden="true" />}
    </>
  );
  const classes = `flex items-center gap-3 w-64 max-w-full px-3 py-2.5 rounded-2xl border ${
    surFondSombre ? 'bg-[#011023] border-[#011023]' : 'bg-white border-gray-100'
  }`;

  /* Lien vers une URL signée de notre Cloudinary, ouverte hors de l'application */
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className={`${classes} hover:opacity-90`} title={`Ouvrir ${nom}`}>{contenu}</a>
  ) : (
    <div className={classes}>{contenu}</div>
  );
}

/** Grille de photos : 1 photo en grand, sinon 2 colonnes */
function GrillePhotos({ sources, onOuvrir }: { sources: { cle: string; src: string; alt: string; ratio: number | null }[]; onOuvrir?: (i: number) => void }) {
  const seule = sources.length === 1;
  return (
    <div className={`grid gap-1 overflow-hidden rounded-2xl ${seule ? 'grid-cols-1' : 'grid-cols-2'} w-60 sm:w-72 max-w-full`}>
      {sources.map((s, i) => {
        const image = (
          <img
            src={s.src}
            alt={s.alt}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className={`w-full bg-gray-100 object-cover ${seule ? 'max-h-80' : 'aspect-square'} ${sources.length === 3 && i === 0 ? 'row-span-2 h-full' : ''}`}
            style={seule && s.ratio ? { aspectRatio: String(s.ratio) } : undefined}
          />
        );
        return (
          <div key={s.cle} className={sources.length === 3 && i === 0 ? 'row-span-2' : ''}>
            {onOuvrir ? (
              <button type="button" onClick={() => onOuvrir(i)} className="block w-full h-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FC7701]" aria-label={`Agrandir ${s.alt}`}>
                {image}
              </button>
            ) : image}
          </div>
        );
      })}
    </div>
  );
}

interface Props {
  pieces: PieceJointe[];
  /** Fichiers en cours d'envoi (message optimiste) */
  piecesLocales?: PieceLocale[];
  progression?: number;
  surFondSombre: boolean;
}

/** Photos et documents d'un message (envoyés, ou en cours d'envoi avec progression). */
export default function ContenuPieces({ pieces, piecesLocales, progression, surFondSombre }: Props) {
  const [ouverte, setOuverte] = useState<number | null>(null);

  /* Message en cours d'envoi : aperçus locaux + barre de progression */
  if (!pieces.length && piecesLocales?.length) {
    const photos = piecesLocales.filter((p) => p.genre === 'image' && p.apercu);
    const documents = piecesLocales.filter((p) => p.genre === 'document');
    return (
      <div className="flex flex-col gap-1 items-end">
        {photos.length > 0 && (
          <div className="relative">
            <GrillePhotos sources={photos.map((p) => ({ cle: p.id, src: p.apercu as string, alt: p.fichier.name, ratio: null }))} />
            {progression !== undefined && (
              <div className="absolute inset-0 rounded-2xl bg-black/30 flex items-end p-2">
                <div className="w-full h-1.5 rounded-full bg-white/30 overflow-hidden">
                  <div className="h-full bg-white transition-[width] duration-200" style={{ width: `${Math.round(progression * 100)}%` }} />
                </div>
              </div>
            )}
          </div>
        )}
        {documents.map((p) => <CarteDocument key={p.id} nom={p.fichier.name} taille={p.fichier.size} surFondSombre={surFondSombre} />)}
        {documents.length > 0 && progression !== undefined && (
          <div className="w-64 max-w-full h-1 rounded-full bg-gray-200 overflow-hidden" role="progressbar" aria-valuenow={Math.round(progression * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-[#FC7701] transition-[width] duration-200" style={{ width: `${Math.round(progression * 100)}%` }} />
          </div>
        )}
      </div>
    );
  }

  const photos = pieces.filter((p) => p.genre === 'image');
  const documents = pieces.filter((p) => p.genre === 'document');

  return (
    <div className={`flex flex-col gap-1 ${surFondSombre ? 'items-end' : 'items-start'}`}>
      {photos.length > 0 && (
        <GrillePhotos
          sources={photos.map((p) => ({ cle: p._id, src: p.url, alt: p.nom, ratio: p.largeur && p.hauteur ? p.largeur / p.hauteur : null }))}
          onOuvrir={setOuverte}
        />
      )}
      {documents.map((p) => <CarteDocument key={p._id} nom={p.nom} taille={p.taille} url={p.url} surFondSombre={surFondSombre} />)}
      {ouverte !== null && (
        <Visionneuse photos={photos} index={ouverte} onChanger={setOuverte} onFermer={() => setOuverte(null)} />
      )}
    </div>
  );
}
