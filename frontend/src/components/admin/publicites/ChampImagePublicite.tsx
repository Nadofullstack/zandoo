import { useRef, useState } from 'react';
import { ImagePlus, Loader2, RefreshCw, Trash2, Link2 } from 'lucide-react';
import { uploadPhotos } from '../../../services/admin/adminUploadService';

interface Props {
  valeur: string;
  onChange: (url: string) => void;
  dimensions: string;
  erreur?: string;
  /** Texte affiché quand aucune image n'est fournie mais qu'un visuel de repli existe */
  repli?: string | null;
}

const TAILLE_MAX = 5 * 1024 * 1024;
const TYPES_ACCEPTES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Champ image de campagne : glisser-déposer ou parcourir (envoi Cloudinary),
 * aperçu, remplacement, suppression, ou saisie d'une adresse existante.
 */
export default function ChampImagePublicite({ valeur, onChange, dimensions, erreur, repli }: Props) {
  const refFichier = useRef<HTMLInputElement>(null);
  const [envoi, setEnvoi] = useState(false);
  const [survol, setSurvol] = useState(false);
  const [erreurEnvoi, setErreurEnvoi] = useState<string | null>(null);
  const [modeUrl, setModeUrl] = useState(false);
  const [saisieUrl, setSaisieUrl] = useState('');

  const envoyer = async (fichier: File | undefined) => {
    if (!fichier) return;
    setErreurEnvoi(null);
    if (!TYPES_ACCEPTES.includes(fichier.type)) { setErreurEnvoi('Format accepté : JPG, PNG ou WebP.'); return; }
    if (fichier.size > TAILLE_MAX) { setErreurEnvoi('Image trop lourde : 5 Mo maximum.'); return; }
    setEnvoi(true);
    try {
      const [url] = await uploadPhotos([fichier]);
      if (url) onChange(url);
    } catch (e) {
      setErreurEnvoi(e instanceof Error ? e.message : "L'envoi de l'image a échoué.");
    } finally {
      setEnvoi(false);
      if (refFichier.current) refFichier.current.value = '';
    }
  };

  const validerUrl = () => {
    const url = saisieUrl.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) { setErreurEnvoi('Adresse invalide : elle doit commencer par https://'); return; }
    setErreurEnvoi(null);
    onChange(url);
    setModeUrl(false);
    setSaisieUrl('');
  };

  const message = erreurEnvoi ?? erreur;

  return (
    <div>
      <input ref={refFichier} type="file" accept={TYPES_ACCEPTES.join(',')} className="sr-only" tabIndex={-1}
        onChange={(e) => envoyer(e.target.files?.[0])} aria-hidden="true" />

      {valeur ? (
        <div className="relative group rounded-xl overflow-hidden border border-gray-200 bg-gray-50 aspect-[12/5]">
          <img src={valeur} alt="Visuel de la campagne" className="w-full h-full object-cover" />
          {envoi && (
            <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
              <Loader2 size={24} className="animate-spin text-accent" />
            </div>
          )}
          <div className="absolute top-2 right-2 flex gap-1.5">
            <button type="button" onClick={() => refFichier.current?.click()} disabled={envoi}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/95 text-xs font-semibold text-primary shadow hover:bg-white">
              <RefreshCw size={13} /> Remplacer
            </button>
            <button type="button" onClick={() => onChange('')} disabled={envoi} aria-label="Retirer l'image"
              className="p-1.5 rounded-lg bg-white/95 text-red-600 shadow hover:bg-white">
              <Trash2 size={15} />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => refFichier.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
          onDragLeave={() => setSurvol(false)}
          onDrop={(e) => { e.preventDefault(); setSurvol(false); envoyer(e.dataTransfer.files?.[0]); }}
          disabled={envoi}
          aria-invalid={!!message}
          className={`w-full aspect-[12/5] rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-2 px-4 text-center transition-colors ${
            survol ? 'border-accent bg-accent/5' : message ? 'border-red-300 bg-red-50/40' : 'border-gray-300 bg-gray-50 hover:border-accent/60 hover:bg-accent/5'
          }`}
        >
          {envoi ? (
            <><Loader2 size={26} className="animate-spin text-accent" /><span className="text-sm font-medium text-primary">Envoi en cours…</span></>
          ) : (
            <>
              <span className="w-11 h-11 rounded-full bg-white shadow-sm flex items-center justify-center">
                <ImagePlus size={20} className="text-accent" />
              </span>
              <span className="text-sm font-semibold text-primary">Glissez une image ou <span className="text-accent underline underline-offset-2">parcourez</span></span>
              <span className="text-xs text-[#74777d]">JPG, PNG ou WebP · 5 Mo max. · idéal {dimensions}</span>
              {repli && <span className="text-xs text-[#74777d]">Facultatif : {repli}</span>}
            </>
          )}
        </button>
      )}

      {message && <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">{message}</p>}

      {!valeur && (
        modeUrl ? (
          <div className="mt-2 flex gap-2">
            <input
              type="url"
              value={saisieUrl}
              onChange={(e) => setSaisieUrl(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); validerUrl(); } }}
              placeholder="https://…"
              autoFocus
              className="flex-1 min-w-0 px-3 py-2 bg-white border border-[#c4c6cd] rounded-lg text-sm text-primary outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
            <button type="button" onClick={validerUrl} className="px-3 py-2 rounded-lg bg-primary text-white text-sm font-semibold">Utiliser</button>
            <button type="button" onClick={() => { setModeUrl(false); setErreurEnvoi(null); }} className="px-3 py-2 rounded-lg text-sm text-[#74777d] hover:bg-gray-100">Annuler</button>
          </div>
        ) : (
          <button type="button" onClick={() => setModeUrl(true)} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#74777d] hover:text-primary">
            <Link2 size={13} /> Utiliser une adresse d'image existante
          </button>
        )
      )}
    </div>
  );
}
