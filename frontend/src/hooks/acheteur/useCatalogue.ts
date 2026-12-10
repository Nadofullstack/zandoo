import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { ProduitResume, Pagination, TriCatalogue } from '../../types/acheteur';
import { getProduits } from '../../services/acheteur/acheteurCatalogueService';

export interface EtatFiltre {
  categorie: string;
  recherche: string;
  vendeur: string;
  ville: string;
  tri: TriCatalogue;
  prixMin: string;
  prixMax: string;
  page: number;
}

const TRIS_VALIDES: TriCatalogue[] = ['pertinence', 'recent', 'prix_asc', 'prix_desc', 'nom_asc', 'note'];
const PAR_PAGE = 24;

/** Nombre entier positif sous forme de texte, sinon '' (ignore les valeurs bricolées dans l'URL) */
const prixPropre = (v: string | null) => (v && /^\d{1,10}$/.test(v) ? v : '');

/** Lit les filtres depuis l'URL (?q=&categorie=&vendeur=&ville=&tri=&prixMin=&prixMax=&page=) */
function lireFiltre(params: URLSearchParams, slugCategorie?: string): EtatFiltre {
  const recherche = (params.get('q') ?? '').slice(0, 80);
  const tri = params.get('tri') as TriCatalogue | null;
  const page = Number(params.get('page'));
  return {
    recherche,
    categorie: slugCategorie ?? params.get('categorie') ?? '',
    vendeur:   params.get('vendeur') ?? '',
    ville:     params.get('ville') ?? '',
    /* Par défaut : pertinence pendant une recherche, sinon les plus récents */
    tri:       tri && TRIS_VALIDES.includes(tri) ? tri : recherche ? 'pertinence' : 'recent',
    prixMin:   prixPropre(params.get('prixMin')),
    prixMax:   prixPropre(params.get('prixMax')),
    page:      Number.isInteger(page) && page > 1 ? page : 1,
  };
}

/** Construit la chaîne de requête de l'URL (sans les valeurs par défaut) */
function ecrireFiltre(f: EtatFiltre, avecCategorie: boolean): URLSearchParams {
  const p = new URLSearchParams();
  if (f.recherche)  p.set('q', f.recherche);
  if (avecCategorie && f.categorie) p.set('categorie', f.categorie);
  if (f.vendeur)    p.set('vendeur', f.vendeur);
  if (f.ville)      p.set('ville', f.ville);
  if (f.tri !== (f.recherche ? 'pertinence' : 'recent')) p.set('tri', f.tri);
  if (f.prixMin)    p.set('prixMin', f.prixMin);
  if (f.prixMax)    p.set('prixMax', f.prixMax);
  if (f.page > 1)   p.set('page', String(f.page));
  return p;
}

interface EtatCatalogue {
  produits: ProduitResume[];
  pagination: Pagination | null;
  /** Premier chargement (aucun résultat à afficher encore) */
  chargement: boolean;
  /** Mise à jour en cours : les résultats précédents restent affichés */
  actualisation: boolean;
  erreur: string | null;
  filtre: EtatFiltre;
  /**
   * Modifie les filtres. Revient à la page 1 sauf si `page` est fourni.
   * `remplacer` : ne crée pas d'entrée dans l'historique (saisie du prix).
   */
  setFiltre: (f: Partial<EtatFiltre>, options?: { remplacer?: boolean }) => void;
  reinitialiser: () => void;
  recharger: () => void;
}

/**
 * Liste paginée et filtrée du catalogue, synchronisée avec l'URL :
 * un lien copié redonne exactement les mêmes résultats, et le bouton
 * « précédent » du navigateur restaure les filtres précédents.
 *
 * @param slugCategorie - catégorie imposée par la route /catalogue/categorie/:slug
 */
export function useCatalogue(slugCategorie?: string): EtatCatalogue {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const filtre = useMemo(() => lireFiltre(searchParams, slugCategorie), [searchParams, slugCategorie]);
  const cleRequete = useMemo(() => ecrireFiltre(filtre, true).toString(), [filtre]);

  const [produits, setProduits] = useState<ProduitResume[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [enCours, setEnCours] = useState(true);
  const [dejaCharge, setDejaCharge] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [compteur, setCompteur] = useState(0);

  const setFiltre = useCallback<EtatCatalogue['setFiltre']>((partiel, options) => {
    const suivant: EtatFiltre = { ...filtre, ...partiel, page: partiel.page ?? 1 };
    /* Un nouveau mot-clé repart sur le tri par pertinence */
    if (partiel.recherche !== undefined && partiel.tri === undefined) {
      suivant.tri = suivant.recherche ? 'pertinence' : 'recent';
    }

    /* Changement de catégorie depuis /catalogue/categorie/:slug → on quitte la route à slug */
    if (slugCategorie && partiel.categorie !== undefined && partiel.categorie !== slugCategorie) {
      navigate({ pathname: '/catalogue', search: ecrireFiltre(suivant, true).toString() });
      return;
    }
    setSearchParams(ecrireFiltre(suivant, !slugCategorie), { replace: options?.remplacer ?? false });
  }, [filtre, navigate, setSearchParams, slugCategorie]);

  /* Retire tous les filtres mais conserve le mot-clé recherché */
  const reinitialiser = useCallback(() => {
    const params = new URLSearchParams();
    if (filtre.recherche) params.set('q', filtre.recherche);
    if (slugCategorie) navigate({ pathname: '/catalogue', search: params.toString() });
    else setSearchParams(params);
  }, [filtre.recherche, navigate, setSearchParams, slugCategorie]);

  const recharger = useCallback(() => setCompteur((n) => n + 1), []);

  useEffect(() => {
    /* Annule la requête précédente : seul le dernier jeu de filtres compte */
    const controleur = new AbortController();
    setEnCours(true);
    setErreur(null);

    getProduits(
      {
        recherche: filtre.recherche || undefined,
        categorie: filtre.categorie || undefined,
        vendeur:   filtre.vendeur || undefined,
        ville:     filtre.ville || undefined,
        tri:       filtre.tri,
        prixMin:   filtre.prixMin ? Number(filtre.prixMin) : undefined,
        prixMax:   filtre.prixMax ? Number(filtre.prixMax) : undefined,
        page:      filtre.page,
        limite:    PAR_PAGE,
      },
      controleur.signal,
    )
      .then((rep) => {
        setProduits(rep.data.produits);
        setPagination(rep.data.pagination);
        setDejaCharge(true);
      })
      .catch((err) => {
        if (controleur.signal.aborted) return;
        setErreur(err instanceof Error ? err.message : 'Erreur de chargement.');
      })
      .finally(() => {
        if (!controleur.signal.aborted) setEnCours(false);
      });

    return () => controleur.abort();
    // cleRequete résume tous les champs de `filtre`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleRequete, compteur]);

  return {
    produits,
    pagination,
    chargement: enCours && !dejaCharge,
    actualisation: enCours && dejaCharge,
    erreur,
    filtre,
    setFiltre,
    reinitialiser,
    recharger,
  };
}
