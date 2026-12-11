import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MotionConfig, motion } from 'framer-motion';
import { ChevronRight, Newspaper, X } from 'lucide-react';
import AcheteurLayout from '../../components/acheteur/layout/AcheteurLayout';
import CarteArticle from '../../components/acheteur/blog/CarteArticle';
import { cascade, elementCascade, fondu } from '../../components/acheteur/accueil/animations';
import {
  getArticlesBlog, LIBELLES_CATEGORIE_BLOG, type ArticleResume, type CategorieBlog,
} from '../../services/acheteur/acheteurContenuService';

const CATEGORIES = Object.keys(LIBELLES_CATEGORIE_BLOG) as CategorieBlog[];

/** Blog public : actualités et conseils publiés par l'équipe ZANDOO. */
export default function BlogPage() {
  const [params, setParams] = useSearchParams();
  const categorieBrute = params.get('categorie');
  const categorie = CATEGORIES.includes(categorieBrute as CategorieBlog) ? (categorieBrute as CategorieBlog) : undefined;
  const tag = params.get('tag')?.slice(0, 40) || undefined;

  const [articles, setArticles] = useState<ArticleResume[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [chargement, setChargement] = useState(true);
  const [chargementSuite, setChargementSuite] = useState(false);
  const [erreur, setErreur] = useState(false);

  /* Premier chargement / changement de filtre */
  useEffect(() => {
    let annule = false;
    setChargement(true);
    setErreur(false);
    getArticlesBlog({ categorie, tag })
      .then((d) => { if (!annule) { setArticles(d.articles); setPage(1); setTotalPages(d.pagination.totalPages); } })
      .catch(() => { if (!annule) { setArticles([]); setErreur(true); } })
      .finally(() => { if (!annule) setChargement(false); });
    return () => { annule = true; };
  }, [categorie, tag]);

  useEffect(() => {
    const precedent = document.title;
    document.title = 'Blog — ZANDOO';
    return () => { document.title = precedent; };
  }, []);

  const chargerSuite = async () => {
    setChargementSuite(true);
    try {
      const d = await getArticlesBlog({ categorie, tag, page: page + 1 });
      setArticles((a) => [...a, ...d.articles.filter((n) => !a.some((x) => x._id === n._id))]);
      setPage(d.pagination.page);
      setTotalPages(d.pagination.totalPages);
    } catch { /* le bouton reste disponible pour réessayer */ }
    finally { setChargementSuite(false); }
  };

  const filtrer = (c?: CategorieBlog) => {
    const p = new URLSearchParams();
    if (c) p.set('categorie', c);
    setParams(p);
  };

  const [vedette, ...autres] = articles;
  const sansFiltre = !categorie && !tag;

  return (
    <MotionConfig reducedMotion="user">
      <AcheteurLayout>
        <section className="bg-[#011023] relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#FC7701]/20 blur-3xl" aria-hidden="true" />
          <motion.div variants={cascade(0.08)} initial="cache" animate="visible" className="relative max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 py-12 sm:py-16">
            <motion.nav variants={fondu} aria-label="Fil d'Ariane" className="flex items-center gap-1 text-xs text-white/50 mb-4">
              <Link to="/" className="hover:text-white">Accueil</Link>
              <ChevronRight size={12} />
              <span className="text-white/80">Blog</span>
            </motion.nav>
            <motion.h1 variants={fondu} className="text-3xl sm:text-5xl font-black text-white tracking-tight">
              Le blog <span className="text-[#FC7701]">ZANDOO</span>
            </motion.h1>
            <motion.p variants={fondu} className="mt-3 text-white/60 max-w-xl">
              Actualités de la plateforme, conseils d'achat et astuces pour vendre mieux.
            </motion.p>
          </motion.div>
        </section>

        <div className="bg-[#F8F9FF] min-h-[50vh]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10">
            {/* Filtres */}
            <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] mb-8" role="tablist" aria-label="Catégories d'articles">
              {[undefined, ...CATEGORIES].map((c) => (
                <button key={c ?? 'tous'} type="button" role="tab" aria-selected={categorie === c && !tag} onClick={() => filtrer(c)}
                  className={`shrink-0 px-4 py-2 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                    categorie === c && !tag ? 'bg-[#011023] text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-[#FC7701] hover:text-[#FC7701]'
                  }`}>
                  {c ? LIBELLES_CATEGORIE_BLOG[c] : 'Tous les articles'}
                </button>
              ))}
              {tag && (
                <button type="button" onClick={() => filtrer()} className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold bg-[#FC7701] text-white cursor-pointer">
                  #{tag} <X size={14} />
                </button>
              )}
            </div>

            {chargement ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="bg-white rounded-2xl border border-gray-100 overflow-hidden animate-pulse">
                    <div className="aspect-[16/9] bg-gray-100" />
                    <div className="p-5 space-y-3"><div className="h-3 w-24 bg-gray-100 rounded" /><div className="h-5 bg-gray-100 rounded" /><div className="h-4 w-2/3 bg-gray-100 rounded" /></div>
                  </div>
                ))}
              </div>
            ) : articles.length === 0 ? (
              <div className="flex flex-col items-center text-center py-20 bg-white rounded-2xl border border-gray-100">
                <div className="w-16 h-16 rounded-2xl bg-orange-50 flex items-center justify-center mb-4"><Newspaper size={28} className="text-[#FC7701]" /></div>
                <p className="font-bold text-[#011023]">{erreur ? 'Le blog est momentanément indisponible' : sansFiltre ? 'Aucun article pour le moment' : 'Aucun article dans cette catégorie'}</p>
                <p className="text-sm text-gray-500 mt-1">{erreur ? 'Réessayez dans quelques instants.' : 'Revenez bientôt, de nouveaux articles arrivent.'}</p>
                {!sansFiltre && (
                  <button type="button" onClick={() => filtrer()} className="mt-5 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#FC7701] hover:bg-[#e06900] cursor-pointer">
                    Voir tous les articles
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Article à la une (premier de la liste, sans filtre) */}
                {sansFiltre && vedette && (
                  <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="mb-8">
                    <CarteArticle article={vedette} vedette />
                  </motion.div>
                )}
                <motion.div variants={cascade(0.06)} initial="cache" animate="visible" className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {(sansFiltre ? autres : articles).map((a) => (
                    <motion.div key={a._id} variants={elementCascade}><CarteArticle article={a} /></motion.div>
                  ))}
                </motion.div>

                {page < totalPages && (
                  <div className="flex justify-center mt-10">
                    <button type="button" onClick={chargerSuite} disabled={chargementSuite}
                      className="px-6 py-3 rounded-xl text-sm font-bold text-[#011023] bg-white border border-gray-200 hover:border-[#FC7701] hover:text-[#FC7701] disabled:opacity-50 cursor-pointer">
                      {chargementSuite ? 'Chargement…' : "Plus d'articles"}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </AcheteurLayout>
    </MotionConfig>
  );
}
