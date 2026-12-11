import api from '../api';
import type {
  ReponseListeCategories,
  ReponseCategorie,
  ModificationCategorie,
} from '../../types/admin';

export async function getCategories(): Promise<ReponseListeCategories> {
  const { data } = await api.get('/admin/categories');
  return data;
}

export async function getCategoriesPlates(): Promise<ReponseListeCategories> {
  const { data } = await api.get('/admin/categories/liste-plate');
  return data;
}

export async function getCategorieParId(id: string): Promise<ReponseCategorie> {
  const { data } = await api.get(`/admin/categories/${id}`);
  return data;
}

/** Modération : correction partielle (seuls les champs fournis changent) */
export async function modifierCategorie(id: string, donnees: ModificationCategorie): Promise<{ message: string }> {
  const { data } = await api.patch(`/admin/categories/${id}`, donnees);
  return { message: data.message as string };
}

/** Suppression d'une catégorie vide (sans produit ni sous-catégorie) */
export async function supprimerCategorie(id: string): Promise<{ message: string }> {
  const { data } = await api.delete(`/admin/categories/${id}`);
  return { message: data.message as string };
}
