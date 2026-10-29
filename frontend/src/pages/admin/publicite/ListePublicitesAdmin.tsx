import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { Megaphone, Eye, PauseCircle, PlayCircle, Trash2, Plus, Loader2, PenLine, ImageOff, MousePointerClick } from 'lucide-react';
import DispositionAdmin from '../../../components/admin/layout/DispositionAdmin';
import CarteStatistique from '../../../components/admin/modal/CarteStatistique';
import Pagination from '../../../components/admin/modal/Pagination';
import ModalConfirmation from '../../../components/admin/modal/ModalConfirmation';
import Alert from '../../../components/ui/Alert';
import { useGestionPublicites } from '../../../hooks/admin/useGestionPublicites';
import type { Publicite, StatutPublicite, TypePublicite, EmplacementPublicite } from '../../../types/admin';
import { LIBELLE_TYPE, LIBELLE_EMPLACEMENT } from '../../../components/admin/publicites/optionsPublicite';
import ModalCampagne from '../../../components/admin/publicites/ModalCampagne';

/* ── Badges ─────────────────────────────────────────────────────────────── */
const BADGE_STATUT: Record<StatutPublicite, string> = {
  brouillon: 'bg-gray-100   text-gray-600   border border-gray-200',
  active:    'bg-green-100  text-green-800  border border-green-200',
  pausee:    'bg-yellow-100 text-yellow-800 border border-yellow-200',
  expiree:   'bg-red-100    text-red-800    border border-red-200',
};
const LABEL_STATUT: Record<StatutPublicite, string> = {
  brouillon: 'Brouillon', active: 'Active', pausee: 'Pausée', expiree: 'Expirée',
};

