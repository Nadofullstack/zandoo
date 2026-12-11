import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, CalendarClock, Check, Crown, Loader2, Lock, Package } from 'lucide-react';
import DispositionVendeur from '../../components/vendeur/layout/DispositionVendeur';
import Alert from '../../components/ui/Alert';
import { getMonAbonnement, payerAbonnement } from '../../services/vendeur/vendeurAbonnementService';
import type { MonAbonnement } from '../../types/abonnement';
import { formatMontant } from '../../utils/montants';

const dateFr = (d: string | null) =>
  d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

const libelleLimite = (l: number | null) => (l === null ? 'Produits illimités' : `${l} produits en ligne`);

const LIBELLE_STATUT: Record<string, string> = {
  pending: 'En attente', approved: 'Payé', transferred: 'Payé', declined: 'Refusé',
  canceled: 'Annulé', expired: 'Expiré', refunded: 'Remboursé',
};

/**
 * Espace vendeur — formule d'abonnement, quota de produits et paiement (FedaPay).
 * Seul avantage d'une formule payante : le nombre de produits en ligne.
 */
export default function AbonnementPage() {
  const [donnees, setDonnees] = useState<MonAbonnement | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [mois, setMois] = useState(1);
  const [paiementEnCours, setPaiementEnCours] = useState<string | null>(null);

  useEffect(() => {
    let annule = false;
    getMonAbonnement()
      .then((d) => { if (!annule) setDonnees(d); })
      .catch((e) => { if (!annule) setErreur(e instanceof Error ? e.message : 'Impossible de charger votre abonnement.'); })
      .finally(() => { if (!annule) setChargement(false); });
    return () => { annule = true; };
  }, []);

  const payer = async (code: string) => {
    setPaiementEnCours(code);
    setErreur(null);
    try {
      window.location.href = await payerAbonnement(code, mois);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Impossible d\'ouvrir le paiement.');
      setPaiementEnCours(null);
    }
  };

  return (
    <DispositionVendeur>
      <header className="mb-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-primary flex items-center gap-2">
          <Crown size={22} className="text-accent" aria-hidden />
          Mon abonnement
        </h1>
        <p className="text-sm text-[#74777d] mt-1">Choisissez combien de produits votre boutique peut mettre en ligne.</p>
      </header>

      {erreur && <div className="mb-5"><Alert variant="error">{erreur}</Alert></div>}

      {chargement || !donnees ? (
        !erreur && <div className="flex justify-center py-20"><Loader2 size={28} className="animate-spin text-accent" /></div>
      ) : !donnees.moduleActif ? (
        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center">
          <BadgeCheck size={40} className="mx-auto mb-3 text-emerald-500" />
          <p className="font-bold text-primary">Votre boutique est gratuite et sans limite.</p>
          <p className="text-sm text-[#74777d] mt-1">Les formules d'abonnement ne sont pas encore proposées sur ZANDOO.</p>
        </div>
      ) : (
        <Contenu donnees={donnees} mois={mois} setMois={setMois} payer={payer} paiementEnCours={paiementEnCours} />
      )}
    </DispositionVendeur>
  );
}

