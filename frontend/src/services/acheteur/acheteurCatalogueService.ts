import api from '../api';
import type {
  ReponseListeProduits,
  ReponseDetailProduit,
  ReponseCategories,
  FiltresCatalogue,
  ReponsePromotions,
} from '../../types/acheteur';

/** Retire les paramètres vides pour garder des URL d'API propres */
const nettoyer = <T extends object>(params: T = {} as T) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null));

/**
 * Catalogue : recherche, catégorie, boutique, ville, prix, tri, pagination.
 * `signal` permet d'annuler une requête devenue obsolète (filtres modifiés entre-temps).
 */
export async function getProduits(filtres?: FiltresCatalogue, signal?: AbortSignal): Promise<ReponseListeProduits> {
  const { data } = await api.get('/acheteur/produits', { params: nettoyer(filtres), signal });
  return data;
}

/** Valeurs proposées dans les filtres (villes des boutiques actives) */
export async function getFiltresCatalogue(): Promise<{ success: boolean; data: { villes: string[] } }> {
  const { data } = await api.get('/acheteur/produits/filtres');
  return data;
}

export async function getProduitParSlug(slug: string): Promise<ReponseDetailProduit> {
  const { data } = await api.get(`/acheteur/produits/${slug}`);
  return data;
}

export async function getCategories(): Promise<ReponseCategories> {
  const { data } = await api.get('/acheteur/produits/categories');
  return data;
}

export async function getProduitsParCategorie(
  slug: string,
  filtres?: Omit<FiltresCatalogue, 'categorie'>
): Promise<ReponseListeProduits> {
  const { data } = await api.get(`/acheteur/produits/categories/${slug}/produits`, { params: filtres });
  return data;
}

export async function rechercherProduits(
  q: string,
  page = 1,
  limite = 20
): Promise<ReponseListeProduits> {
  const { data } = await api.get('/acheteur/produits/recherche', { params: { q, page, limite } });
  return data;
}

export type TriPromotions = 'remise' | 'prix_asc' | 'prix_desc' | 'recent';

/** Tous les produits en promotion, triés et paginés côté serveur. */
export async function getPromotions(params: { page?: number; limite?: number; tri?: TriPromotions } = {}): Promise<ReponsePromotions> {
  const { data } = await api.get('/acheteur/produits/promotions', { params });
  return data;
}
