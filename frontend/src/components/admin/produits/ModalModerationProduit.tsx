import { useEffect, useState } from 'react';
import { Loader2, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import type { Produit } from '../../../types/admin';

const MOTIFS_SUGGERES = [
  'Produit interdit à la vente',
  'Contrefaçon ou atteinte à une marque',
  'Photos ou description trompeuses',
  'Prix manifestement abusif',
  'Signalements répétés de clients',
];

interface Props {
  produit: Produit | null;
  onConfirmer: (motif: string) => Promise<void>;
  onFermer: () => void;
}

/**
 * Suspension (motif obligatoire, transmis au vendeur) ou réactivation d'un produit.
 * Le mode dépend de l'état actuel du produit.
 */
export default function ModalModerationProduit({ produit, onConfirmer, onFermer }: Props) {
  const [motif, setMotif]   = useState('');
  const [envoi, setEnvoi]   = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const suspendu = produit?.moderation?.statut === 'suspendu';

  useEffect(() => {
    if (!produit) return;
    const surTouche = (e: KeyboardEvent) => { if (e.key === 'Escape' && !envoi) onFermer(); };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [produit, envoi, onFermer]);

  if (!produit) return null;

  const confirmer = async () => {
    if (!suspendu && motif.trim().length < 5) { setErreur('Indiquez le motif (5 caractères minimum) : il sera communiqué au vendeur.'); return; }
    setEnvoi(true);
    setErreur(null);
    try {
      await onConfirmer(motif.trim());
      setMotif('');
      onFermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Action impossible.');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="titre-moderation">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !envoi && onFermer()} />

      <div className="relative w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl">
        <header className="flex items-start gap-3 p-5 border-b border-gray-100">
          <span className={`p-2 rounded-full shrink-0 ${suspendu ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
            {suspendu ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />}
          </span>
          <div className="flex-1 min-w-0">
            <h2 id="titre-moderation" className="text-base font-bold text-primary">
              {suspendu ? 'Réactiver ce produit ?' : 'Suspendre ce produit ?'}
            </h2>
            <p className="text-sm text-[#74777d] mt-0.5 truncate">{produit.nom}</p>
          </div>
          <button onClick={onFermer} disabled={envoi} className="p-1 rounded-lg text-gray-400 hover:bg-gray-100" aria-label="Fermer"><X size={18} /></button>
        </header>

        <div className="p-5 space-y-4">
          {suspendu ? (
            <>
              <p className="text-sm text-gray-700">Le produit redeviendra visible et pourra de nouveau être commandé. Le vendeur sera prévenu.</p>
              {produit.moderation?.motif && (
                <p className="text-sm text-gray-600 bg-gray-50 rounded-xl px-4 py-3"><span className="font-semibold">Motif de la suspension :</span> {produit.moderation.motif}</p>
              )}
            </>
          ) : (
            <>
              <p className="text-sm text-gray-700">
                Le produit disparaîtra immédiatement du site (catalogue, recherche, boutique, promotions) et ne pourra plus être acheté.
                Le vendeur sera notifié avec le motif.
              </p>
              <div className="flex flex-wrap gap-2">
                {MOTIFS_SUGGERES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMotif(m)}
                    className={`text-xs font-medium px-3 py-1.5 rounded-full border transition-colors ${motif === m ? 'border-red-300 bg-red-50 text-red-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div>
                <label htmlFor="motif-moderation" className="label-admin">Motif communiqué au vendeur *</label>
                <textarea
                  id="motif-moderation"
                  value={motif}
                  onChange={(e) => setMotif(e.target.value)}
                  maxLength={500}
                  rows={3}
                  className="w-full px-4 py-2.5 border border-[#c4c6cd] rounded-xl text-sm text-primary focus:outline-none focus:ring-2 focus:border-accent focus:ring-accent/20 resize-none"
                />
              </div>
            </>
          )}
          {erreur && <p className="text-sm text-red-600" role="alert">{erreur}</p>}
        </div>

        <footer className="flex flex-col-reverse sm:flex-row gap-2 p-5 pt-0">
          <button onClick={onFermer} disabled={envoi} className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-gray-700 border border-gray-200 hover:bg-gray-50">Annuler</button>
          <button
            onClick={confirmer}
            disabled={envoi}
            className={`flex-1 py-2.5 rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-70 ${suspendu ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}`}
          >
            {envoi && <Loader2 size={16} className="animate-spin" />}
            {suspendu ? 'Réactiver' : 'Suspendre le produit'}
          </button>
        </footer>
      </div>
    </div>
  );
}
