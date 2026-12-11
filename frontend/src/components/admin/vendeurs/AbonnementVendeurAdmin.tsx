import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Loader2 } from 'lucide-react';
import { attribuerAbonnementVendeur, getParametresAdmin } from '../../../services/parametresService';
import type { FormuleAbonnement } from '../../../types/abonnement';

interface Props {
  vendeurId: string;
  abonnementInitial?: { formule?: string; expireAt?: string | null } | null;
}

const dateFr = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

/**
 * Attribution manuelle d'une formule d'abonnement (paiement hors ligne, geste commercial).
 * Même règle qu'un paiement en ligne : même formule = prolongation, autre formule = prorata.
 */
export default function AbonnementVendeurAdmin({ vendeurId, abonnementInitial }: Props) {
  const [formules, setFormules] = useState<FormuleAbonnement[]>([]);
  const [moduleActif, setModuleActif] = useState(false);
  const [actuel, setActuel] = useState({ formule: abonnementInitial?.formule ?? 'gratuit', expireAt: abonnementInitial?.expireAt ?? null });
  const [formule, setFormule] = useState('');
  const [mois, setMois] = useState('1');
  const [montant, setMontant] = useState('');
  const [chargement, setChargement] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'erreur'; texte: string } | null>(null);

  useEffect(() => {
    getParametresAdmin()
      .then((d) => { setFormules(d.parametres.abonnement.formules); setModuleActif(d.parametres.modules.abonnementVendeur); })
      .catch(() => setMessage({ type: 'erreur', texte: 'Formules indisponibles.' }));
  }, []);

  const nomFormule = (code: string) => formules.find((f) => f.code === code)?.nom ?? code;
  const gratuite = formule === 'gratuit';

  const attribuer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formule) return;
    setChargement(true);
    setMessage(null);
    try {
      const r = await attribuerAbonnementVendeur(vendeurId, formule, gratuite ? undefined : Number(mois), montant === '' ? 0 : Number(montant));
      setActuel({ formule: r.abonnement.formule, expireAt: r.abonnement.expireAt });
      setMessage({ type: 'ok', texte: r.message });
      setFormule('');
      setMontant('');
    } catch (err) {
      setMessage({ type: 'erreur', texte: err instanceof Error ? err.message : 'Attribution impossible.' });
    } finally {
      setChargement(false);
    }
  };

  const enCours = actuel.formule !== 'gratuit' && actuel.expireAt;
  const champ = 'w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-accent';

  return (
    <form onSubmit={attribuer} className="bg-surface border border-gray-200 rounded-xl p-5">
      <h2 className="text-sm font-bold text-primary uppercase tracking-wider mb-3 flex items-center gap-2">
        <Crown size={15} className="text-accent" aria-hidden="true" />
        Abonnement
      </h2>
      <p className="text-sm text-primary">
        <strong>{nomFormule(actuel.formule)}</strong>
        {enCours && <span className="text-[#74777d]"> · jusqu'au {dateFr(actuel.expireAt)}</span>}
      </p>

      <div className="grid gap-2 mt-3">
        <select value={formule} onChange={(e) => setFormule(e.target.value)} className={champ} aria-label="Formule à attribuer">
          <option value="">Attribuer une formule…</option>
          {formules.map((f) => <option key={f.code} value={f.code}>{f.nom}{f.code === 'gratuit' ? ' (retour immédiat)' : ''}</option>)}
        </select>
        {formule && !gratuite && (
          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className="block text-[11px] text-[#74777d] mb-0.5">Durée (mois)</span>
              <input type="number" min={1} max={12} step={1} value={mois} onChange={(e) => setMois(e.target.value)} className={champ} required />
            </label>
            <label>
              <span className="block text-[11px] text-[#74777d] mb-0.5">Encaissé hors ligne</span>
              <input type="number" min={0} step={1} value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="0 = offert" className={champ} />
            </label>
          </div>
        )}
        {formule && (
          <button type="submit" disabled={chargement}
            className="px-3 py-2 rounded-lg bg-primary text-white text-xs font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-1">
            {chargement && <Loader2 size={12} className="animate-spin" />} {gratuite ? 'Repasser en gratuit' : 'Attribuer'}
          </button>
        )}
      </div>

      {message && (
        <p role={message.type === 'erreur' ? 'alert' : 'status'} className={`text-xs mt-2 ${message.type === 'erreur' ? 'text-red-600' : 'text-green-600'}`}>
          {message.texte}
        </p>
      )}
      <p className="text-[11px] text-[#74777d] mt-2 leading-relaxed">
        Pour un paiement reçu hors ligne ou un geste commercial. La boutique est prévenue.
        {!moduleActif && <> Aucune limite ne s'applique tant que le module est désactivé dans les{' '}
          <Link to="/admin/parametres" className="text-accent hover:underline">paramètres</Link>.</>}
      </p>
    </form>
  );
}
