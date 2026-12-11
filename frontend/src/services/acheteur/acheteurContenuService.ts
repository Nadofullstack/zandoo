import api from '../api';

export interface PageResume {
  _id: string;
  slug: string;
  titre: string;
  ordre: number;
}

export interface PageContenu {
  _id: string;
  slug: string;
  titre: string;
  contenu: string;
  metaTitre?: string;
  metaDescription?: string;
  updatedAt: string;
}

export type SujetContact = 'commande' | 'vendeur' | 'partenariat' | 'technique' | 'autre';

export interface MessageContact {
  nom: string;
  email: string;
  telephone?: string;
  sujet: SujetContact;
  message: string;
  /** Champ piège anti-robots : toujours vide pour un humain */
  site?: string;
}

/** Pages de contenu publiées (pied de page). */
export async function getPagesPubliees(): Promise<PageResume[]> {
  const { data } = await api.get('/acheteur/pages');
  return data.data.pages;
}

/** Contenu d'une page publiée. */
export async function getPage(slug: string): Promise<PageContenu> {
  const { data } = await api.get(`/acheteur/pages/${encodeURIComponent(slug)}`);
  return data.data.page;
}

/* ── Blog ───────────────────────────────────────────────────────────────── */

export type CategorieBlog = 'actualite' | 'conseil' | 'mise_a_jour' | 'autre';

export const LIBELLES_CATEGORIE_BLOG: Record<CategorieBlog, string> = {
  actualite: 'Actualité', conseil: 'Conseil', mise_a_jour: 'Mise à jour', autre: 'Autre',
};

export interface ArticleResume {
  _id: string;
  titre: string;
  slug: string;
  resume?: string;
  imageCouverture?: string | null;
  categorieEditoriale: CategorieBlog;
  tags: string[];
  publieAt: string;
}

export interface ArticleComplet extends ArticleResume {
  contenu: string;
  metaTitre?: string;
  metaDescription?: string;
  minutesLecture: number;
  updatedAt: string;
}

/** Articles publiés, du plus récent au plus ancien. */
export async function getArticlesBlog(params: { page?: number; categorie?: CategorieBlog; tag?: string } = {}) {
  const { data } = await api.get('/acheteur/articles', { params });
  return data.data as { articles: ArticleResume[]; pagination: { total: number; page: number; totalPages: number } };
}

/** Un article publié et des suggestions de lecture. */
export async function getArticleBlog(slug: string) {
  const { data } = await api.get(`/acheteur/articles/${encodeURIComponent(slug)}`);
  return data.data as { article: ArticleComplet; similaires: ArticleResume[] };
}

/** Envoie un message via le formulaire de contact. */
export async function envoyerMessageContact(message: MessageContact): Promise<string> {
  const { data } = await api.post('/acheteur/contact', message);
  return data.message;
}
