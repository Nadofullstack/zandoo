import { useEffect, useState } from 'react';
import { SlidersHorizontal, LayoutGrid, ChevronDown, MapPin, Store, RotateCcw } from 'lucide-react';
import type { TriCatalogue, CategorieResumee } from '../../../types/acheteur';
import { getCategories, getFiltresCatalogue } from '../../../services/acheteur/acheteurCatalogueService';
import SelecteurBoutique from './SelecteurBoutique';
import { symboleDevise } from '../../../utils/montants';

interface Props {
  tri: TriCatalogue;
  prixMin: string;
  prixMax: string;
  categorieActive?: string;
  vendeur: string;
  ville: string;
  /** Une recherche par mot-clé est active (active le tri « Pertinence ») */
  rechercheActive: boolean;
  onChangeTri: (tri: TriCatalogue) => void;
  onChangePrix: (min: string, max: string) => void;
  onChangeCategorie: (slug: string) => void;
  onChangeVendeur: (slug: string) => void;
  onChangeVille: (ville: string) => void;
  onReinitialiser: () => void;
}

const OPTIONS_TRI: { valeur: TriCatalogue; libelle: string; avecRecherche?: boolean }[] = [
  { valeur: 'pertinence', libelle: 'Pertinence', avecRecherche: true },
  { valeur: 'recent',     libelle: 'Plus récents' },
  { valeur: 'prix_asc',   libelle: 'Prix croissant' },
  { valeur: 'prix_desc',  libelle: 'Prix décroissant' },
  { valeur: 'note',       libelle: 'Mieux notés' },
  { valeur: 'nom_asc',    libelle: 'Nom A → Z' },
];

/** Délai avant d'appliquer un prix saisi (évite une requête par touche) */
const DELAI_PRIX_MS = 600;

/** Garde uniquement les chiffres (10 max) */
const chiffres = (v: string) => v.replace(/\D/g, '').slice(0, 10);

