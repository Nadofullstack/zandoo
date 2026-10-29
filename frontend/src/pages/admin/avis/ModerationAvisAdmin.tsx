import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Loader2, MessageSquareText, RefreshCw, Store } from 'lucide-react';
import DispositionAdmin from '../../../components/admin/layout/DispositionAdmin';
import Pagination from '../../../components/admin/modal/Pagination';
import Alert from '../../../components/ui/Alert';
import EtoilesNote from '../../../components/ui/EtoilesNote';
import { getAvisAdmin, modifierStatutAvis } from '../../../services/admin/adminAvisService';
import type { AvisAdmin, Pagination as TypePagination, StatutAvis } from '../../../types/admin';

const MOTIFS = ['Propos injurieux ou haineux', 'Spam ou publicité', 'Hors sujet (ne concerne pas le produit)', 'Données personnelles divulguées'];

/** Administration — modération des avis clients (masquer / republier). */
export default function ModerationAvisAdmin() {
  const [statut, setStatut]   = useState<StatutAvis | ''>('');
  const [note, setNote]       = useState<number | ''>('');
  const [page, setPage]       = useState(1);
  const [avis, setAvis]       = useState<AvisAdmin[]>([]);
  const [pagination, setPagination] = useState<TypePagination | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur]   = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let annule = false;
    const charger = async () => {
      setChargement(true);
      setErreur(null);
      try {
        const { data } = await getAvisAdmin({ statut: statut || undefined, note: note || undefined, page, limite: 15 });
        if (annule) return;
        setAvis(data.avis);
        setPagination(data.pagination);
      } catch (e) {
        if (!annule) setErreur(e instanceof Error ? e.message : 'Impossible de charger les avis.');
      } finally {
        if (!annule) setChargement(false);
      }
    };
    charger();
    return () => { annule = true; };
  }, [statut, note, page, version]);

  const mettreAJour = (maj: AvisAdmin) => setAvis((liste) => liste.map((a) => (a._id === maj._id ? { ...a, ...maj } : a)));

  return (
    <DispositionAdmin>
      <header className="mb-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-primary">Avis clients</h1>
        <p className="text-sm text-[#74777d] mt-1">Masquez les avis abusifs : ils disparaissent du site et ne comptent plus dans la note du produit.</p>
      </header>

      {/* Filtres */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-5">
        <div role="tablist" aria-label="Statut des avis" className="inline-flex p-1 rounded-xl bg-gray-100 self-start">
          {([['', 'Tous'], ['publie', 'Publiés'], ['masque', 'Masqués']] as const).map(([v, l]) => (
            <button
              key={v || 'tous'}
              role="tab"
              aria-selected={statut === v}
              onClick={() => { setStatut(v); setPage(1); }}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors ${statut === v ? 'bg-white text-primary shadow-sm' : 'text-[#74777d] hover:text-primary'}`}
            >
              {l}
            </button>
          ))}
        </div>
        <select
          value={note}
          onChange={(e) => { setNote(e.target.value ? Number(e.target.value) : ''); setPage(1); }}
          aria-label="Filtrer par note"
          className="sm:ml-auto px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white text-primary focus:outline-none focus:border-accent"
        >
          <option value="">Toutes les notes</option>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} étoile{n > 1 ? 's' : ''}</option>)}
        </select>
      </div>

      {erreur ? (
        <div className="bg-white border border-gray-200 rounded-2xl py-12 text-center">
          <p className="text-sm text-gray-600">{erreur}</p>
          <button onClick={() => setVersion((v) => v + 1)} className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border border-gray-200 hover:bg-gray-50">
            <RefreshCw size={14} /> Réessayer
          </button>
        </div>
      ) : chargement && avis.length === 0 ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-36 rounded-2xl bg-white border border-gray-200 animate-pulse" />)}</div>
      ) : avis.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-2xl py-14 text-center">
          <MessageSquareText size={28} className="mx-auto text-gray-300 mb-3" />
          <p className="text-sm text-[#74777d]">Aucun avis pour ces critères.</p>
        </div>
      ) : (
        <ul className={`space-y-3 transition-opacity ${chargement ? 'opacity-60' : ''}`}>
          {avis.map((a) => <CarteAvisAdmin key={a._id} avis={a} onMisAJour={mettreAJour} />)}
        </ul>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="mt-5">
          <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} limite={pagination.limite} onChangerPage={setPage} />
        </div>
      )}
    </DispositionAdmin>
  );
}

function CarteAvisAdmin({ avis: a, onMisAJour }: { avis: AvisAdmin; onMisAJour: (a: AvisAdmin) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [motif, setMotif]   = useState('');
  const [envoi, setEnvoi]   = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const masque = a.statut === 'masque';

  const changer = async (statut: StatutAvis) => {
    if (statut === 'masque' && motif.trim().length < 5) { setErreur('Indiquez le motif du masquage.'); return; }
    setEnvoi(true);
    setErreur(null);
    try {
      onMisAJour(await modifierStatutAvis(a._id, statut, motif.trim()));
      setOuvert(false);
      setMotif('');
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Action impossible.');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <li className={`rounded-2xl border p-4 sm:p-5 ${masque ? 'bg-gray-50 border-gray-200' : 'bg-white border-gray-200'}`}>
      <div className="flex flex-col sm:flex-row sm:items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <EtoilesNote note={a.note} taille={14} />
            {masque && <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-200 text-gray-700"><EyeOff size={11} /> Masqué</span>}
            <span className="text-xs text-[#74777d]">{new Date(a.createdAt).toLocaleDateString('fr-FR')}</span>
          </div>
          {a.titre && <p className={`mt-2 text-sm font-bold ${masque ? 'text-gray-500' : 'text-primary'}`}>{a.titre}</p>}
          {a.commentaire && <p className={`mt-1 text-sm whitespace-pre-line break-words ${masque ? 'text-gray-500' : 'text-gray-700'}`}>{a.commentaire}</p>}
          <p className="mt-3 text-xs text-[#74777d] flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Par <strong className="text-primary">{a.acheteur?.fullName ?? 'Compte supprimé'}</strong>{a.acheteur?.email && <span className="hidden sm:inline"> · {a.acheteur.email}</span>}</span>
            {a.produit && <Link to={`/produit/${a.produit.slug}`} target="_blank" className="text-accent hover:underline truncate max-w-[240px]">{a.produit.nom}</Link>}
            {a.vendeur && <span className="inline-flex items-center gap-1"><Store size={12} /> {a.vendeur.nomEntreprise}</span>}
          </p>
          {masque && a.motifMasquage && <p className="mt-2 text-xs text-gray-600 bg-white border border-gray-200 rounded-lg px-3 py-2"><strong>Motif :</strong> {a.motifMasquage}</p>}
        </div>

        <div className="shrink-0">
          {masque ? (
            <button onClick={() => changer('publie')} disabled={envoi} className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold text-emerald-700 border border-emerald-200 hover:bg-emerald-50 disabled:opacity-60">
              {envoi ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />} Republier
            </button>
          ) : !ouvert && (
            <button onClick={() => setOuvert(true)} className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold text-red-600 border border-red-200 hover:bg-red-50">
              <EyeOff size={14} /> Masquer
            </button>
          )}
        </div>
      </div>

      {ouvert && !masque && (
        <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
          <div className="flex flex-wrap gap-2">
            {MOTIFS.map((m) => (
              <button key={m} type="button" onClick={() => setMotif(m)} className={`text-xs font-medium px-3 py-1.5 rounded-full border ${motif === m ? 'border-red-300 bg-red-50 text-red-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>{m}</button>
            ))}
          </div>
          <input
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
            maxLength={300}
            placeholder="Motif du masquage (conservé pour l'historique)"
            aria-label="Motif du masquage"
            className="w-full px-4 py-2.5 border border-[#c4c6cd] rounded-xl text-sm text-primary focus:outline-none focus:ring-2 focus:border-accent focus:ring-accent/20"
          />
          {erreur && <Alert variant="error">{erreur}</Alert>}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button onClick={() => { setOuvert(false); setErreur(null); }} disabled={envoi} className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-100">Annuler</button>
            <button onClick={() => changer('masque')} disabled={envoi} className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60">
              {envoi && <Loader2 size={14} className="animate-spin" />} Masquer l'avis
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
