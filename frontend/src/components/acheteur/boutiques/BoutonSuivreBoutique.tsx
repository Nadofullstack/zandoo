import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellPlus, BellRing, Loader2 } from 'lucide-react';
import { lireSession } from '../../../services/auth/authService';
import {
  getAbonnement,
  nePlusSuivreBoutique,
  suivreBoutique,
} from '../../../services/acheteur/acheteurBoutiqueService';

interface Props {
  slug: string;
  /** Nombre d'abonnés renvoyé par la vitrine (affiché avant l'appel d'état) */
  nombreInitial?: number;
}

/**
 * « Suivre » une boutique : l'utilisateur sera prévenu de ses nouveaux produits.
 * Mise à jour optimiste ; non connecté → page de connexion puis retour ici.
 */
export default function BoutonSuivreBoutique({ slug, nombreInitial = 0 }: Props) {
  const navigate = useNavigate();
  const connecte = !!lireSession();
  const [abonne, setAbonne] = useState(false);
  const [nombre, setNombre] = useState(nombreInitial);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (!connecte) return;
    let annule = false;
    getAbonnement(slug)
      .then((e) => { if (!annule) { setAbonne(e.abonne); setNombre(e.nombreAbonnes); } })
      .catch(() => {});
    return () => { annule = true; };
  }, [slug, connecte]);

  const basculer = async () => {
    if (enCours) return;
    if (!connecte) {
      navigate('/connexion', { state: { from: window.location.pathname + window.location.search } });
      return;
    }
    const precedent = { abonne, nombre };
    setEnCours(true);
    setErreur(null);
    setAbonne(!abonne);
    setNombre((n) => Math.max(0, n + (abonne ? -1 : 1)));
    try {
      const e = abonne ? await nePlusSuivreBoutique(slug) : await suivreBoutique(slug);
      setAbonne(e.abonne);
      setNombre(e.nombreAbonnes);
    } catch (err) {
      setAbonne(precedent.abonne);
      setNombre(precedent.nombre);
      setErreur(err instanceof Error ? err.message : 'Action impossible pour le moment.');
    } finally {
      setEnCours(false);
    }
  };

  return (
    <span className="relative inline-flex flex-col items-stretch">
      <button
        type="button"
        onClick={basculer}
        disabled={enCours}
        aria-pressed={abonne}
        title={abonne ? 'Ne plus suivre cette boutique' : 'Être prévenu de ses nouveaux produits'}
        className={[
          'cursor-pointer inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors disabled:opacity-70',
          abonne
            ? 'bg-white border-2 border-[#011023] text-[#011023] hover:border-red-400 hover:text-red-600'
            : 'bg-[#011023] text-white hover:bg-[#0a2a4f]',
        ].join(' ')}
      >
        {enCours ? <Loader2 size={18} className="animate-spin" /> : abonne ? <BellRing size={18} /> : <BellPlus size={18} />}
        {abonne ? 'Abonné' : 'Suivre'}
        {nombre > 0 && <span className="ml-1 text-xs font-normal opacity-70 tabular-nums">· {nombre.toLocaleString('fr-FR')}</span>}
      </button>
      {erreur && (
        <span role="alert" className="absolute left-0 right-0 top-full mt-1 z-20 text-[11px] leading-tight text-red-600 bg-white border border-red-100 rounded-lg px-2 py-1 shadow-sm">
          {erreur}
        </span>
      )}
    </span>
  );
}
