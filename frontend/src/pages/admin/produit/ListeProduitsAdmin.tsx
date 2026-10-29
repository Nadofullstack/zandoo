import { Package, CheckCircle2, AlertTriangle, XCircle, ShieldAlert } from 'lucide-react';
import DispositionAdmin from '../../../components/admin/layout/DispositionAdmin';
import CarteStatistique from '../../../components/admin/modal/CarteStatistique';
import TableauProduits from '../../../components/admin/produits/TableauProduits';
import FiltresProduits from '../../../components/admin/produits/FiltresProduits';
import Pagination from '../../../components/admin/modal/Pagination';
import Alert from '../../../components/ui/Alert';
import { useGestionProduits } from '../../../hooks/admin/useGestionProduits';
import { useGestionCategories } from '../../../hooks/admin/useGestionCategories';
import { useGestionVendeurs } from '../../../hooks/admin/useGestionVendeurs';
import type { StatutProduit } from '../../../types/admin';

export default function ListeProduitsAdmin() {
  const {
    produits, pagination, statistiques, chargement, chargementAction, erreur,
    filtre, setFiltre, supprimerProduit, modererProduit,
  } = useGestionProduits();

  const { categories } = useGestionCategories();
  const { vendeurs } = useGestionVendeurs();

  return (
    <DispositionAdmin>

      {/* En-tête */}
      <div className="mb-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-primary">Catalogue produits</h1>
        <p className="text-sm text-[#74777d] mt-1">Vue globale — tous les produits de tous les vendeurs.</p>
      </div>

      {/* Statistiques */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4 mb-6">
        <CarteStatistique titre="Total"       valeur={statistiques?.total     ?? 0} icone={Package}        couleur="primary"  />
        <CarteStatistique titre="En stock"    valeur={statistiques?.enStock   ?? 0} icone={CheckCircle2}   couleur="success"  />
        <CarteStatistique titre="Faible"      valeur={statistiques?.faible    ?? 0} icone={AlertTriangle}  couleur="warning"  />
        <CarteStatistique titre="En rupture"  valeur={statistiques?.enRupture ?? 0} icone={XCircle}        couleur="danger"   />
        <CarteStatistique titre="Suspendus"   valeur={statistiques?.suspendus ?? 0} icone={ShieldAlert}    couleur="danger"   />
      </div>

      {erreur && <div className="mb-4"><Alert variant="error">{erreur}</Alert></div>}

      {/* Filtres + tableau */}
      <div className="bg-surface border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100 space-y-3">
          {/* Vue de modération */}
          <div role="tablist" aria-label="Modération" className="inline-flex p-1 rounded-xl bg-gray-100">
            {([['', 'Tous les produits'], ['suspendu', 'Suspendus']] as const).map(([valeur, libelle]) => (
              <button
                key={valeur || 'tous'}
                role="tab"
                aria-selected={filtre.moderation === valeur}
                onClick={() => setFiltre({ moderation: valeur, page: 1 })}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors ${filtre.moderation === valeur ? 'bg-white text-primary shadow-sm' : 'text-[#74777d] hover:text-primary'}`}
              >
                {libelle}{valeur === 'suspendu' && statistiques?.suspendus ? ` (${statistiques.suspendus})` : ''}
              </button>
            ))}
          </div>
          <FiltresProduits
            recherche={filtre.recherche}
            statut={filtre.statut as StatutProduit | ''}
            categorieId={filtre.categorie}
            vendeurId={filtre.vendeur}
            categories={categories}
            vendeurs={vendeurs}
            onRechercheChange={(v) => setFiltre({ recherche: v, page: 1 })}
            onStatutChange={(v)    => setFiltre({ statut: v,    page: 1 })}
            onCategorieChange={(v) => setFiltre({ categorie: v, page: 1 })}
            onVendeurChange={(v)   => setFiltre({ vendeur: v,   page: 1 })}
          />
        </div>

        <div className="p-4">
          {chargement ? (
            <div className="space-y-3">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-14 rounded-lg bg-gray-100 animate-pulse" />
              ))}
            </div>
          ) : (
            <TableauProduits
              produits={produits}
              chargementAction={chargementAction}
              onSupprimer={supprimerProduit}
              onModerer={modererProduit}
            />
          )}

          {pagination && !chargement && (
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              limite={pagination.limite}
              onChangerPage={(p) => setFiltre({ page: p })}
            />
          )}
        </div>
      </div>

    </DispositionAdmin>
  );
}
