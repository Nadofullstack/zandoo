import { Navigate, useParams } from 'react-router-dom';

/**
 * Anciennes adresses de l'éditeur d'article (/admin/articles/nouveau et
 * /admin/articles/:id). La rédaction se fait désormais dans une fenêtre sur la
 * liste des articles : on y redirige en ouvrant directement le bon article.
 */
export default function EditeurArticleAdmin() {
  const { id } = useParams<{ id?: string }>();
  return <Navigate to={`/admin/articles?article=${encodeURIComponent(id ?? 'nouveau')}`} replace />;
}
