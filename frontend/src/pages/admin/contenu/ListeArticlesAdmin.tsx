import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, Eye, FileText, ImageOff, PenLine, Plus, Trash2 } from 'lucide-react';
import DispositionAdmin from '../../../components/admin/layout/DispositionAdmin';
import CarteStatistique from '../../../components/admin/modal/CarteStatistique';
import Pagination from '../../../components/admin/modal/Pagination';
import ModalConfirmation from '../../../components/admin/modal/ModalConfirmation';
import ChampRecherche from '../../../components/admin/modal/ChampRecherche';
import Alert from '../../../components/ui/Alert';
import ModalArticle, { LIBELLES_CATEGORIE, LIBELLES_STATUT } from '../../../components/admin/articles/ModalArticle';
import { useGestionArticles } from '../../../hooks/admin/useGestionArticles';
import type { Article, CategorieEditoriale, StatutArticle } from '../../../types/admin';

const BADGE_STATUT: Record<StatutArticle, string> = {
  brouillon: 'bg-gray-100 text-gray-600',
  publie:    'bg-green-100 text-green-700',
  archive:   'bg-orange-100 text-orange-700',
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });

/**
 * Blog & actualités — liste des articles.
 * La rédaction se fait dans une fenêtre (ModalArticle). Son ouverture est reflétée
 * dans l'adresse (?article=nouveau ou ?article=<id>) : le bouton Retour du
 * navigateur la ferme, et un lien direct vers un article l'ouvre.
 */
