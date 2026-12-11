import { MotionConfig } from 'framer-motion';
import AcheteurLayout from '../../components/acheteur/layout/AcheteurLayout';
import SectionHero from '../../components/acheteur/accueil/SectionHero';
import VitrineSplit from '../../components/acheteur/accueil/VitrineSplit';
import SectionPromotions from '../../components/acheteur/accueil/SectionPromotions';
import MenuCategories from '../../components/acheteur/categories/MenuCategories';
import BandeauCategories from '../../components/acheteur/categories/BandeauCategories';
import SectionProduitsMis from '../../components/acheteur/accueil/SectionProduitsMis';
import SectionBanniereVendeur from '../../components/acheteur/accueil/SectionBanniereVendeur';
import SectionValeursMarque from '../../components/acheteur/accueil/SectionValeursMarque';
import Apparition from '../../components/acheteur/accueil/Apparition';
import { useAccueil } from '../../hooks/acheteur/useAccueil';
import { useSuiviPublicites } from '../../hooks/acheteur/useSuiviPublicites';
import { useCategories } from '../../context/CategoriesContext';

/**
 * Page d'accueil acheteur.
 *
 *  1. Vitrine « split » : carrousel défilant + encarts à droite — ou le héro de marque sans campagne
 *  2. Promotions du moment
 *  3. Catégories (menu + panneau complet) + nouveautés
 *  4. Devenir vendeur · Valeurs de la marque
 *
 * <MotionConfig reducedMotion="user"> : les animations de mouvement sont
 * neutralisées si l'utilisateur a activé « réduire les animations ».
 */
export default function AccueilPage() {
  const { nouveautes, bestSellers, publicites, promotions, chargement } = useAccueil();
  const { marquerVue, marquerClic } = useSuiviPublicites();
  /* Catégories + panneau « Toutes les catégories » (partagé avec la barre de navigation) */
  const vitrine = useCategories(true);
  const { ouvrirPanneau } = vitrine;

  return (
    <MotionConfig reducedMotion="user">
      <AcheteurLayout>
        {/* 1 — À la une */}
        {chargement ? (
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-4 sm:pt-6" aria-busy="true" aria-label="Chargement des offres">
            <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px] lg:h-[380px] xl:h-[420px]">
              <div className="h-[200px] min-[420px]:h-[230px] sm:h-[300px] lg:h-full rounded-2xl sm:rounded-3xl bg-[#011023] relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent animate-pulse" />
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-1 lg:grid-rows-2 gap-3 sm:gap-4 h-[150px] min-[420px]:h-[170px] sm:h-[200px] lg:h-full">
                <div className="rounded-2xl sm:rounded-3xl bg-gray-100 animate-pulse" />
                <div className="rounded-2xl sm:rounded-3xl bg-gray-100 animate-pulse" />
              </div>
            </div>
          </div>
        ) : publicites.haut.length + publicites.milieu.length > 0 ? (
          <VitrineSplit
            carrousel={publicites.haut}
            encarts={publicites.milieu}
            promotion={promotions[0]}
            onVue={marquerVue}
            onClic={marquerClic}
          />
        ) : (
          <SectionHero />
        )}

        {/* 2 — Promotions */}
        {promotions.length > 0 && <SectionPromotions promotions={promotions} />}

        {/* 3 — Catégories (barre latérale) + nouveautés */}
        <div className="bg-[#F8F9FF]">
          <div className="mx-auto px-4 sm:px-6 lg:px-10">
            {/* Catégories sur mobile et tablette : bandeau défilant au-dessus des produits */}
            <div className="lg:hidden pt-6 sm:pt-8">
              <BandeauCategories
                categories={vitrine.categories}
                pourVous={vitrine.pourVous}
                chargement={vitrine.chargement}
                onOuvrir={() => ouvrirPanneau()}
              />
            </div>

            <div className="flex gap-8 items-start py-8 sm:py-10 lg:py-14">
              <Apparition className="hidden lg:block w-64 xl:w-72 shrink-0 sticky top-24">
                <MenuCategories
                  categories={vitrine.categories}
                  chargement={vitrine.chargement}
                  onOuvrir={ouvrirPanneau}
                />
              </Apparition>

              <Apparition className="flex-1 min-w-0" delai={0.1}>
                <SectionProduitsMis
                  titre="Nouveautés"
                  sousTitre="Arrivages récents"
                  produits={nouveautes}
                  populaires={bestSellers}
                  chargement={chargement}
                  lienVoirPlus="/catalogue?tri=recent"
                  mode="inline"
                />
              </Apparition>
            </div>
          </div>
        </div>

        {/* 4 — Devenir vendeur · Valeurs */}
        <Apparition><SectionBanniereVendeur /></Apparition>
        <Apparition><SectionValeursMarque /></Apparition>
      </AcheteurLayout>
    </MotionConfig>
  );
}
