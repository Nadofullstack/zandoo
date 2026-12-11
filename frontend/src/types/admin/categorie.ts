/* ─── Catégories ─────────────────────────────────────────────────────────── */

export interface AttributCategorie {
  _id?: string;
  nom: string;
  type: 'texte' | 'liste' | 'nombre' | 'booleen';
  valeurs?: string[];
  requis: boolean;
}

export interface Categorie {
  _id: string;
  nom: string;
  slug: string;
  description?: string;
  parent?: string | null;
  image?: string | null;
  /** Émoji affiché dans le catalogue public (ex. 📱) */
  icone?: string | null;
  attributs: AttributCategorie[];
  active: boolean;
  ordre: number;
  sousCategories?: Categorie[];
  /** Admin : produits rattachés directement à cette catégorie (tous statuts) */
  nbProduits?: number;
  /** Admin (racines) : produits de la catégorie et de ses sous-catégories */
  nbProduitsTotal?: number;
  /** Admin : sous-catégorie dont le parent n'existe plus */
  orpheline?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Champs que l'admin peut corriger (modération) */
export interface ModificationCategorie {
  nom?: string;
  description?: string;
  icone?: string | null;
  image?: string | null;
  ordre?: number;
  active?: boolean;
  parent?: string | null;
}

export interface ReponseListeCategories {
  success: boolean;
  data: { categories: Categorie[] };
}

export interface ReponseCategorie {
  success: boolean;
  data: { categorie: Categorie };
  message?: string;
}