export default function FiltresCatalogue({
  tri, prixMin, prixMax, categorieActive = '', vendeur, ville, rechercheActive,
  onChangeTri, onChangePrix, onChangeCategorie, onChangeVendeur, onChangeVille, onReinitialiser,
}: Props) {
  const [categories, setCategories] = useState<CategorieResumee[]>([]);
  const [chargCat, setChargCat] = useState(true);
  const [villes, setVilles] = useState<string[]>([]);
  /* Mobile / tablette : panneau repliable (toujours visible à partir de lg) */
  const [ouvert, setOuvert] = useState(false);

  /* Saisie locale du prix, appliquée après un court délai */
  const [min, setMin] = useState(prixMin);
  const [max, setMax] = useState(prixMax);
  useEffect(() => { setMin(prixMin); setMax(prixMax); }, [prixMin, prixMax]);

  const prixInverse = !!min && !!max && Number(max) < Number(min);

  useEffect(() => {
    if ((min === prixMin && max === prixMax) || prixInverse) return;
    const minuteur = setTimeout(() => onChangePrix(min, max), DELAI_PRIX_MS);
    return () => clearTimeout(minuteur);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [min, max]);

  const triParDefaut: TriCatalogue = rechercheActive ? 'pertinence' : 'recent';
  const nbActifs =
    (categorieActive ? 1 : 0) + (prixMin || prixMax ? 1 : 0) + (vendeur ? 1 : 0) + (ville ? 1 : 0) +
    (tri !== triParDefaut ? 1 : 0);

  useEffect(() => {
    getCategories()
      .then((r) => setCategories(r.data.categories ?? []))
      .catch(() => {})
      .finally(() => setChargCat(false));
    getFiltresCatalogue()
      .then((r) => setVilles(r.data.villes ?? []))
      .catch(() => {});
  }, []);

  /* Une ville arrivée par l'URL mais absente de la liste reste sélectionnable */
  const optionsVilles = ville && !villes.some((v) => v.toLowerCase() === ville.toLowerCase())
    ? [ville, ...villes]
    : villes;

  return (
    <aside className="w-full lg:w-64 shrink-0">

      {/* Bouton d'ouverture (mobile / tablette) */}
      <button
        type="button"
        onClick={() => setOuvert((o) => !o)}
        aria-expanded={ouvert}
        aria-controls="panneau-filtres"
        className="lg:hidden w-full flex items-center justify-between gap-3 bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm font-semibold text-[#011023]"
      >
        <span className="flex items-center gap-2">
          <SlidersHorizontal size={16} />
          Filtres et tri
          {nbActifs > 0 && (
            <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#FC7701] text-white text-[11px] font-bold flex items-center justify-center">{nbActifs}</span>
          )}
        </span>
        <ChevronDown size={16} className={`transition-transform ${ouvert ? 'rotate-180' : ''}`} />
      </button>

      {/* Titre (ordinateur) */}
      <div className="hidden lg:flex items-center gap-2 px-1 mb-4">
        <SlidersHorizontal size={16} className="text-[#011023]" />
        <span className="font-bold text-[#011023] text-sm">Filtres</span>
        {nbActifs > 0 && (
          <button
            type="button"
            onClick={onReinitialiser}
            className="ml-auto flex items-center gap-1 text-xs font-semibold text-[#FC7701] hover:underline"
          >
            <RotateCcw size={12} /> Réinitialiser
          </button>
        )}
      </div>

      <div
        id="panneau-filtres"
        className={`${ouvert ? 'grid' : 'hidden'} mt-3 sm:grid-cols-2 gap-4 lg:mt-0 lg:flex lg:flex-col`}
      >
      {/* Catégories */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5 sm:row-span-2 lg:row-span-1">
        <h3 className="font-semibold text-[#011023] text-sm mb-3">Catégories</h3>

        {chargCat ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-8 bg-gray-100 animate-pulse rounded-lg" />
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-1 max-h-72 overflow-y-auto lg:max-h-none lg:overflow-visible">
            {/* Option "Toutes" */}
            <button
              type="button"
              onClick={() => onChangeCategorie('')}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-all text-left w-full ${
                !categorieActive
                  ? 'bg-[#011023] text-white'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-[#011023]'
              }`}
            >
              <span className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 text-base leading-none">
                <LayoutGrid size={14} />
              </span>
              Toutes
            </button>

            {categories.map((cat) => (
              <button
                key={cat._id}
                type="button"
                onClick={() => onChangeCategorie(cat._id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-all text-left w-full ${
                  categorieActive === cat._id || categorieActive === cat.slug
                    ? 'bg-[#FC7701] text-white'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-[#011023]'
                }`}
              >
                <span className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 text-base leading-none">
                  {cat.icone ?? <LayoutGrid size={14} />}
                </span>
                <span className="truncate">{cat.nom}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tri */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5">
        <h3 className="font-semibold text-[#011023] text-sm mb-4">Trier par</h3>
        <div className="space-y-2.5">
          {OPTIONS_TRI.filter((opt) => !opt.avecRecherche || rechercheActive).map((opt) => (
            <label key={opt.valeur} className="flex items-center gap-3 cursor-pointer group py-0.5">
              <div
                className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-all ${
                  tri === opt.valeur
                    ? 'border-[#FC7701] bg-[#FC7701]'
                    : 'border-gray-300 group-hover:border-[#FC7701]/50'
                }`}
              >
                {tri === opt.valeur && (
                  <div className="w-1.5 h-1.5 rounded-full bg-white" />
                )}
              </div>
              <span className={`text-sm transition-colors ${
                tri === opt.valeur ? 'text-[#011023] font-semibold' : 'text-gray-500 group-hover:text-[#011023]'
              }`}>
                {opt.libelle}
              </span>
              <input
                type="radio"
                name="tri"
                value={opt.valeur}
                checked={tri === opt.valeur}
                onChange={() => onChangeTri(opt.valeur)}
                className="sr-only"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Prix */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5">
        <h3 className="font-semibold text-[#011023] text-sm mb-4">Prix ({symboleDevise()})</h3>
        <div className="flex gap-2 items-center">
          <input
            type="text"
            inputMode="numeric"
            aria-label="Prix minimum"
            placeholder="Min"
            value={min}
            onChange={(e) => setMin(chiffres(e.target.value))}
            onKeyDown={(e) => { if (e.key === 'Enter' && !prixInverse) onChangePrix(min, max); }}
            className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#FC7701] transition-colors"
          />
          <span className="text-gray-300 text-sm shrink-0">—</span>
          <input
            type="text"
            inputMode="numeric"
            aria-label="Prix maximum"
            placeholder="Max"
            value={max}
            onChange={(e) => setMax(chiffres(e.target.value))}
            onKeyDown={(e) => { if (e.key === 'Enter' && !prixInverse) onChangePrix(min, max); }}
            aria-invalid={prixInverse}
            className={`w-full border rounded-xl px-3 py-2 text-sm focus:outline-none transition-colors ${
              prixInverse ? 'border-red-300 focus:border-red-400' : 'border-gray-200 focus:border-[#FC7701]'
            }`}
          />
        </div>
        <p className="text-[11px] text-gray-400 mt-2">Promotions incluses</p>
        {prixInverse && (
          <p role="alert" className="text-xs text-red-500 mt-1">Le maximum doit être supérieur au minimum.</p>
        )}
      </div>

      {/* Localisation */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5">
        <label htmlFor="filtre-ville" className="flex items-center gap-1.5 font-semibold text-[#011023] text-sm mb-3">
          <MapPin size={14} /> Localisation
        </label>
        <select
          id="filtre-ville"
          value={ville}
          onChange={(e) => onChangeVille(e.target.value)}
          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#FC7701] transition-colors"
        >
          <option value="">Toutes les villes</option>
          {optionsVilles.map((v) => (
            <option key={v} value={v}>{v}</option>
          ))}
        </select>
      </div>

      {/* Boutique */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5">
        <h3 className="flex items-center gap-1.5 font-semibold text-[#011023] text-sm mb-3">
          <Store size={14} /> Boutique
        </h3>
        <SelecteurBoutique valeur={vendeur} onChange={onChangeVendeur} />
      </div>

      {nbActifs > 0 && (
        <button
          type="button"
          onClick={onReinitialiser}
          className="lg:hidden flex items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white py-2.5 text-sm font-semibold text-[#011023]"
        >
          <RotateCcw size={14} /> Réinitialiser les filtres
        </button>
      )}
      </div>
    </aside>
  );
}
