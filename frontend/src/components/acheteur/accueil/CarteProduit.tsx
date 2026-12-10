import { Link, useNavigate } from 'react-router-dom';
import { ShoppingCart, ImageOff, AlertTriangle } from 'lucide-react';
import type { ProduitResume } from '../../../types/acheteur';
import { usePanier } from '../../../context/PanierContext';
import { useFavoris } from '../../../context/FavorisContext';
import BoutonFavori from '../favoris/BoutonFavori';
import BoutonDiscuter from '../../messagerie/BoutonDiscuter';
import EtoilesNote from '../../ui/EtoilesNote';
import { formatMontant as formatPrix } from '../../../utils/montants';

interface Props {
  produit: ProduitResume;
}

export default function CarteProduit({ produit }: Props) {
  const { ajouterAuPanier } = usePanier();
  const navigate = useNavigate();
  const { estFavori } = useFavoris();

  const photo       = produit.photoCouverture ?? produit.variantesPhotos?.[0]?.photos?.[0] ?? '';
  const promoValide = !!produit.prixPromotionnel && produit.prixPromotionnel > 0 && produit.prixPromotionnel < produit.prix;
  /* prixEffectif (catalogue) tient compte des combinaisons : le plus bas réellement payable */
  const prixAffiche = produit.prixEffectif ?? (promoValide ? (produit.prixPromotionnel as number) : produit.prix);
  /* Prix barré seulement si le prix affiché est bien la promo du produit */
  const aPromotion  = promoValide && !produit.prixVariable && prixAffiche === produit.prixPromotionnel;
  const remise      = aPromotion
    ? Math.round(((produit.prix - prixAffiche) / produit.prix) * 100)
    : 0;

  /* Stock faible = disponible mais limité ; en_rupture = indisponible */
  const estFaible    = produit.statut === 'faible';
  const estRupture   = produit.statut === 'en_rupture';
  /* disponible === false : produit ou boutique suspendu (cas des favoris) */
  const estRetire    = produit.disponible === false;
  const indisponible = estRupture || estRetire;

  const handleAjouterAuPanier = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    /* Produit à options (taille, couleur…) : le choix se fait sur la fiche */
    if (produit.aCombinaisons) {
      navigate(`/produit/${produit.slug}`);
      return;
    }
    await ajouterAuPanier(produit._id);
  };

  return (
    <Link 
      to={`/produit/${produit.slug}`}
      className={[
        'group bg-white rounded-2xl overflow-hidden border transition-all duration-300 flex flex-col cursor-pointer',
        indisponible
          ? 'border-gray-200 opacity-60 grayscale'
          : 'border-gray-100 hover:border-transparent hover:shadow-xl hover:shadow-gray-200/80',
      ].join(' ')}
    >
      {/* Image */}
      <div className="relative overflow-hidden bg-gray-50 aspect-square">
        {photo ? (
          <img
            src={photo}
            alt={produit.nom}
            className={[
              'w-full h-full object-cover transition-transform duration-500',
              !indisponible && 'group-hover:scale-105',
            ].join(' ')}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <ImageOff size={40} className="text-gray-300" />
          </div>
        )}

        {/* Badge rupture */}
        {indisponible && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
            <span className="bg-white text-gray-700 text-xs font-bold px-3 py-1 rounded-lg shadow">
              {estRetire ? 'Indisponible' : 'Rupture de stock'}
            </span>
          </div>
        )}

        {/* Badge stock faible */}
        {estFaible && !indisponible && (
          <div className="absolute top-2 left-2 sm:top-3 sm:left-3 bg-orange-500 text-white text-[10px] font-bold px-2 py-1 rounded-lg flex items-center gap-1">
            <AlertTriangle size={10} aria-hidden />
            Stock limité
          </div>
        )}

        {/* Badge promo (ne s'affiche pas si rupture) */}
        {aPromotion && !indisponible && !estFaible && (
          <div className="absolute top-2 left-2 sm:top-3 sm:left-3 bg-red-500 text-white text-[11px] font-bold px-2 py-1 rounded-lg">
            -{remise}%
          </div>
        )}

        {/* Badge promo sur stock faible (en bas pour ne pas chevaucher) */}
        {aPromotion && estFaible && (
          <div className="absolute top-9 left-2 sm:top-10 sm:left-3 bg-red-500 text-white text-[11px] font-bold px-2 py-1 rounded-lg">
            -{remise}%
          </div>
        )}

        {/* Bouton favori — toujours visible s'il est actif, sinon au survol (et sur mobile) */}
        <BoutonFavori
          produitId={produit._id}
          className={`absolute top-2 right-2 sm:top-3 sm:right-3 z-10 ${estFavori(produit._id) ? '' : 'sm:opacity-0 sm:group-hover:opacity-100'}`}
        />
      </div>

      {/* Contenu */}
      <div className="p-3 sm:p-4 flex flex-col flex-1">
        <span className="text-[11px] font-bold text-[#FC7701] uppercase tracking-wide mb-1">
          {produit.categorie?.nom}
        </span>

        <h3 className="font-semibold text-[#011023] text-sm leading-snug mb-3 line-clamp-2 flex-1">
          {produit.nom}
        </h3>

        {!!produit.nombreAvis && (
          <div className="flex items-center gap-1.5 -mt-1.5 mb-2">
            <EtoilesNote note={produit.noteMoyenne ?? 0} taille={12} />
            <span className="text-[11px] text-gray-500">({produit.nombreAvis})</span>
          </div>
        )}

        {produit.vendeur && (
          <p className="text-xs text-gray-400 mb-3 truncate">
            par {produit.vendeur.nomEntreprise}
            {produit.vendeur.adresse?.ville && <> · {produit.vendeur.adresse.ville}</>}
          </p>
        )}

        {/* Prix */}
        <div className="mt-auto pt-3 border-t border-gray-100">
          {produit.prixVariable && <span className="block text-[11px] text-gray-400 leading-none mb-0.5">À partir de</span>}
          <span className="font-black text-sm sm:text-base text-[#011023]">{formatPrix(prixAffiche)}</span>
          {aPromotion && (
            <span className="block sm:inline sm:ml-2 text-xs text-gray-400 line-through">{formatPrix(produit.prix)}</span>
          )}
        </div>

        {/* Actions : discuter avec la boutique + ajouter au panier */}
        <div className="flex items-center gap-1.5 sm:gap-2 mt-3">
          <BoutonDiscuter produitId={produit._id} className="flex-1" />
          <button
            onClick={handleAjouterAuPanier}
            disabled={indisponible}
            className={[
              'cursor-pointer w-9 h-9 shrink-0 text-white rounded-xl flex items-center justify-center transition-all',
              indisponible
                ? 'bg-gray-300 cursor-not-allowed'
                : 'bg-[#011023] group-hover:bg-[#FC7701] group-hover:scale-105',
            ].join(' ')}
            title={indisponible ? 'Produit indisponible' : produit.aCombinaisons ? 'Choisir les options' : estFaible ? 'Ajouter au panier (stock limité)' : 'Ajouter au panier'}
            aria-label={indisponible ? 'Produit indisponible' : produit.aCombinaisons ? 'Choisir les options' : 'Ajouter au panier'}
          >
            <ShoppingCart size={16} />
          </button>
        </div>
      </div>
    </Link>
  );
}
