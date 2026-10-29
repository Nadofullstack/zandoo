import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ChevronRight, Search, Star, X, SearchX } from 'lucide-react';
import type { CategorieResumee } from '../../../types/acheteur';
import VignetteCategorie from './VignetteCategorie';
import { ID_POUR_VOUS, correspond } from './iconesCategories';
import IconeCategorie from './IconeCategorie';

interface Props {
  ouvert: boolean;
  onFermer: () => void;
  categories: CategorieResumee[];
  pourVous: CategorieResumee[];
  chargement: boolean;
  /** Rubrique sélectionnée à l'ouverture : ID_POUR_VOUS ou _id d'une racine */
  rubriqueInitiale?: string;
}

const EASE = [0.16, 1, 0.3, 1] as const;
/** Délai d'intention au survol : évite de changer de rubrique en traversant la liste en diagonale */
const DELAI_SURVOL_MS = 90;

/**
 * Panneau « Toutes les catégories » :
 *  - colonne gauche : rubriques (Pour vous + catégories racines), au survol ou au clic ;
 *  - zone droite : vignettes des sous-catégories de la rubrique active ;
 *  - recherche instantanée dans toutes les catégories.
 * Plein écran sur mobile, fenêtre centrée à partir de sm.
 */
export default function PanneauCategories({
  ouvert, onFermer, categories, pourVous, chargement, rubriqueInitiale = ID_POUR_VOUS,
}: Props) {
  const [rubrique, setRubrique] = useState(rubriqueInitiale);
  const [recherche, setRecherche] = useState('');
  /* Rubrique survolée, appliquée après DELAI_SURVOL_MS si le pointeur y reste */
  const [survolee, setSurvolee] = useState<string | null>(null);
  const refFermer = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!survolee) return;
    const minuterie = window.setTimeout(() => setRubrique(survolee), DELAI_SURVOL_MS);
    return () => window.clearTimeout(minuterie);
  }, [survolee]);

  /* Réinitialise la rubrique à chaque ouverture (pattern « état dérivé d'une prop ») */
  const [dernierOuvert, setDernierOuvert] = useState(ouvert);
  if (ouvert !== dernierOuvert) {
    setDernierOuvert(ouvert);
    if (ouvert) { setRubrique(rubriqueInitiale); setRecherche(''); setSurvolee(null); }
  }

  /* Échap pour fermer, défilement de la page bloqué, focus rendu à la fermeture */
  useEffect(() => {
    if (!ouvert) return;
    const precedent = document.activeElement as HTMLElement | null;
    const surTouche = (e: KeyboardEvent) => { if (e.key === 'Escape') onFermer(); };
    const debordement = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', surTouche);
    refFermer.current?.focus();
    return () => {
      document.body.style.overflow = debordement;
      document.removeEventListener('keydown', surTouche);
      precedent?.focus?.();
    };
  }, [ouvert, onFermer]);

  const choisir = (id: string) => {
    setSurvolee(null);
    setRubrique(id);
    setRecherche('');
  };

  const racineActive = categories.find((c) => c._id === rubrique);
  const enRecherche = recherche.trim().length > 0;

  const resultats = useMemo(() => {
    if (!enRecherche) return [];
    const toutes = categories.flatMap((r) => [r, ...(r.sousCategories ?? [])]);
    return toutes.filter((c) => correspond(c.nom, recherche));
  }, [categories, recherche, enRecherche]);

  /* Contenu de la zone droite */
  let titre: string;
  let vignettes: CategorieResumee[];
  let lienTout: string | null = null;
  if (enRecherche) {
    titre = `Résultats pour « ${recherche.trim()} »`;
    vignettes = resultats;
  } else if (racineActive) {
    titre = racineActive.nom;
    vignettes = racineActive.sousCategories?.length ? racineActive.sousCategories : [racineActive];
    lienTout = `/catalogue/categorie/${racineActive.slug}`;
  } else {
    titre = 'Catégories pour vous';
    vignettes = pourVous.length ? pourVous : categories;
    lienTout = '/catalogue';
  }

  /* Ligne de rubrique — hauteur fixe de 3,25 rem sur ordinateur (10 lignes = 32,5 rem) */
  const ligneRubrique = (id: string, nom: string) => {
    const actif = !enRecherche && rubrique === id;
    return (
      <button
        type="button"
        onMouseEnter={() => setSurvolee(id)}
        onMouseLeave={() => setSurvolee(null)}
        onFocus={() => choisir(id)}
        onClick={() => choisir(id)}
        aria-current={actif ? 'true' : undefined}
        title={nom}
        className={`relative w-full flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 px-2 sm:px-4 py-3 sm:py-0 sm:h-[3.25rem] text-center sm:text-left transition-colors focus:outline-none focus-visible:bg-white ${
          actif ? 'bg-white text-[#FC7701]' : 'text-[#011023] hover:bg-white/70'
        }`}
      >
        {actif && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#FC7701]" aria-hidden="true" />}
        {id === ID_POUR_VOUS
          ? <Star size={19} strokeWidth={1.6} className="shrink-0" aria-hidden="true" />
          : <IconeCategorie nom={nom} size={19} strokeWidth={1.6} className="shrink-0" />}
        <span className={`flex-1 min-w-0 text-[11px] sm:text-sm leading-snug line-clamp-2 ${actif ? 'font-bold' : 'font-medium'}`}>
          {nom}
        </span>
        <ChevronRight size={15} className={`hidden sm:block shrink-0 ${actif ? 'text-[#FC7701]' : 'text-gray-300'}`} aria-hidden="true" />
      </button>
    );
  };

  return (
    <AnimatePresence>
      {ouvert && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-stretch sm:items-center justify-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <div className="absolute inset-0 bg-[#011023]/55 backdrop-blur-sm" onClick={onFermer} aria-hidden="true" />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="titre-panneau-categories"
            className="relative w-full sm:max-w-6xl h-dvh sm:h-[min(40.5rem,90dvh)] bg-white sm:rounded-3xl shadow-2xl shadow-black/30 flex flex-col overflow-hidden"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.35, ease: EASE }}
          >
            {/* En-tête : titre, recherche, fermeture */}
            <header className="flex items-center gap-3 sm:gap-5 px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4">
              <h2 id="titre-panneau-categories" className="hidden md:block text-lg font-black text-[#011023] whitespace-nowrap">
                Toutes les catégories
              </h2>
              <label className="relative flex-1 md:max-w-md md:ml-auto">
                <span className="sr-only">Rechercher une catégorie</span>
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder="Rechercher une catégorie…"
                  className="w-full pl-10 pr-4 py-2.5 rounded-full bg-[#F3F4F8] border border-transparent text-sm text-[#011023] placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#FC7701]/50 focus:ring-4 focus:ring-[#FC7701]/10 transition-all"
                />
              </label>
              <button
                ref={refFermer}
                type="button"
                onClick={onFermer}
                className="shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-[#011023] hover:bg-gray-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FC7701]/50"
                aria-label="Fermer"
              >
                <X size={22} />
              </button>
            </header>

            <div className="flex flex-1 min-h-0">
              {/* Rubriques : « Pour vous » épinglé, puis 10 catégories visibles avant défilement (comme le menu de l'accueil) */}
              <nav aria-label="Rubriques" className="w-[104px] sm:w-64 lg:w-72 shrink-0 bg-[#F7F8FB] flex flex-col min-h-0">
                {chargement ? (
                  <ul className="py-2 overflow-hidden" aria-busy="true">
                    {Array.from({ length: 12 }).map((_, i) => (
                      <li key={i} className="px-3 sm:px-4 py-3 sm:py-2"><div className="h-6 rounded-lg bg-gray-200/70 animate-pulse" /></li>
                    ))}
                  </ul>
                ) : (
                  <>
                    <div className="shrink-0 border-b border-gray-200/70">{ligneRubrique(ID_POUR_VOUS, 'Catégories pour vous')}</div>
                    <ul className="defilement-fin flex-1 sm:flex-none sm:max-h-[calc(10*3.25rem)] py-0">
                      {categories.map((c) => <li key={c._id}>{ligneRubrique(c._id, c.nom)}</li>)}
                    </ul>
                  </>
                )}
              </nav>

              {/* Vignettes */}
              <section className="flex-1 min-w-0 overflow-y-auto overscroll-contain px-3 sm:px-8 py-4 sm:py-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={enRecherche ? `recherche` : rubrique}
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.22, ease: EASE }}
                  >
                    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 mb-4 sm:mb-6 px-1.5">
                      <div className="min-w-0">
                        <h3 className="text-base sm:text-xl font-black text-[#011023] break-words">{titre}</h3>
                        {racineActive && !enRecherche && !!racineActive.nombreProduits && (
                          <p className="text-xs text-gray-400 mt-0.5">{racineActive.nombreProduits} produits disponibles</p>
                        )}
                      </div>
                      {lienTout && !enRecherche && (
                        <Link
                          to={lienTout}
                          onClick={onFermer}
                          className="group inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#FC7701] hover:text-[#e06900]"
                        >
                          Voir tous les produits
                          <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                        </Link>
                      )}
                    </div>

                    {chargement ? (
                      <div className="grid grid-cols-2 min-[420px]:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-2 gap-y-6">
                        {Array.from({ length: 12 }).map((_, i) => (
                          <div key={i} className="flex flex-col items-center gap-2">
                            <div className="w-[72px] h-[72px] sm:w-24 sm:h-24 rounded-full bg-gray-100 animate-pulse" />
                            <div className="h-3 w-16 rounded bg-gray-100 animate-pulse" />
                          </div>
                        ))}
                      </div>
                    ) : vignettes.length === 0 ? (
                      <div className="py-16 text-center">
                        <SearchX size={40} className="mx-auto text-gray-300 mb-3" />
                        <p className="text-sm font-medium text-[#011023]">Aucune catégorie ne correspond.</p>
                        <p className="text-xs text-gray-400 mt-1">Essayez un autre mot-clé.</p>
                      </div>
                    ) : (
                      <ul className="grid grid-cols-2 min-[420px]:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-2 gap-y-5 sm:gap-y-7">
                        {vignettes.map((c, i) => (
                          <li key={c._id}>
                            <VignetteCategorie
                              categorie={c}
                              tendance={!enRecherche && !racineActive && i < 4 && (c.nombreProduits ?? 0) > 0}
                              onClic={onFermer}
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                  </motion.div>
                </AnimatePresence>
              </section>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
