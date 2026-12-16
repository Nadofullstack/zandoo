import { MotionConfig } from 'framer-motion';
import AcheteurLayout from '../../components/acheteur/layout/AcheteurLayout';
import SectionHero from '../../components/acheteur/accueil/SectionHero';
import VitrineSplit from '../../components/acheteur/accueil/VitrineSplit';
import SectionPromotions from '../../components/acheteur/accueil/SectionPromotions';
import SectionProduitsMis from '../../components/acheteur/accueil/SectionProduitsMis';
import SectionBanniereVendeur from '../../components/acheteur/accueil/SectionBanniereVendeur';
import SectionValeursMarque from '../../components/acheteur/accueil/SectionValeursMarque';
import Apparition from '../../components/acheteur/accueil/Apparition';
import { useAccueil } from '../../hooks/acheteur/useAccueil';
import { useSuiviPublicites } from '../../hooks/acheteur/useSuiviPublicites';

/**
 * Page d'accueil acheteur.
 *
 *  1. Vitrine « split » : carrousel défilant + encarts à droite — ou le héro de marque sans campagne
 *  2. Promotions du moment
 *  3. Nouveautés (pleine largeur)
 *  4. Devenir vendeur · Valeurs de la marque
 *
 * Les catégories sont dans l'en-tête : bouton « Menu » (tiroir des rayons)
 * et raccourcis des rayons principaux.
 *
 * <MotionConfig reducedMotion="user"> : les animations de mouvement sont
 * neutralisées si l'utilisateur a activé « réduire les animations ».
 */
export default function AccueilPage() {
  const { nouveautes, bestSellers, publicites, promotions, chargement } = useAccueil();
  const { marquerVue, marquerClic } = useSuiviPublicites();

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

        {/* 3 — Nouveautés (pleine largeur) */}
        <Apparition>
          <SectionProduitsMis
            titre="Nouveautés"
            sousTitre="Arrivages récents"
            produits={nouveautes}
            populaires={bestSellers}
            chargement={chargement}
            lienVoirPlus="/catalogue?tri=recent"
          />
        </Apparition>

        {/* 4 — Devenir vendeur · Valeurs */}
        <Apparition><SectionBanniereVendeur /></Apparition>
        <Apparition><SectionValeursMarque /></Apparition>
      </AcheteurLayout>
    </MotionConfig>
  );
}