function BadgeStatutPub({ statut }: { statut: StatutPublicite }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${BADGE_STATUT[statut]}`}>
      {LABEL_STATUT[statut]}
    </span>
  );
}

/* ── Options de filtre ───────────────────────────────────────────────────── */
const OPTIONS_STATUT: { v: StatutPublicite | ''; l: string }[] = [
  { v: '', l: 'Tous' }, { v: 'brouillon', l: 'Brouillon' },
  { v: 'active', l: 'Active' }, { v: 'pausee', l: 'Pausée' }, { v: 'expiree', l: 'Expirée' },
];
const OPTIONS_TYPE: { v: TypePublicite | ''; l: string }[] = [
  { v: '', l: 'Tous types' }, { v: 'banniere', l: 'Bannière' },
  { v: 'mise_en_avant_produit', l: 'Produit à la une' }, { v: 'mise_en_avant_vendeur', l: 'Boutique à la une' },
];
const OPTIONS_EMP: { v: EmplacementPublicite | ''; l: string }[] = [
  { v: '', l: 'Tous emplacements' },
  { v: 'accueil_haut', l: 'Carrousel principal' },
  { v: 'accueil_milieu', l: 'Bannières partenaires' },
];

/** Visuel diffusé : image de la campagne, sinon celui du produit ou de la boutique */
const visuelCampagne = (pub: Publicite) =>
  pub.imageUrl || pub.produit?.photoCouverture || pub.vendeur?.logo || null;

/** Produit ou boutique ciblé (sous-titre de la campagne) */
const cibleCampagne = (pub: Publicite) =>
  pub.type === 'mise_en_avant_produit' ? pub.produit?.nom ?? 'Produit introuvable'
  : pub.type === 'mise_en_avant_vendeur' ? pub.vendeur?.nomEntreprise ?? 'Boutique introuvable'
  : null;

/** Taux de clic en % (une décimale) */
const tauxClic = (pub: Publicite) =>
  pub.impressions > 0 ? `${((pub.clics / pub.impressions) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %` : '—';

function Vignette({ pub }: { pub: Publicite }) {
  const src = visuelCampagne(pub);
  return (
    <span className="w-16 h-10 shrink-0 rounded-md overflow-hidden bg-gray-100 border border-gray-200 flex items-center justify-center">
      {src ? <img src={src} alt="" className="w-full h-full object-cover" loading="lazy" /> : <ImageOff size={15} className="text-gray-300" />}
    </span>
  );
}

function Periode({ pub }: { pub: Publicite }) {
  const f = (d: string, annee = false) =>
    new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', ...(annee ? { year: 'numeric' } : {}) });
  return <>{f(pub.dateDebut)} → {f(pub.dateFin, true)}</>;
}

const selectCls = "px-3 py-2.5 bg-white border border-[#c4c6cd] rounded-lg text-sm text-primary outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-all";

export default function ListePublicitesAdmin() {
  const {
    publicites, pagination, statistiques, chargement, chargementAction, erreur,
    filtre, setFiltre, modifier, supprimer, recharger,
  } = useGestionPublicites();

  /*
   * Le modal de campagne est piloté par l'URL :
   *   /admin/publicites/nouvelle → création, /admin/publicites/:id → modification.
   * Les liens directs et le bouton « retour » du navigateur fonctionnent donc.
   */
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { id } = useParams<{ id?: string }>();
  const modalOuvert = pathname.endsWith('/nouvelle') || !!id;
  const fermerModal = () => navigate('/admin/publicites');

  /* Confirmation après enregistrement, masquée automatiquement */
  const [succes, setSucces] = useState<string | null>(null);
  useEffect(() => {
    if (!succes) return;
    const minuterie = window.setTimeout(() => setSucces(null), 5000);
    return () => window.clearTimeout(minuterie);
  }, [succes]);

  const [modalSuppr, setModalSuppr] = useState<{ ouvert: boolean; pub: Publicite | null }>({
    ouvert: false, pub: null,
  });

  const handleTogglePause = async (pub: Publicite) => {
    const nvStatut: StatutPublicite = pub.statut === 'active' ? 'pausee' : 'active';
    await modifier(pub._id, { statut: nvStatut });
  };

  /** Pause / activation, modification, suppression */
  const actionsCampagne = (pub: Publicite, grand = false) => {
    const btn = grand ? 'p-2' : 'p-1.5';
    const t = grand ? 17 : 16;
    if (chargementAction) return <Loader2 size={t} className="animate-spin text-accent" />;
    return (
      <div className="flex items-center justify-end gap-0.5 shrink-0">
        {(pub.statut === 'active' || pub.statut === 'pausee') && (
          <button onClick={() => handleTogglePause(pub)} title={pub.statut === 'active' ? 'Mettre en pause' : 'Réactiver'}
            aria-label={pub.statut === 'active' ? `Mettre en pause ${pub.titre}` : `Réactiver ${pub.titre}`}
            className={`${btn} rounded-lg text-yellow-600 hover:bg-yellow-50 transition-colors`}>
            {pub.statut === 'active' ? <PauseCircle size={t} /> : <PlayCircle size={t} />}
          </button>
        )}
        <Link to={`/admin/publicites/${pub._id}`} title="Modifier" aria-label={`Modifier ${pub.titre}`}
          className={`${btn} rounded-lg text-primary hover:bg-primary/10 transition-colors`}>
          <PenLine size={t} />
        </Link>
        <button onClick={() => setModalSuppr({ ouvert: true, pub })} title="Supprimer" aria-label={`Supprimer ${pub.titre}`}
          className={`${btn} rounded-lg text-red-500 hover:bg-red-50 transition-colors`}>
          <Trash2 size={t} />
        </button>
      </div>
    );
  };

  const handleSupprimer = async () => {
    if (modalSuppr.pub) await supprimer(modalSuppr.pub._id);
    setModalSuppr({ ouvert: false, pub: null });
  };

  return (
    <DispositionAdmin>
      <header className="mb-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-primary">Gestion des publicités</h1>
          <p className="text-sm text-[#74777d] mt-1">Créez et gérez vos campagnes publicitaires.</p>
        </div>
        <Link
          to="/admin/publicites/nouvelle"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-white text-sm font-semibold hover:bg-accent/90 transition-colors shrink-0"
        >
          <Plus size={16} /> Nouvelle campagne
        </Link>
      </header>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 mb-6">
        <CarteStatistique titre="Total"       valeur={statistiques?.total      ?? 0} icone={Megaphone}  couleur="primary" />
        <CarteStatistique titre="Actives"     valeur={statistiques?.actives    ?? 0} icone={PlayCircle} couleur="success" />
        <CarteStatistique titre="Impressions" valeur={statistiques?.impressions ?? 0} icone={Eye}        couleur="accent"  />
        <CarteStatistique titre="Clics"       valeur={statistiques?.clics      ?? 0} icone={Megaphone}  couleur="warning" />
      </div>

      {succes && !erreur && <div className="mb-4"><Alert variant="success">{succes}</Alert></div>}
      {erreur && <div className="mb-4"><Alert variant="error">{erreur}</Alert></div>}

      {/* Filtres */}
      <div className="bg-surface border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex flex-wrap gap-3">
          <select value={filtre.statut} onChange={(e) => setFiltre({ statut: e.target.value as StatutPublicite | '' })} className={selectCls}>
            {OPTIONS_STATUT.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
          </select>
          <select value={filtre.type} onChange={(e) => setFiltre({ type: e.target.value as TypePublicite | '' })} className={selectCls}>
            {OPTIONS_TYPE.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
          </select>
          <select value={filtre.emplacement} onChange={(e) => setFiltre({ emplacement: e.target.value as EmplacementPublicite | '' })} className={selectCls}>
            {OPTIONS_EMP.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
          </select>
        </div>

        <div className="p-4">
          {chargement ? (
            <div className="space-y-3">{[...Array(6)].map((_, i) => <div key={i} className="h-14 rounded-lg bg-gray-100 animate-pulse" />)}</div>
          ) : publicites.length === 0 ? (
            <p className="text-center py-16 text-[#74777d] text-sm">Aucune campagne trouvée.</p>
          ) : (
            <>
            {/* Mobile et tablette : cartes */}
            <ul className="lg:hidden grid gap-3 md:grid-cols-2" aria-label="Liste des publicités">
              {publicites.map((pub) => (
                <li key={pub._id} className="rounded-xl border border-gray-200 bg-white p-3.5 flex flex-col">
                  <div className="flex items-start gap-3">
                    <Vignette pub={pub} />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-primary text-sm truncate">{pub.titre}</p>
                      <p className="text-xs text-[#74777d] truncate">
                        {LIBELLE_TYPE[pub.type]}{cibleCampagne(pub) ? ` · ${cibleCampagne(pub)}` : ''}
                      </p>
                    </div>
                    <BadgeStatutPub statut={pub.statut} />
                  </div>
                  <p className="text-xs text-[#74777d] mt-2.5">
                    {LIBELLE_EMPLACEMENT[pub.emplacement]} · <Periode pub={pub} />
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-auto pt-3 border-t border-gray-100">
                    <span className="text-xs text-[#74777d] tabular-nums">
                      {pub.impressions.toLocaleString('fr-FR')} vues · {pub.clics.toLocaleString('fr-FR')} clics · {tauxClic(pub)}
                    </span>
                    {actionsCampagne(pub, true)}
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden lg:block overflow-x-auto rounded-xl border border-gray-200">
              <table className="w-full text-sm" aria-label="Liste des publicités">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    {['Campagne', 'Emplacement', 'Période', 'Statut', 'Performance', ''].map((h) => (
                      <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-[#74777d] uppercase tracking-wider whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {publicites.map((pub) => (
                    <tr key={pub._id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Vignette pub={pub} />
                          <div className="min-w-0">
                            <p className="font-semibold text-primary truncate max-w-[260px]">{pub.titre}</p>
                            <p className="text-xs text-[#74777d] truncate max-w-[260px]">
                              {LIBELLE_TYPE[pub.type]}{cibleCampagne(pub) ? ` · ${cibleCampagne(pub)}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#74777d] whitespace-nowrap">{LIBELLE_EMPLACEMENT[pub.emplacement]}</td>
                      <td className="px-4 py-3 text-xs text-[#74777d] whitespace-nowrap"><Periode pub={pub} /></td>
                      <td className="px-4 py-3"><BadgeStatutPub statut={pub.statut} /></td>
                      <td className="px-4 py-3 text-xs text-[#74777d] whitespace-nowrap tabular-nums">
                        <p>{pub.impressions.toLocaleString('fr-FR')} vues · {pub.clics.toLocaleString('fr-FR')} clics</p>
                        <p className="flex items-center gap-1 mt-0.5 font-semibold text-primary"><MousePointerClick size={12} className="text-accent" /> {tauxClic(pub)}</p>
                      </td>
                      <td className="px-4 py-3">{actionsCampagne(pub)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}

          {pagination && !chargement && (
            <Pagination page={pagination.page} totalPages={pagination.totalPages}
              total={pagination.total} limite={pagination.limite}
              onChangerPage={(p) => setFiltre({ page: p })} />
          )}
        </div>
      </div>

      <ModalConfirmation
        ouvert={modalSuppr.ouvert}
        titre="Supprimer cette campagne ?"
        description={`« ${modalSuppr.pub?.titre} » sera définitivement supprimée.`}
        labelConfirmer="Supprimer" variante="danger"
        chargement={chargementAction}
        onConfirmer={handleSupprimer}
        onAnnuler={() => setModalSuppr({ ouvert: false, pub: null })}
      />

      <AnimatePresence>
        {modalOuvert && (
          <ModalCampagne
            key={id ?? 'nouvelle'}
            publiciteId={id ?? null}
            onFermer={fermerModal}
            onEnregistree={(message) => { setSucces(message); recharger(); fermerModal(); }}
          />
        )}
      </AnimatePresence>
    </DispositionAdmin>
  );
}
