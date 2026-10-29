import { useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import AcheteurLayout from '../../components/acheteur/layout/AcheteurLayout';
import FiltresCatalogue from '../../components/acheteur/catalogue/FiltresCatalogue';
import GrilleProduits from '../../components/acheteur/catalogue/GrilleProduits';
import PaginationCatalogue from '../../components/acheteur/catalogue/PaginationCatalogue';
import { useCatalogue } from '../../hooks/acheteur/useCatalogue';
import type { TriCatalogue } from '../../types/acheteur';

export default function CataloguePage() {
  const [searchParams] = useSearchParams();
  /* /catalogue/categorie/:slug — le serveur accepte un slug ou un identifiant */
  const { slug } = useParams<{ slug?: string }>();
  const { produits, pagination, chargement, erreur, filtre, setFiltre } = useCatalogue();

  /* Sync params URL → filtres au montage */
  useEffect(() => {
    const q   = searchParams.get('q') ?? '';
    const cat = slug ?? searchParams.get('categorie') ?? '';
    if (q || cat) setFiltre({ recherche: q, categorie: cat });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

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
              <p className="text-gray-400 mt-1 text-sm flex items-center gap-1.5">
                <SlidersHorizontal size={14} />
                {pagination.total} produit(s) trouvé(s)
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
              onChangeTri={(tri: TriCatalogue) => setFiltre({ tri, page: 1 })}
              onChangePrix={(min, max) => setFiltre({ prixMin: min, prixMax: max, page: 1 })}
              onChangeCategorie={(id) => setFiltre({ categorie: id, page: 1 })}
            />

            <div className="flex-1 min-w-0">
              <GrilleProduits produits={produits} chargement={chargement} erreur={erreur} />
              {pagination && (
                <PaginationCatalogue
                  pagination={pagination}
                  onChangerPage={(page) => setFiltre({ page })}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </AcheteurLayout>
  );
}
