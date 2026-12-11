import { Link } from 'react-router-dom';
import { ArrowUpRight, Newspaper } from 'lucide-react';
import { LIBELLES_CATEGORIE_BLOG, type ArticleResume } from '../../../services/acheteur/acheteurContenuService';

export const dateArticle = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Couverture d'un article, ou dégradé de la marque s'il n'en a pas */
export function CouvertureArticle({ article, className = '' }: { article: ArticleResume; className?: string }) {
  return article.imageCouverture ? (
    <img src={article.imageCouverture} alt="" loading="lazy" className={`object-cover ${className}`} />
  ) : (
    <div className={`bg-gradient-to-br from-[#011023] via-[#0b2a4a] to-[#FC7701]/70 flex items-center justify-center ${className}`}>
      <Newspaper size={36} className="text-white/30" />
    </div>
  );
}

/** Carte d'article (liste du blog, suggestions de lecture) */
export default function CarteArticle({ article, vedette = false }: { article: ArticleResume; vedette?: boolean }) {
  return (
    <Link
      to={`/blog/${article.slug}`}
      className={`group flex bg-white rounded-2xl border border-gray-100 overflow-hidden hover:shadow-xl hover:shadow-gray-200/60 hover:-translate-y-0.5 transition-all duration-300 h-full ${
        vedette ? 'flex-col lg:flex-row' : 'flex-col'
      }`}
    >
      <div className={`relative overflow-hidden shrink-0 ${vedette ? 'aspect-[16/9] lg:aspect-auto lg:w-3/5' : 'aspect-[16/9]'}`}>
        <CouvertureArticle article={article} className="w-full h-full group-hover:scale-105 transition-transform duration-500" />
        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 text-[11px] font-bold text-[#011023] shadow-sm">
          {LIBELLES_CATEGORIE_BLOG[article.categorieEditoriale] ?? 'Article'}
        </span>
      </div>
      <div className={`flex flex-col flex-1 ${vedette ? 'p-6 sm:p-8 lg:justify-center' : 'p-5'}`}>
        <time dateTime={article.publieAt} className="text-xs text-gray-400">{dateArticle(article.publieAt)}</time>
        <h3 className={`mt-2 font-extrabold text-[#011023] group-hover:text-[#FC7701] transition-colors line-clamp-2 ${vedette ? 'text-2xl sm:text-3xl' : 'text-lg'}`}>
          {article.titre}
        </h3>
        {article.resume && (
          <p className={`mt-2 text-sm text-gray-500 leading-relaxed ${vedette ? 'line-clamp-4' : 'line-clamp-3'}`}>{article.resume}</p>
        )}
        <span className="mt-auto pt-4 inline-flex items-center gap-1 text-sm font-bold text-[#FC7701]">
          Lire l'article <ArrowUpRight size={16} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
        </span>
      </div>
    </Link>
  );
}
