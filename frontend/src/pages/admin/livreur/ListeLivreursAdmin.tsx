import { Truck, Clock, CheckCircle2, Ban, CheckSquare } from 'lucide-react';
import DispositionAdmin from '../../../components/admin/layout/DispositionAdmin';
import CarteStatistique from '../../../components/admin/modal/CarteStatistique';
import TableauLivreurs from '../../../components/admin/livreurs/TableauLivreurs';
import FiltresLivreurs from '../../../components/admin/livreurs/FiltresLivreurs';
import Pagination from '../../../components/admin/modal/Pagination';
import Alert from '../../../components/ui/Alert';
import { useGestionLivreurs } from '../../../hooks/admin/useGestionLivreurs';
import type { StatutLivreur } from '../../../types/admin';

export default function ListeLivreursAdmin() {
  const {
    livreurs,
    pagination,
    statistiques,
    boutiques,
    chargement,
    chargementAction,
    erreur,
    filtre,
    setFiltre,
    supprimerLivreur,
  } = useGestionLivreurs();

  return (
    <DispositionAdmin>

      {/* En-tête */}
      <header className="mb-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-primary">Livreurs des vendeurs</h1>
        <p className="text-sm text-[#74777d] mt-1">
          Consultez et supprimez les livreurs créés par les vendeurs de la plateforme.
        </p>
      </header>

      {/* Statistiques */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4 mb-6">
        <CarteStatistique titre="Total"            valeur={statistiques?.total           ?? 0} icone={Truck}        couleur="primary" />
        <CarteStatistique titre="En attente"       valeur={statistiques?.enAttente       ?? 0} icone={Clock}        couleur="warning" />
        <CarteStatistique titre="Actifs"           valeur={statistiques?.actifs          ?? 0} icone={CheckCircle2} couleur="success" />
        <CarteStatistique titre="Suspendus"        valeur={statistiques?.suspendus       ?? 0} icone={Ban}          couleur="danger"  />
        <CarteStatistique titre="Profils complets" valeur={statistiques?.profilsComplets ?? 0} icone={CheckSquare}  couleur="accent"  />
      </div>

      {erreur && <div className="mb-4"><Alert variant="error">{erreur}</Alert></div>}

      {/* Filtres + tableau */}
      <div className="bg-surface border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <FiltresLivreurs
            recherche={filtre.recherche}
            statut={filtre.statut as StatutLivreur | ''}
            vendeurId={filtre.vendeurId}
            boutiques={boutiques}
            onRechercheChange={(v) => setFiltre({ recherche: v, page: 1 })}
            onStatutChange={(v)    => setFiltre({ statut: v,   page: 1 })}
            onVendeurChange={(v)   => setFiltre({ vendeurId: v, page: 1 })}
          />
        </div>

        <div className="p-4">
          {chargement ? (
            <div className="space-y-3">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="h-14 rounded-lg bg-gray-100 animate-pulse" />
              ))}
            </div>
          ) : (
            <TableauLivreurs
              livreurs={livreurs}
              chargementAction={chargementAction}
              onSupprimer={supprimerLivreur}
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
