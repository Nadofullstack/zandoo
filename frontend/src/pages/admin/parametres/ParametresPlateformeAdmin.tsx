import { useEffect, useState } from 'react';
import {
  AlertTriangle, Banknote, Check, CreditCard, Crown, Globe2, History, Loader2, Lock, Percent, RefreshCw, Smartphone, Store,
} from 'lucide-react';
import DispositionAdmin from '../../../components/admin/layout/DispositionAdmin';
import { getParametresAdmin, modifierParametresAdmin } from '../../../services/parametresService';
import { formatMontant } from '../../../utils/montants';
import type { ReponseParametresAdmin } from '../../../types/parametres';
import EditeurFormules from '../../../components/admin/parametres/EditeurFormules';

/**
 * Administration — paramètres de la plateforme (préparation V2).
 * V1 : un pays (Bénin), une devise (XOF), modules financiers désactivés.
 */
export default function ParametresPlateformeAdmin() {
  const [donnees, setDonnees] = useState<ReponseParametresAdmin | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [enregistrement, setEnregistrement] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  /* Saisie de la commission (enregistrée sur demande, pas à chaque frappe) */
  const [taux, setTaux] = useState('');
  const [minimum, setMinimum] = useState('');
  /* Quota quotidien d'usage hors connexion de l'application installée, en minutes */
  const [quotaHorsLigne, setQuotaHorsLigne] = useState('');

  useEffect(() => {
    let annule = false;
    setChargement(true);
    setErreur(null);
    getParametresAdmin()
      .then((d) => {
        if (annule) return;
        setDonnees(d);
        setTaux(String(d.parametres.commission.tauxDefaut));
        setMinimum(String(d.parametres.commission.minimum));
        setQuotaHorsLigne(String(d.parametres.horsLigne?.quotaMinutesParJour ?? 120));
      })
      .catch((e) => { if (!annule) setErreur(e instanceof Error ? e.message : 'Chargement impossible.'); })
      .finally(() => { if (!annule) setChargement(false); });
    return () => { annule = true; };
  }, [version]);

  useEffect(() => {
    if (!succes) return;
    const t = setTimeout(() => setSucces(null), 3000);
    return () => clearTimeout(t);
  }, [succes]);

  const enregistrer = async (cle: string, modif: Parameters<typeof modifierParametresAdmin>[0], message: string) => {
    if (!donnees) return;
    setEnregistrement(cle);
    setErreur(null);
    try {
      const parametres = await modifierParametresAdmin(modif);
      setDonnees({ ...donnees, parametres });
      setSucces(message);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setEnregistrement(null);
    }
  };

  if (chargement && !donnees) {
    return <DispositionAdmin><div className="flex justify-center py-24"><Loader2 className="animate-spin text-accent" /></div></DispositionAdmin>;
  }

  if (!donnees) {
    return (
      <DispositionAdmin>
        <div className="bg-white border border-gray-200 rounded-2xl py-12 text-center">
          <p className="text-sm text-red-600 mb-3">{erreur}</p>
          <button onClick={() => setVersion((v) => v + 1)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
            <RefreshCw size={14} /> Réessayer
          </button>
        </div>
      </DispositionAdmin>
    );
  }

  const { parametres: p, referentiel, statistiques } = donnees;
  const devise = referentiel.devises.find((d) => d.code === p.devisePrincipale);

  const basculerPays = (code: string) => {
    const actif = p.paysActifs.includes(code);
    const paysActifs = actif ? p.paysActifs.filter((c) => c !== code) : [...p.paysActifs, code];
    const nom = referentiel.pays.find((x) => x.code === code)?.nom ?? code;
    enregistrer(`pays-${code}`, { paysActifs }, actif ? `${nom} fermé.` : `${nom} ouvert.`);
  };

  const quotaActuel = p.horsLigne?.quotaMinutesParJour ?? 120;
  const quotaMax = p.horsLigne?.quotaMax ?? 1440;
  const quotaSaisi = Number(quotaHorsLigne);
  const quotaModifie = quotaHorsLigne !== '' && quotaSaisi !== quotaActuel;
  const dureeLisible = (min: number) => {
    if (!Number.isFinite(min) || min <= 0) return 'hors connexion désactivé';
    const h = Math.floor(min / 60); const m = min % 60;
    return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ') + ' par jour';
  };

  const commissionModifiee = taux !== String(p.commission.tauxDefaut) || minimum !== String(p.commission.minimum);

  return (
    <DispositionAdmin>
      <header className="mb-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-primary">Paramètres de la plateforme</h1>
        <p className="text-sm text-[#74777d] mt-1">
          Pays, devise et modules financiers. En V1, ZANDOO est gratuit : les modules financiers sont prévus mais désactivés.
        </p>
      </header>

      {erreur && <p role="alert" className="mb-4 flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {erreur}</p>}
      {succes && <p role="status" className="mb-4 flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded-xl px-4 py-3"><Check size={16} /> {succes}</p>}

      <div className="grid gap-5 xl:grid-cols-2">
        {/* ── Devise ── */}
        <Carte icone={<Banknote size={18} />} titre="Devise principale">
          <p className="text-2xl font-black text-primary">{devise?.symbole} <span className="text-base font-semibold text-[#74777d]">· {devise?.nom} ({p.devisePrincipale})</span></p>
          <p className="mt-2 flex items-start gap-1.5 text-xs text-[#74777d]">
            <Lock size={12} className="mt-0.5 shrink-0" />
            Tous les prix sont enregistrés dans cette devise. Le multi-devises (conversion et affichage par pays) est prévu en V2.
          </p>
        </Carte>

        {/* ── Commissions encaissées ── */}
        <Carte icone={<Percent size={18} />} titre="Commissions enregistrées">
          <p className="text-2xl font-black text-primary">{formatMontant(statistiques.commissions.total, p.devisePrincipale)}</p>
          <p className="text-xs text-[#74777d] mt-1">
            Sur {statistiques.commissions.commandes} commande(s) non annulée(s).
            {!p.modules.commission && ' Module désactivé : aucune commission n’est calculée.'}
          </p>
        </Carte>

        {/* ── Pays ── */}
        <Carte icone={<Globe2 size={18} />} titre="Pays ouverts" className="xl:col-span-2">
          <p className="text-xs text-[#74777d] mb-3">
            Pays où l'on peut ouvrir une boutique et se faire livrer. Un pays qui compte des boutiques approuvées ne peut pas être fermé.
          </p>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {referentiel.pays.map((pays) => {
              const actif = p.paysActifs.includes(pays.code);
              const nbBoutiques = statistiques.boutiquesParPays[pays.code] ?? 0;
              const dernier = actif && p.paysActifs.length === 1;
              return (
                <li key={pays.code} className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border ${actif ? 'border-accent/40 bg-orange-50/40' : 'border-gray-200 bg-white'}`}>
                  <span className="w-9 text-center text-xs font-bold text-[#74777d]">{pays.code}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-primary truncate">{pays.nom}</span>
                    <span className="block text-[11px] text-[#74777d]">
                      {pays.devise} · {pays.indicatif}
                      {nbBoutiques > 0 && <> · <Store size={10} className="inline -mt-0.5" /> {nbBoutiques}</>}
                    </span>
                  </span>
                  <Interrupteur
                    actif={actif}
                    chargement={enregistrement === `pays-${pays.code}`}
                    desactive={dernier || (pays.devise !== p.devisePrincipale && !actif)}
                    titre={dernier ? 'Au moins un pays doit rester ouvert' : pays.devise !== p.devisePrincipale && !actif ? `Nécessite le multi-devises (${pays.devise}) — V2` : undefined}
                    onChange={() => basculerPays(pays.code)}
                    libelle={`${actif ? 'Fermer' : 'Ouvrir'} ${pays.nom}`}
                  />
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] text-[#74777d] mt-3">
            Les pays dont la devise diffère de {p.devisePrincipale} ne peuvent être ouverts qu'avec le multi-devises (V2).
          </p>
        </Carte>

        {/* ── Modules financiers ── */}
        <Carte icone={<CreditCard size={18} />} titre="Modules financiers" className="xl:col-span-2">
          <ul className="divide-y divide-gray-100">
            <LigneModule
              titre="Commission sur les ventes"
              description="Calcule et enregistre sur chaque nouvelle commande la part ZANDOO (sur le sous-total produits, hors livraison). Les commandes passées ne changent pas."
              actif={p.modules.commission}
              chargement={enregistrement === 'module-commission'}
              onChange={() => enregistrer('module-commission', { modules: { commission: !p.modules.commission } },
                p.modules.commission ? 'Commission désactivée.' : 'Commission activée pour les nouvelles commandes.')}
            />
            <LigneModule
              titre="Paiement en ligne"
              description={donnees.passerelles?.fedapay.configuree
                ? `Mobile Money et carte bancaire via FedaPay (${donnees.passerelles.fedapay.environnement === 'live' ? 'mode réel' : 'mode test'}). Le paiement à la livraison reste proposé.`
                : 'Mobile Money et carte bancaire via FedaPay. Renseignez FEDAPAY_SECRET_KEY dans la configuration du serveur pour l\'activer.'}
              actif={p.modules.paiementEnLigne}
              verrouille={donnees.passerelles?.fedapay.configuree || p.modules.paiementEnLigne ? undefined : 'Clé FedaPay manquante'}
              chargement={enregistrement === 'module-paiement'}
              onChange={() => enregistrer('module-paiement', { modules: { paiementEnLigne: !p.modules.paiementEnLigne } },
                p.modules.paiementEnLigne ? 'Paiement en ligne désactivé.' : 'Paiement en ligne activé.')}
            />
            <LigneModule
              titre="Abonnement vendeur"
              description={donnees.passerelles?.fedapay.configuree
                ? 'Formules payantes (FedaPay) qui fixent le nombre de produits en ligne par boutique. Activer ne retire aucun produit déjà en ligne : la limite bloque les nouvelles publications.'
                : "Formules payantes qui fixent le nombre de produits en ligne. Renseignez FEDAPAY_SECRET_KEY dans la configuration du serveur pour l'activer."}
              actif={p.modules.abonnementVendeur}
              verrouille={donnees.passerelles?.fedapay.configuree || p.modules.abonnementVendeur ? undefined : 'Clé FedaPay manquante'}
              chargement={enregistrement === 'module-abonnement'}
              onChange={() => enregistrer('module-abonnement', { modules: { abonnementVendeur: !p.modules.abonnementVendeur } },
                p.modules.abonnementVendeur ? 'Abonnements désactivés : plus aucune limite de produits.' : 'Abonnements activés.')}
            />
          </ul>

          {/* Réglages de la commission */}
          <form
            className="mt-4 pt-4 border-t border-gray-100 grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end"
            onSubmit={(e) => {
              e.preventDefault();
              enregistrer('commission', { commission: { tauxDefaut: Number(taux), minimum: Number(minimum) } }, 'Réglages de commission enregistrés.');
            }}
          >
            <label>
              <span className="block text-xs font-semibold text-[#74777d] mb-1">Taux par défaut (%)</span>
              <input type="number" min={0} max={referentiel.tauxCommissionMax} step="0.1" value={taux}
                onChange={(e) => setTaux(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-accent" />
            </label>
            <label>
              <span className="block text-xs font-semibold text-[#74777d] mb-1">Minimum par commande ({devise?.symbole})</span>
              <input type="number" min={0} step="1" value={minimum}
                onChange={(e) => setMinimum(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-accent" />
            </label>
            <button type="submit" disabled={!commissionModifiee || enregistrement === 'commission'}
              className="h-[38px] px-4 rounded-xl bg-primary text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-1.5">
              {enregistrement === 'commission' && <Loader2 size={14} className="animate-spin" />} Enregistrer
            </button>
            <p className="sm:col-span-3 text-[11px] text-[#74777d]">
              Maximum {referentiel.tauxCommissionMax} %. Un taux propre à une boutique peut être défini depuis sa fiche vendeur.
              {!p.modules.commission && ' Ces réglages ne s’appliquent qu’une fois le module activé.'}
            </p>
          </form>
        </Carte>

        {/* ── Formules d'abonnement ── */}
        <Carte icone={<Crown size={18} />} titre="Formules d'abonnement vendeur" className="xl:col-span-2">
          <p className="text-xs text-[#74777d] mb-4">
            Seul avantage d'une formule : le nombre de produits en ligne. À l'échéance, la boutique reçoit des rappels (7 jours et 1 jour avant),
            garde sa formule pendant le délai de grâce, puis repasse à la formule gratuite : les produits en trop sont mis hors ligne, jamais supprimés.
            {statistiques.abonnements && statistiques.abonnements.paiements > 0 && (
              <> Encaissé à ce jour : <strong className="text-primary">{formatMontant(statistiques.abonnements.revenus, p.devisePrincipale)}</strong> ({statistiques.abonnements.paiements} paiement(s)).</>
            )}
          </p>
          <EditeurFormules
            key={p.updatedAt ?? 'initial'}
            formules={p.abonnement.formules}
            delaiGraceJours={p.abonnement.delaiGraceJours}
            symbole={devise?.symbole ?? p.devisePrincipale}
            abonnes={statistiques.abonnements?.parFormule ?? {}}
            enregistrement={enregistrement === 'formules'}
            onEnregistrer={(formules, delaiGraceJours) =>
              enregistrer('formules', { abonnement: { formules, delaiGraceJours } }, 'Formules enregistrées.')}
          />
        </Carte>

        {/* ── Application installable : hors connexion ── */}
        <Carte icone={<Smartphone size={18} />} titre="Application — consultation hors connexion" className="xl:col-span-2">
          <p className="text-xs text-[#74777d] mb-4">
            Chaque utilisateur de l'application peut la consulter sans internet pendant ce temps chaque jour (catalogue, commandes, profil déjà chargés).
            Le décompte est invisible pour l'utilisateur ; une fois le quota épuisé, l'application demande une connexion.
            Le quota se recharge chaque jour, selon la date du serveur. 0 = consultation hors connexion désactivée.
          </p>
          <form
            className="grid gap-3 sm:grid-cols-[minmax(0,16rem)_auto] items-end"
            onSubmit={(e) => {
              e.preventDefault();
              enregistrer('hors-ligne', { horsLigne: { quotaMinutesParJour: quotaSaisi } }, 'Quota hors connexion enregistré.');
            }}
          >
            <label>
              <span className="block text-xs font-semibold text-[#74777d] mb-1">Quota quotidien (minutes)</span>
              <input type="number" min={0} max={quotaMax} step={15} value={quotaHorsLigne}
                onChange={(e) => setQuotaHorsLigne(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-accent" />
            </label>
            <button type="submit" disabled={!quotaModifie || enregistrement === 'hors-ligne'}
              className="h-[38px] px-4 rounded-xl bg-primary text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-1.5">
              {enregistrement === 'hors-ligne' && <Loader2 size={14} className="animate-spin" />} Enregistrer
            </button>
            <p className="sm:col-span-2 text-[11px] text-[#74777d]">
              Soit <strong className="text-primary">{dureeLisible(quotaHorsLigne === '' ? quotaActuel : quotaSaisi)}</strong>. Maximum {quotaMax} minutes (24 h).
            </p>
          </form>
        </Carte>

        {/* ── Historique ── */}
        <Carte icone={<History size={18} />} titre="Dernières modifications" className="xl:col-span-2">
          {p.historique.length === 0 ? (
            <p className="text-sm text-[#74777d]">Aucune modification pour le moment : valeurs V1 par défaut.</p>
          ) : (
            <ul className="space-y-2">
              {p.historique.map((h, i) => (
                <li key={i} className="flex flex-wrap gap-x-2 text-sm">
                  <span className="text-[#74777d] tabular-nums">{new Date(h.modifieAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                  <span className="font-semibold text-primary">{h.auteur}</span>
                  <span className="text-gray-600">{h.resume}</span>
                </li>
              ))}
            </ul>
          )}
        </Carte>
      </div>
    </DispositionAdmin>
  );
}

function Carte({ icone, titre, children, className = '' }: { icone: React.ReactNode; titre: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`bg-white rounded-2xl border border-gray-200 p-5 ${className}`}>
      <h2 className="flex items-center gap-2 text-sm font-bold text-primary mb-3">
        <span className="w-8 h-8 rounded-lg bg-orange-50 text-accent flex items-center justify-center">{icone}</span>
        {titre}
      </h2>
      {children}
    </section>
  );
}

function LigneModule({ titre, description, actif, chargement = false, verrouille, onChange }: {
  titre: string; description: string; actif: boolean; chargement?: boolean; verrouille?: string; onChange?: () => void;
}) {
  return (
    <li className="flex items-start gap-4 py-3">
      <div className="flex-1">
        <p className="text-sm font-semibold text-primary flex items-center gap-2">
          {titre}
          {verrouille && <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-gray-100 text-[#74777d]"><Lock size={9} /> {verrouille}</span>}
        </p>
        <p className="text-xs text-[#74777d] mt-0.5 leading-relaxed">{description}</p>
      </div>
      <Interrupteur actif={actif} chargement={chargement} desactive={!!verrouille} onChange={onChange ?? (() => {})} libelle={titre} />
    </li>
  );
}

function Interrupteur({ actif, chargement, desactive = false, titre, onChange, libelle }: {
  actif: boolean; chargement: boolean; desactive?: boolean; titre?: string; onChange: () => void; libelle: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={actif}
      aria-label={libelle}
      title={titre}
      disabled={desactive || chargement}
      onClick={onChange}
      className={`relative shrink-0 w-11 h-6 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${actif ? 'bg-accent' : 'bg-gray-200'}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform flex items-center justify-center ${actif ? 'translate-x-5' : ''}`}>
        {chargement && <Loader2 size={11} className="animate-spin text-accent" />}
      </span>
    </button>
  );
}
