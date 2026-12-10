import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Percent } from 'lucide-react';
import { modifierCommissionVendeur } from '../../../services/parametresService';

interface Props {
  vendeurId: string;
  /** Taux propre actuel ; null/undefined = taux par défaut de la plateforme */
  tauxInitial?: number | null;
}

/**
 * Taux de commission propre à une boutique (V2). Vide = taux par défaut.
 * Sans effet tant que le module « commission » est désactivé dans les paramètres.
 */
export default function CommissionVendeur({ vendeurId, tauxInitial = null }: Props) {
  const [taux, setTaux] = useState(tauxInitial === null || tauxInitial === undefined ? '' : String(tauxInitial));
  const [enregistre, setEnregistre] = useState(taux);
  const [chargement, setChargement] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'erreur'; texte: string } | null>(null);

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault();
    setChargement(true);
    setMessage(null);
    try {
      const { taux: t } = await modifierCommissionVendeur(vendeurId, taux === '' ? null : Number(taux));
      const valeur = t === null || t === undefined ? '' : String(t);
      setTaux(valeur);
      setEnregistre(valeur);
      setMessage({ type: 'ok', texte: valeur === '' ? 'Taux par défaut appliqué.' : `Taux de ${valeur} % enregistré.` });
    } catch (err) {
      setMessage({ type: 'erreur', texte: err instanceof Error ? err.message : 'Enregistrement impossible.' });
    } finally {
      setChargement(false);
    }
  };

  return (
    <form onSubmit={enregistrer} className="bg-surface border border-gray-200 rounded-xl p-5">
      <h2 className="text-sm font-bold text-primary uppercase tracking-wider mb-3 flex items-center gap-2">
        <Percent size={15} className="text-accent" aria-hidden="true" />
        Commission
      </h2>
      <label className="block">
        <span className="block text-xs text-[#74777d] mb-1">Taux propre à cette boutique (%)</span>
        <div className="flex gap-2">
          <input
            type="number" min={0} max={30} step="0.1" value={taux}
            onChange={(e) => setTaux(e.target.value)}
            placeholder="Taux par défaut"
            className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-accent"
          />
          <button type="submit" disabled={chargement || taux === enregistre}
            className="px-3 py-2 rounded-lg bg-primary text-white text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1">
            {chargement && <Loader2 size={12} className="animate-spin" />} OK
          </button>
        </div>
      </label>
      {message && (
        <p role={message.type === 'erreur' ? 'alert' : 'status'} className={`text-xs mt-2 ${message.type === 'erreur' ? 'text-red-600' : 'text-green-600'}`}>
          {message.texte}
        </p>
      )}
      <p className="text-[11px] text-[#74777d] mt-2 leading-relaxed">
        Laisser vide pour appliquer le taux par défaut. Sans effet tant que le module est désactivé dans les{' '}
        <Link to="/admin/parametres" className="text-accent hover:underline">paramètres</Link>.
      </p>
    </form>
  );
}
