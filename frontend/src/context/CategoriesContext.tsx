import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import type { CategorieResumee } from '../types/acheteur';
import { getCategories } from '../services/acheteur/acheteurCatalogueService';
import PanneauCategories from '../components/acheteur/categories/PanneauCategories';

interface ContexteCategories {
  /** Catégories racines avec leurs sous-catégories (visuels + nombre de produits) */
  categories: CategorieResumee[];
  /** Sous-catégories mises en avant (« Catégories pour vous ») */
  pourVous: CategorieResumee[];
  chargement: boolean;
  /** Lance le chargement s'il n'a pas encore eu lieu (ex. au survol du bouton « Catégories ») */
  precharger: () => void;
  /** Ouvre le panneau « Toutes les catégories », éventuellement sur une rubrique */
  ouvrirPanneau: (rubrique?: string) => void;
}

const CategoriesContext = createContext<ContexteCategories | null>(null);

interface Donnees { categories: CategorieResumee[]; pourVous: CategorieResumee[] }

/**
 * Catégories de la vitrine + panneau « Toutes les catégories » unique pour tout le site.
 * Les données sont chargées à la demande (accueil, survol ou ouverture du panneau),
 * une seule fois par visite.
 */
export function CategoriesProvider({ children }: { children: ReactNode }) {
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [panneau, setPanneau] = useState<{ ouvert: boolean; rubrique?: string }>({ ouvert: false });
  const enCours = useRef(false);

  const precharger = useCallback(() => {
    if (enCours.current) return;
    enCours.current = true;
    getCategories()
      .then((rep) => setDonnees({ categories: rep.data.categories ?? [], pourVous: rep.data.pourVous ?? [] }))
      .catch(() => {
        setDonnees({ categories: [], pourVous: [] });
        enCours.current = false; /* nouvel essai à la prochaine demande */
      });
  }, []);

  const ouvrirPanneau = useCallback((rubrique?: string) => {
    precharger();
    setPanneau({ ouvert: true, rubrique });
  }, [precharger]);

  const fermerPanneau = useCallback(() => setPanneau((p) => ({ ...p, ouvert: false })), []);

  /* Fermeture automatique si l'URL change (bouton retour du navigateur, lien…) */
  const { pathname } = useLocation();
  const [dernierChemin, setDernierChemin] = useState(pathname);
  if (pathname !== dernierChemin) {
    setDernierChemin(pathname);
    if (panneau.ouvert) setPanneau((p) => ({ ...p, ouvert: false }));
  }

  const valeur = useMemo<ContexteCategories>(() => ({
    categories: donnees?.categories ?? [],
    pourVous: donnees?.pourVous ?? [],
    chargement: donnees === null,
    precharger,
    ouvrirPanneau,
  }), [donnees, precharger, ouvrirPanneau]);

  return (
    <CategoriesContext.Provider value={valeur}>
      {children}
      <PanneauCategories
        ouvert={panneau.ouvert}
        rubriqueInitiale={panneau.rubrique}
        onFermer={fermerPanneau}
        categories={valeur.categories}
        pourVous={valeur.pourVous}
        chargement={valeur.chargement}
      />
    </CategoriesContext.Provider>
  );
}

/**
 * Accès aux catégories de la vitrine.
 * @param chargerImmediatement charge les données dès le montage (pages qui les affichent)
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useCategories(chargerImmediatement = false): ContexteCategories {
  const ctx = useContext(CategoriesContext);
  if (!ctx) throw new Error('useCategories doit être utilisé dans <CategoriesProvider>.');
  const { precharger } = ctx;
  useEffect(() => { if (chargerImmediatement) precharger(); }, [chargerImmediatement, precharger]);
  return ctx;
}
