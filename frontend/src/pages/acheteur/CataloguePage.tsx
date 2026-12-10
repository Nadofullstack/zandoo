import { useParams } from 'react-router-dom';
import { SlidersHorizontal, Loader2 } from 'lucide-react';
import AcheteurLayout from '../../components/acheteur/layout/AcheteurLayout';
import FiltresCatalogue from '../../components/acheteur/catalogue/FiltresCatalogue';
import GrilleProduits from '../../components/acheteur/catalogue/GrilleProduits';
import PaginationCatalogue from '../../components/acheteur/catalogue/PaginationCatalogue';
import { useCatalogue } from '../../hooks/acheteur/useCatalogue';

export default function CataloguePage() {
  /* /catalogue/categorie/:slug — le serveur accepte un slug ou un identifiant */
  const { slug } = useParams<{ slug?: string }>();
  /* Les filtres vivent dans l'URL : la barre de recherche du haut, les liens
     partagés et le bouton « précédent » mettent tous la page à jour. */
  const {
    produits, pagination, chargement, actualisation, erreur, filtre, setFiltre, reinitialiser,
  } = useCatalogue(slug);

  const changerPage = (page: number) => {
    setFiltre({ page });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AcheteurLayout>
      <div className="bg-[#F8F9FF] min-h-dvh">
        <div className="mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-10">

          {/* En-tête */}
          <div className="mb-5 sm:mb-8">
            <p className="text-[#FC7701] text-xs font-bold uppercase tracking-widest mb-1">
              {filtre.recherche ? 'Résultats de recherche' : 'Catalogue'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-[#011023] break-words">
              {filtre.recherche
                ? `"${filtre.recherche}"`
                : 'Tous les produits'}
            </h1>
            {pagination && (
              <p className="text-gray-400 mt-1 text-sm flex items-center gap-1.5" aria-live="polite">
                {actualisation ? <Loader2 size={14} className="animate-spin" /> : <SlidersHorizontal size={14} />}
                {pagination.total} produit(s) trouvé(s)
                {filtre.ville && <> à {filtre.ville}</>}
              </p>
            )}
          </div>

          {/* Contenu : filtres + grille */}
          <div className="flex flex-col lg:flex-row gap-4 lg:gap-8 lg:items-start">
            <FiltresCatalogue
              tri={filtre.tri}
              prixMin={filtre.prixMin}
              prixMax={filtre.prixMax}
              categorieActive={filtre.categorie}
              vendeur={filtre.vendeur}
              ville={filtre.ville}
              rechercheActive={!!filtre.recherche}
              onChangeTri={(tri) => setFiltre({ tri })}
              onChangePrix={(min, max) => setFiltre({ prixMin: min, prixMax: max }, { remplacer: true })}
              onChangeCategorie={(id) => setFiltre({ categorie: id })}
              onChangeVendeur={(vendeur) => setFiltre({ vendeur })}
              onChangeVille={(ville) => setFiltre({ ville })}
              onReinitialiser={reinitialiser}
            />

            {/* Pendant une mise à jour, les résultats précédents restent visibles (pas de flash) */}
            <div
              className={`flex-1 min-w-0 transition-opacity duration-200 ${actualisation ? 'opacity-60' : ''}`}
              aria-busy={chargement || actualisation}
            >
              <GrilleProduits produits={produits} chargement={chargement} erreur={erreur} />
              {pagination && (
                <PaginationCatalogue
                  pagination={pagination}
                  onChangerPage={changerPage}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </AcheteurLayout>
  );
}
