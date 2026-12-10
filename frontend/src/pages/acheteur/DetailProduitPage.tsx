import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ChevronRight, ShoppingCart, ImageOff,
  SearchX, Store, ArrowLeft, Minus, Plus, Loader2,
} from 'lucide-react';
import AcheteurLayout from '../../components/acheteur/layout/AcheteurLayout';
import CarteProduit from '../../components/acheteur/accueil/CarteProduit';
import { useDetailProduit } from '../../hooks/acheteur/useDetailProduit';
import { usePanier } from '../../context/PanierContext';
import BoutonFavori from '../../components/acheteur/favoris/BoutonFavori';
import BoutonDiscuter from '../../components/messagerie/BoutonDiscuter';
import EtoilesNote from '../../components/ui/EtoilesNote';
import SectionAvisProduit from '../../components/acheteur/avis/SectionAvisProduit';
import { lienBoutique } from '../../services/acheteur/acheteurBoutiqueService';
import SelecteurCombinaison from '../../components/acheteur/produit/SelecteurCombinaison';
import { correspond, prixPaye } from '../../utils/combinaisons';
import { formatMontant as formatPrix } from '../../utils/montants';

export default function DetailProduitPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const { produit, similaires, chargement, erreur } = useDetailProduit(slug);
  const { ajouterAuPanier } = usePanier();

  const [quantite, setQuantite] = useState(1);
  const [variantesSelectionnees, setVariantesSelectionnees] = useState<Record<string, string>>({});
  const [ajoutEnCours, setAjoutEnCours] = useState(false);

  /* ── Squelette ──────────────────────────────────── */
  if (chargement) {
    return (
      <AcheteurLayout>
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-12">
          <div className="grid lg:grid-cols-2 gap-12">
            <div className="aspect-square bg-gray-100 animate-pulse rounded-2xl" />
            <div className="space-y-4 pt-4">
              <div className="h-4 bg-gray-100 animate-pulse rounded w-1/4" />
              <div className="h-8 bg-gray-100 animate-pulse rounded w-3/4" />
              <div className="h-6 bg-gray-100 animate-pulse rounded w-1/3" />
              <div className="h-24 bg-gray-100 animate-pulse rounded" />
            </div>
          </div>
        </div>
      </AcheteurLayout>
    );
  }

  /* ── Erreur / introuvable ───────────────────────── */
  if (erreur || !produit) {
    return (
      <AcheteurLayout>
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-20 text-center">
          <SearchX size={64} className="text-gray-300 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-[#011023] mb-2">Produit introuvable</h2>
          <p className="text-gray-500 mb-6">{erreur ?? "Ce produit n'existe pas ou a été retiré."}</p>
          <Link
            to="/catalogue"
            className="inline-flex items-center gap-2 text-[#FC7701] font-semibold hover:underline"
          >
            <ArrowLeft size={16} /> Retour au catalogue
          </Link>
        </div>
      </AcheteurLayout>
    );
  }

  /* ── Options & combinaisons ─────────────────────── */
  const options          = (produit.variantes ?? []).filter((v) => v.valeurs.length > 0);
  const combinaisons     = produit.combinaisons ?? [];
  const avecCombinaisons = combinaisons.length > 0;
  const optionsManquantes = options.filter((o) => !variantesSelectionnees[o.nom]).map((o) => o.nom);
  const combinaisonChoisie = avecCombinaisons && optionsManquantes.length === 0
    ? combinaisons.find((c) => correspond(c, variantesSelectionnees)) ?? null
    : null;

  /* Choix d'une valeur : si elle n'existe pas avec les autres choix, on repart de celle-ci */
  const choisirValeur = (nomOption: string, valeur: string | null) => {
    setQuantite(1);
    setVariantesSelectionnees((prev) => {
      const suivant = { ...prev };
      if (valeur === null) { delete suivant[nomOption]; return suivant; }
      suivant[nomOption] = valeur;
      if (avecCombinaisons && !combinaisons.some((c) => correspond(c, suivant))) return { [nomOption]: valeur };
      return suivant;
    });
  };

  /* ── Prix : celui de la combinaison choisie, sinon fourchette « à partir de » ── */
  const prixCombinaisons = combinaisons.map((c) => prixPaye(produit, c).prix);
  const prixMin = prixCombinaisons.length ? Math.min(...prixCombinaisons) : null;
  const prixVariables = prixCombinaisons.length > 0 && Math.max(...prixCombinaisons) !== prixMin;
  const { prix: prixAffiche, prixBarre } = combinaisonChoisie
    ? prixPaye(produit, combinaisonChoisie)
    : prixVariables
      ? { prix: prixMin as number, prixBarre: null }
      : prixPaye(produit, combinaisons[0] ?? null);
  const aPromotion = prixBarre !== null;
  const remise     = prixBarre !== null ? Math.round(((prixBarre - prixAffiche) / prixBarre) * 100) : 0;

  /* ── Stock disponible pour le choix courant (plafonné à 99 par ajout) ── */
  const stockCourant = combinaisonChoisie
    ? combinaisonChoisie.stock
    : avecCombinaisons ? null : (produit.quantiteDisponible ?? 99);
  const quantiteMax = Math.max(1, Math.min(99, stockCourant ?? 1));
  const choixEpuise = combinaisonChoisie !== null && combinaisonChoisie.stock <= 0;
  const photoAffichee = combinaisonChoisie?.photo || produit.photoCouverture;

  /* Anciens produits (options sans combinaisons) : libellé "Taille: M, Couleur: Rouge" */
  const varianteChaine = Object.entries(variantesSelectionnees)
    .map(([nom, valeur]) => `${nom}: ${valeur}`)
    .join(', ');

  const peutAjouter = produit.enStock && !choixEpuise && (!avecCombinaisons || !!combinaisonChoisie);

  const handleAjouter = async () => {
    if (!peutAjouter) return;
    setAjoutEnCours(true);
    await ajouterAuPanier(
      produit._id,
      Math.min(quantite, quantiteMax),
      combinaisonChoisie ? { combinaisonId: combinaisonChoisie._id } : { variante: varianteChaine },
    );
    setAjoutEnCours(false);
  };

  return (
    <AcheteurLayout>
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-10">

        {/* Fil d'Ariane */}
        <nav className="flex items-center gap-1.5 text-xs sm:text-sm text-gray-400 mb-5 sm:mb-8 flex-wrap">
          <Link to="/" className="hover:text-[#FC7701] transition-colors">Accueil</Link>
          <ChevronRight size={14} />
          <Link to="/catalogue" className="hover:text-[#FC7701] transition-colors">Catalogue</Link>
          <ChevronRight size={14} />
          <Link
            to={`/catalogue/categorie/${produit.categorie.slug}`}
            className="hover:text-[#FC7701] transition-colors"
          >
            {produit.categorie.nom}
          </Link>
          <ChevronRight size={14} />
          <span className="text-[#011023] font-medium truncate max-w-[200px]">{produit.nom}</span>
        </nav>

        {/* Détail principal */}
        <div className="grid lg:grid-cols-2 gap-6 lg:gap-10 mb-10 sm:mb-16">

          {/* Galerie */}
          <div className="w-full max-w-xl mx-auto lg:max-w-none">
            <div className="aspect-square rounded-2xl overflow-hidden bg-gray-50 border border-gray-100">
              {photoAffichee ? (
                <img
                  src={photoAffichee}
                  alt={combinaisonChoisie ? `${produit.nom} — ${combinaisonChoisie.valeurs.map((v) => v.valeur).join(' / ')}` : produit.nom}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <ImageOff size={64} className="text-gray-300" />
                </div>
              )}
            </div>
            {/* Miniatures des variantes photos */}
            {produit.variantesPhotos && produit.variantesPhotos.length > 0 && (
              <div className="flex gap-3 mt-4 flex-wrap">
                {produit.variantesPhotos.flatMap((v) => v.photos).slice(0, 4).map((photo, i) => (
                  <div
                    key={i}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-gray-200 cursor-pointer hover:border-[#FC7701] transition-colors"
                  >
                    <img src={photo} alt={`${produit.nom} ${i + 1}`} className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Infos */}
          <div className="flex flex-col">
            <span className="text-xs font-bold text-[#FC7701] uppercase tracking-wide mb-2">
              {produit.categorie.nom}
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-[#011023] leading-tight mb-3 break-words">{produit.nom}</h1>
            <a href="#avis" className="inline-flex items-center gap-2 mb-5 text-sm text-gray-500 hover:text-[#FC7701]">
              <EtoilesNote note={produit.noteMoyenne ?? 0} taille={16} />
              {produit.nombreAvis ? (
                <span><span className="font-semibold text-[#011023]">{(produit.noteMoyenne ?? 0).toLocaleString('fr-FR', { minimumFractionDigits: 1 })}</span> · {produit.nombreAvis} avis</span>
              ) : (
                <span>Aucun avis</span>
              )}
            </a>

            {/* Prix */}
            <div className="flex flex-wrap items-end gap-x-3 gap-y-1 mb-2" aria-live="polite">
              {prixVariables && !combinaisonChoisie && (
                <span className="text-sm text-gray-500 mb-1.5">À partir de</span>
              )}
              <span className="text-3xl sm:text-4xl font-extrabold text-[#011023]">{formatPrix(prixAffiche)}</span>
              {aPromotion && prixBarre !== null && (
                <span className="text-lg text-gray-400 line-through mb-1">{formatPrix(prixBarre)}</span>
              )}
            </div>
            {aPromotion && (
              <span className="inline-block bg-red-100 text-red-600 text-xs font-bold px-2 py-1 rounded-lg mb-5 w-fit">
                Économisez {remise}%
              </span>
            )}

            <p className="text-gray-500 leading-relaxed mb-6 sm:mb-8 break-words whitespace-pre-line">{produit.description}</p>

            {/* Options avec combinaisons (stock / prix par combinaison) */}
            {avecCombinaisons && (
              <>
                <SelecteurCombinaison
                  options={options}
                  combinaisons={combinaisons}
                  selection={variantesSelectionnees}
                  onChange={choisirValeur}
                />
                {combinaisonChoisie && (
                  <p className={`-mt-3 mb-6 text-sm font-medium ${choixEpuise ? 'text-red-500' : combinaisonChoisie.stock <= 5 ? 'text-orange-500' : 'text-green-600'}`}>
                    {choixEpuise
                      ? 'Cette option est épuisée.'
                      : combinaisonChoisie.stock <= 5
                        ? `Plus que ${combinaisonChoisie.stock} en stock`
                        : 'En stock'}
                  </p>
                )}
              </>
            )}

            {/* Options sans combinaisons (anciens produits) */}
            {!avecCombinaisons && produit.variantes && produit.variantes.length > 0 && (
              <div className="mb-6 space-y-4">
                {produit.variantes.map((v, i) => (
                  <div key={i}>
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">{v.nom}</p>
                    <div className="flex flex-wrap gap-2">
                      {v.valeurs.map((val, j) => (
                        <button
                          key={j}
                          onClick={() =>
                            setVariantesSelectionnees((prev) => ({ ...prev, [v.nom]: val }))
                          }
                          className={`px-3.5 py-2 sm:px-3 sm:py-1.5 border rounded-lg text-sm font-medium transition-colors ${
                            variantesSelectionnees[v.nom] === val
                              ? 'border-[#FC7701] bg-[#FC7701]/10 text-[#FC7701]'
                              : 'border-gray-200 text-[#011023] hover:border-[#FC7701]'
                          }`}
                        >
                          {val}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Attributs techniques */}
            {produit.attributs && produit.attributs.length > 0 && (
              <div className="mb-8 bg-gray-50 rounded-xl p-4">
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Caractéristiques</p>
                <div className="space-y-2">
                  {produit.attributs.map((attr, i) => (
                    <div key={i} className="flex justify-between gap-4 text-sm">
                      <span className="text-gray-500">{attr.nom}</span>
                      <span className="font-semibold text-[#011023] text-right break-words min-w-0">{attr.valeur}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Sélecteur de quantité */}
            <div className="flex items-center gap-3 mb-5">
              <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">Quantité</span>
              <div className="flex items-center gap-1 bg-gray-50 rounded-xl p-1 border border-gray-200">
                <button
                  onClick={() => setQuantite((q) => Math.max(1, q - 1))}
                  disabled={quantite <= 1}
                  className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg text-gray-600 hover:bg-white hover:shadow-sm transition-all disabled:opacity-30"
                  aria-label="Diminuer la quantité"
                >
                  <Minus size={16} />
                </button>
                <span className="w-10 text-center font-bold text-[#011023]">{quantite}</span>
                <button
                  onClick={() => setQuantite((q) => Math.min(quantiteMax, q + 1))}
                  disabled={quantite >= quantiteMax}
                  className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg text-gray-600 hover:bg-white hover:shadow-sm transition-all disabled:opacity-30"
                  aria-label="Augmenter la quantité"
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <button
                onClick={handleAjouter}
                disabled={ajoutEnCours || !peutAjouter}
                className="flex-1 cursor-pointer flex items-center justify-center gap-2 py-4 rounded-xl text-white font-bold transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[#FC7701]/30 text-sm disabled:opacity-60 disabled:cursor-not-allowed disabled:transform-none"
                style={{ background: 'linear-gradient(to right, #FC8900, #FC7700)' }}
              >
                {ajoutEnCours ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Ajout en cours…
                  </>
                ) : !produit.enStock ? (
                  <>
                    <ShoppingCart size={18} />
                    Indisponible
                  </>
                ) : avecCombinaisons && optionsManquantes.length > 0 ? (
                  <>
                    <ShoppingCart size={18} />
                    Choisissez : {optionsManquantes.join(', ')}
                  </>
                ) : choixEpuise ? (
                  <>
                    <ShoppingCart size={18} />
                    Option épuisée
                  </>
                ) : (
                  <>
                    <ShoppingCart size={18} />
                    Ajouter au panier
                  </>
                )}
              </button>
              <BoutonFavori produitId={produit._id} variante="fiche" />
            </div>
            <div className="mt-3">
              <BoutonDiscuter produitId={produit._id} variante="fiche" className="w-full" />
            </div>

            {/* Vendeur */}
            {produit.vendeur && (
              <div className="mt-8 pt-6 border-t border-gray-100">
                <p className="text-xs text-gray-400 mb-2 uppercase font-semibold tracking-wide">Vendu par</p>
                <Link to={lienBoutique(produit.vendeur)} className="group flex items-center gap-3 p-3 -mx-3 rounded-xl hover:bg-gray-50 transition-colors">
                  <div className="w-10 h-10 rounded-full bg-[#FC7701]/10 overflow-hidden flex items-center justify-center shrink-0">
                    {produit.vendeur.logo
                      ? <img src={produit.vendeur.logo} alt="" className="w-full h-full object-cover" />
                      : <Store size={18} className="text-[#FC7701]" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="block font-bold text-[#011023] group-hover:text-[#FC7701] transition-colors truncate">{produit.vendeur.nomEntreprise}</span>
                    <span className="text-xs text-gray-500">Voir la boutique</span>
                  </div>
                  <ChevronRight size={16} className="text-gray-300 group-hover:text-[#FC7701] group-hover:translate-x-0.5 transition-all" />
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Avis clients */}
        <SectionAvisProduit
          produitId={produit._id}
          nomProduit={produit.nom}
          photo={produit.photoCouverture}
          nomBoutique={produit.vendeur?.nomEntreprise}
        />

        {/* Produits similaires */}
        {similaires.length > 0 && (
          <div>
            <div className="mb-8">
              <p className="text-[#FC7701] text-xs font-bold uppercase tracking-widest mb-2">Vous aimerez aussi</p>
              <h2 className="text-xl sm:text-2xl font-black text-[#011023]">Produits similaires</h2>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
              {similaires.map((p) => (
                <CarteProduit key={p._id} produit={p} />
              ))}
            </div>
          </div>
        )}
      </div>
    </AcheteurLayout>
  );
}