export default function ListeArticlesAdmin() {
  const { articles, pagination, statistiques, chargement, chargementAction, erreur, filtre, setFiltre, supprimer, recharger } = useGestionArticles();
  const [params, setParams] = useSearchParams();
  const [aSupprimer, setASupprimer] = useState<Article | null>(null);
  const [succes, setSucces] = useState<string | null>(null);

  const cible = params.get('article');
  const ouvrir = (id: string | null) => setParams((p) => { const s = new URLSearchParams(p); s.set('article', id ?? 'nouveau'); return s; });
  const fermer = () => setParams((p) => { const s = new URLSearchParams(p); s.delete('article'); return s; }, { replace: true });

  const annoncer = (message: string) => {
    setSucces(message);
    setTimeout(() => setSucces(null), 3500);
  };

  const confirmerSuppression = async () => {
    if (!aSupprimer) return;
    await supprimer(aSupprimer._id);
    setASupprimer(null);
    annoncer('Article supprimé.');
  };

  const onglets: { valeur: StatutArticle | ''; libelle: string; total?: number }[] = [
    { valeur: '', libelle: 'Tous', total: statistiques?.total },
    { valeur: 'publie', libelle: 'Publiés', total: statistiques?.publies },
    { valeur: 'brouillon', libelle: 'Brouillons', total: statistiques?.brouillons },
    { valeur: 'archive', libelle: 'Archivés', total: statistiques?.archives },
  ];

  return (
    <DispositionAdmin>
      <header className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-primary">Blog & actualités</h1>
          <p className="text-sm text-[#74777d] mt-1">Rédigez des articles pour informer et conseiller acheteurs et vendeurs.</p>
        </div>
        <button type="button" onClick={() => ouvrir(null)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-white text-sm font-bold hover:bg-accent/90 shadow-sm shadow-accent/20 transition-colors cursor-pointer shrink-0">
          <Plus size={17} /> Nouvel article
        </button>
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <CarteStatistique titre="Articles"   valeur={statistiques?.total ?? 0}      icone={BookOpen} couleur="primary" />
        <CarteStatistique titre="Publiés"    valeur={statistiques?.publies ?? 0}    icone={FileText} couleur="success" />
        <CarteStatistique titre="Brouillons" valeur={statistiques?.brouillons ?? 0} icone={PenLine}  couleur="warning" />
        <CarteStatistique titre="Lectures"   valeur={statistiques?.vues ?? 0}       icone={Eye}      couleur="accent" />
      </div>

      {erreur && <div className="mb-4"><Alert variant="error">{erreur}</Alert></div>}
      {succes && <div className="mb-4"><Alert variant="success">{succes}</Alert></div>}

      <div className="bg-surface border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Filtres */}
        <div className="p-4 border-b border-gray-100 space-y-3">
          <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Statut">
            {onglets.map((o) => {
              const actif = filtre.statut === o.valeur;
              return (
                <button key={o.libelle} type="button" role="tab" aria-selected={actif} onClick={() => setFiltre({ statut: o.valeur, page: 1 })}
                  className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold cursor-pointer transition-colors ${
                    actif ? 'bg-primary text-white' : 'text-[#74777d] hover:bg-gray-100'
                  }`}>
                  {o.libelle}
                  {o.total !== undefined && (
                    <span className={`text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${actif ? 'bg-white/20' : 'bg-gray-100'}`}>{o.total}</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <ChampRecherche valeur={filtre.recherche} onChange={(v) => setFiltre({ recherche: v, page: 1 })} placeholder="Rechercher par titre ou tag…" />
            <select
              value={filtre.categorieEditoriale}
              onChange={(e) => setFiltre({ categorieEditoriale: e.target.value as CategorieEditoriale | '', page: 1 })}
              aria-label="Catégorie"
              className="px-3 py-2.5 bg-white border border-[#c4c6cd] rounded-lg text-sm text-primary outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            >
              <option value="">Toutes les catégories</option>
              {(Object.keys(LIBELLES_CATEGORIE) as CategorieEditoriale[]).map((c) => <option key={c} value={c}>{LIBELLES_CATEGORIE[c]}</option>)}
            </select>
          </div>
        </div>

        {/* Liste */}
        <div className="p-3 sm:p-4">
          {chargement ? (
            <div className="space-y-3">{[...Array(5)].map((_, i) => <div key={i} className="h-24 rounded-xl bg-gray-100 animate-pulse" />)}</div>
          ) : articles.length === 0 ? (
            <div className="flex flex-col items-center text-center py-16">
              <div className="w-16 h-16 rounded-2xl bg-orange-50 flex items-center justify-center mb-4"><BookOpen size={28} className="text-accent" /></div>
              <p className="font-bold text-primary">{filtre.recherche || filtre.statut || filtre.categorieEditoriale ? 'Aucun article ne correspond' : 'Aucun article pour le moment'}</p>
              <p className="text-sm text-[#74777d] mt-1 max-w-xs">Partagez une actualité, un conseil de vente ou une nouveauté de la plateforme.</p>
              <button type="button" onClick={() => ouvrir(null)} className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-accent hover:underline cursor-pointer">
                <Plus size={16} /> Écrire un article
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-gray-100" aria-label="Articles">
              {articles.map((a) => (
                <li key={a._id} className="group flex items-center gap-3 sm:gap-4 py-3 px-1 sm:px-2 rounded-xl hover:bg-gray-50/80 transition-colors">
                  <button type="button" onClick={() => ouvrir(a._id)} className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0 text-left cursor-pointer">
                    <span className="w-20 h-14 sm:w-28 sm:h-[72px] rounded-lg overflow-hidden bg-gray-100 shrink-0 flex items-center justify-center">
                      {a.imageCouverture
                        ? <img src={a.imageCouverture} alt="" loading="lazy" className="w-full h-full object-cover" />
                        : <ImageOff size={20} className="text-gray-300" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 mb-0.5">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${BADGE_STATUT[a.statut]}`}>{LIBELLES_STATUT[a.statut]}</span>
                        <span className="text-[11px] font-semibold text-accent">{LIBELLES_CATEGORIE[a.categorieEditoriale]}</span>
                      </span>
                      <span className="block font-bold text-primary text-sm sm:text-base truncate group-hover:text-accent transition-colors">{a.titre}</span>
                      {a.resume && <span className="hidden sm:block text-xs text-[#74777d] truncate mt-0.5">{a.resume}</span>}
                      <span className="block text-[11px] text-[#74777d] mt-1">
                        {a.auteur?.fullName ?? '—'} · {formatDate(a.publieAt ?? a.createdAt)} · {a.vues.toLocaleString('fr-FR')} lecture{a.vues > 1 ? 's' : ''}
                      </span>
                    </span>
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button type="button" onClick={() => ouvrir(a._id)} aria-label={`Modifier ${a.titre}`} title="Modifier"
                      className="p-2 rounded-lg text-primary hover:bg-primary/10 cursor-pointer"><PenLine size={17} /></button>
                    <button type="button" onClick={() => setASupprimer(a)} aria-label={`Supprimer ${a.titre}`} title="Supprimer"
                      disabled={chargementAction}
                      className="p-2 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer disabled:opacity-40"><Trash2 size={17} /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {pagination && !chargement && pagination.totalPages > 1 && (
            <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} limite={pagination.limite}
              onChangerPage={(p) => setFiltre({ page: p })} />
          )}
        </div>
      </div>

      <ModalArticle
        ouvert={cible !== null}
        articleId={cible && cible !== 'nouveau' ? cible : null}
        onFermer={fermer}
        onEnregistre={(message) => { fermer(); recharger(); annoncer(message); }}
      />

      <ModalConfirmation
        ouvert={aSupprimer !== null}
        titre="Supprimer cet article ?"
        description={`« ${aSupprimer?.titre ?? ''} » sera définitivement supprimé. Pour le retirer sans le perdre, passez-le plutôt en « Archivé ».`}
        labelConfirmer="Supprimer" variante="danger" chargement={chargementAction}
        onConfirmer={confirmerSuppression}
        onAnnuler={() => setASupprimer(null)}
      />
    </DispositionAdmin>
  );
}