function Contenu({ donnees: d, mois, setMois, payer, paiementEnCours }: {
  donnees: MonAbonnement;
  mois: number;
  setMois: (m: number) => void;
  payer: (code: string) => void;
  paiementEnCours: string | null;
}) {
  const { produits } = d;
  const pourcentage = produits.limite ? Math.min(100, Math.round((produits.enLigne / produits.limite) * 100)) : 0;
  const plein = produits.limite !== null && produits.enLigne >= produits.limite;
  const payante = d.etat === 'actif' || d.etat === 'grace';

  return (
    <div className="space-y-6">
      {/* ── Formule en cours ── */}
      <section className="bg-white border border-gray-200 rounded-2xl p-5 sm:p-6 grid gap-5 md:grid-cols-2">
        <div>
          <p className="text-xs font-semibold text-[#74777d] uppercase tracking-wide">Formule en cours</p>
          <p className="text-2xl font-black text-primary mt-1">{d.formuleCourante.nom}</p>
          {d.etat === 'actif' && (
            <p className="text-sm text-[#74777d] mt-1 flex items-center gap-1.5">
              <CalendarClock size={14} /> Jusqu'au {dateFr(d.expireAt)}
            </p>
          )}
          {d.etat === 'grace' && (
            <p className="text-sm text-amber-700 mt-1">
              Échue le {dateFr(d.expireAt)}. Vos avantages sont maintenus jusqu'au {dateFr(d.finGraceAt)}, puis retour à la formule gratuite.
            </p>
          )}
        </div>
        <div>
          <p className="text-xs font-semibold text-[#74777d] uppercase tracking-wide flex items-center gap-1.5">
            <Package size={13} /> Produits en ligne
          </p>
          <p className="text-2xl font-black text-primary mt-1">
            {produits.enLigne}
            <span className="text-base font-semibold text-[#74777d]"> / {produits.limite ?? '∞'}</span>
          </p>
          {produits.limite !== null && (
            <div className="mt-2 h-2 rounded-full bg-gray-100 overflow-hidden" aria-hidden>
              <div className={`h-full rounded-full ${plein ? 'bg-red-500' : 'bg-accent'}`} style={{ width: `${pourcentage}%` }} />
            </div>
          )}
          {plein && <p className="text-xs text-red-600 mt-2">Limite atteinte : passez à une formule supérieure pour publier de nouveaux produits.</p>}
          {produits.masquesAbonnement > 0 && (
            <p className="text-xs text-amber-700 mt-2">
              {produits.masquesAbonnement} produit(s) hors ligne car au-delà de votre limite. Ils reviendront en ligne dès que vous aurez de la place.{' '}
              <Link to="/vendeur/produits" className="underline">Voir mes produits</Link>
            </p>
          )}
        </div>
      </section>

      {!d.paiementDisponible && (
        <Alert variant="info">Le paiement en ligne est momentanément indisponible. Réessayez plus tard ou contactez l'équipe ZANDOO.</Alert>
      )}

      {/* ── Durée ── */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2 className="text-lg font-black text-primary">Formules</h2>
          <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1" role="radiogroup" aria-label="Durée">
            {d.durees.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mois === m} onClick={() => setMois(m)}
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${mois === m ? 'bg-primary text-white' : 'text-[#74777d] hover:bg-gray-50'}`}>
                {m} mois
              </button>
            ))}
          </div>
        </div>

        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {d.formules.map((f) => {
            const courante = f.code === d.formuleCourante.code;
            const gratuite = f.prixMensuel === 0;
            const renouveler = courante && payante;
            return (
              <li key={f.code} className={`bg-white rounded-2xl border p-5 flex flex-col ${courante ? 'border-accent ring-1 ring-accent/30' : 'border-gray-200'}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-black text-primary text-lg">{f.nom}</p>
                  {courante && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-accent">Actuelle</span>}
                </div>
                {f.description && <p className="text-sm text-[#74777d] mt-1">{f.description}</p>}
                <p className="mt-4 text-2xl font-black text-primary">
                  {gratuite ? 'Gratuit' : formatMontant(f.prixMensuel, d.devise)}
                  {!gratuite && <span className="text-sm font-semibold text-[#74777d]"> / mois</span>}
                </p>
                <p className="mt-3 flex items-center gap-2 text-sm text-primary"><Check size={15} className="text-emerald-500" /> {libelleLimite(f.limiteProduits)}</p>

                <div className="mt-auto pt-5">
                  {gratuite ? (
                    <p className="text-xs text-[#74777d]">{courante ? 'Formule de base, sans engagement.' : `Appliquée automatiquement si votre abonnement n'est pas renouvelé (après ${d.delaiGraceJours} jours de grâce).`}</p>
                  ) : !f.enVente ? (
                    <p className="text-xs text-[#74777d] flex items-center gap-1.5"><Lock size={12} /> Cette formule n'est plus proposée.</p>
                  ) : (
                    <>
                      <button type="button" onClick={() => payer(f.code)}
                        disabled={!d.paiementDisponible || paiementEnCours !== null}
                        className="w-full py-2.5 rounded-xl bg-primary text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-2">
                        {paiementEnCours === f.code && <Loader2 size={14} className="animate-spin" />}
                        {renouveler ? 'Prolonger' : 'Choisir'} · {formatMontant(f.prixMensuel * mois, d.devise)}
                      </button>
                      <p className="text-[11px] text-[#74777d] mt-2 text-center">
                        {renouveler
                          ? `Ajoute ${mois} mois après le ${dateFr(d.expireAt)}.`
                          : payante
                            ? 'Démarre aujourd\'hui. Le temps restant de votre formule actuelle est converti, aucun jour payé n\'est perdu.'
                            : `Mobile Money ou carte · ${mois} mois`}
                      </p>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ── Historique ── */}
      {d.paiements.length > 0 && (
        <section className="bg-white border border-gray-200 rounded-2xl p-5">
          <h2 className="font-black text-primary mb-3">Historique</h2>
          <ul className="divide-y divide-gray-100 text-sm">
            {d.paiements.map((p) => (
              <li key={p._id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-primary font-semibold">
                  {p.formule.nom} · {p.mois} mois
                  {p.passerelle === 'admin' && <span className="text-[#74777d] font-normal"> (attribué par ZANDOO)</span>}
                </span>
                <span className="text-[#74777d]">{new Date(p.createdAt).toLocaleDateString('fr-FR')}</span>
                <span className="font-semibold text-primary">{formatMontant(p.montant, p.devise)}</span>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${p.paye ? 'bg-emerald-50 text-emerald-700' : p.statut === 'pending' ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-[#74777d]'}`}>
                  {p.paye ? 'Payé' : LIBELLE_STATUT[p.statut] ?? p.statut}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
