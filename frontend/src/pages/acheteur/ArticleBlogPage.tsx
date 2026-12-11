import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MotionConfig, motion } from 'framer-motion';
import { ArrowLeft, Check, ChevronRight, Clock, Link2, Newspaper, Share2 } from 'lucide-react';
import AcheteurLayout from '../../components/acheteur/layout/AcheteurLayout';
import RenduContenu from '../../components/acheteur/contenu/RenduContenu';
import CarteArticle, { CouvertureArticle, dateArticle } from '../../components/acheteur/blog/CarteArticle';
import { cascade, fondu } from '../../components/acheteur/accueil/animations';
import {
  getArticleBlog, LIBELLES_CATEGORIE_BLOG, type ArticleComplet, type ArticleResume,
} from '../../services/acheteur/acheteurContenuService';

/** Lecture d'un article du blog. */
export default function ArticleBlogPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [article, setArticle] = useState<ArticleComplet | null>(null);
  const [similaires, setSimilaires] = useState<ArticleResume[]>([]);
  const [chargement, setChargement] = useState(true);
  const [lienCopie, setLienCopie] = useState(false);

  useEffect(() => {
    let annule = false;
    setChargement(true);
    getArticleBlog(slug)
      .then((d) => { if (!annule) { setArticle(d.article); setSimilaires(d.similaires); } })
      .catch(() => { if (!annule) { setArticle(null); setSimilaires([]); } })
      .finally(() => { if (!annule) { setChargement(false); window.scrollTo({ top: 0 }); } });
    return () => { annule = true; };
  }, [slug]);

  /* Référencement */
  useEffect(() => {
    if (!article) return;
    const titrePrecedent = document.title;
    document.title = `${article.metaTitre || article.titre} — Blog ZANDOO`;
    const description = article.metaDescription || article.resume;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const descriptionPrecedente = meta?.content;
    if (description) {
      if (!meta) { meta = document.createElement('meta'); meta.name = 'description'; document.head.appendChild(meta); }
      meta.content = description;
    }
    return () => {
      document.title = titrePrecedent;
      if (meta && descriptionPrecedente !== undefined) meta.content = descriptionPrecedente;
    };
  }, [article]);

  const partager = async () => {
    if (!article) return;
    const url = window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title: article.titre, text: article.resume, url }); } catch { /* partage annulé */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setLienCopie(true);
      setTimeout(() => setLienCopie(false), 2500);
    } catch { /* presse-papiers indisponible */ }
  };

  if (!chargement && !article) {
    return (
      <AcheteurLayout>
        <div className="bg-[#F8F9FF] py-20 px-4">
          <div className="max-w-md mx-auto flex flex-col items-center text-center bg-white rounded-2xl border border-gray-100 py-14 px-6">
            <div className="w-16 h-16 rounded-2xl bg-orange-50 flex items-center justify-center mb-4"><Newspaper size={28} className="text-[#FC7701]" /></div>
            <p className="font-bold text-[#011023]">Cet article n'existe pas ou n'est plus en ligne</p>
            <Link to="/blog" className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#FC7701] hover:bg-[#e06900]">
              <ArrowLeft size={16} /> Retour au blog
            </Link>
          </div>
        </div>
      </AcheteurLayout>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <AcheteurLayout>
        <section className="bg-[#011023]">
          <motion.div variants={cascade(0.08)} initial="cache" animate="visible" className="max-w-[860px] mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-28 sm:pb-36">
            <motion.nav variants={fondu} aria-label="Fil d'Ariane" className="flex items-center gap-1 text-xs text-white/50 mb-5 min-w-0">
              <Link to="/" className="hover:text-white shrink-0">Accueil</Link>
              <ChevronRight size={12} className="shrink-0" />
              <Link to="/blog" className="hover:text-white shrink-0">Blog</Link>
              {article && <><ChevronRight size={12} className="shrink-0" /><span className="text-white/80 truncate">{article.titre}</span></>}
            </motion.nav>

            {chargement || !article ? (
              <div className="space-y-4 animate-pulse">
                <div className="h-5 w-28 rounded-full bg-white/10" />
                <div className="h-10 w-full rounded-lg bg-white/10" />
                <div className="h-10 w-2/3 rounded-lg bg-white/10" />
              </div>
            ) : (
              <>
                <motion.div variants={fondu}>
                  <Link to={`/blog?categorie=${article.categorieEditoriale}`}
                    className="inline-block px-3 py-1 rounded-full bg-[#FC7701]/15 text-[#FC7701] text-xs font-bold hover:bg-[#FC7701]/25">
                    {LIBELLES_CATEGORIE_BLOG[article.categorieEditoriale] ?? 'Article'}
                  </Link>
                </motion.div>
                <motion.h1 variants={fondu} className="mt-4 text-3xl sm:text-[42px] sm:leading-tight font-black text-white tracking-tight">
                  {article.titre}
                </motion.h1>
                {article.resume && <motion.p variants={fondu} className="mt-4 text-base sm:text-lg text-white/60 leading-relaxed">{article.resume}</motion.p>}
                <motion.div variants={fondu} className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/50">
                  <time dateTime={article.publieAt}>{dateArticle(article.publieAt)}</time>
                  <span className="inline-flex items-center gap-1.5"><Clock size={14} /> {article.minutesLecture} min de lecture</span>
                  <button type="button" onClick={partager} className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-white/80 hover:bg-white/20 cursor-pointer">
                    {lienCopie ? <><Check size={14} /> Lien copié</> : <>{'share' in navigator ? <Share2 size={14} /> : <Link2 size={14} />} Partager</>}
                  </button>
                </motion.div>
              </>
            )}
          </motion.div>
        </section>

        <div className="bg-[#F8F9FF]">
          <div className="max-w-[860px] mx-auto px-4 sm:px-6 -mt-20 sm:-mt-28 pb-12">
            {chargement || !article ? (
              <div className="bg-white rounded-3xl border border-gray-100 p-8 space-y-4 animate-pulse">
                <div className="aspect-[16/9] rounded-2xl bg-gray-100" />
                {Array.from({ length: 5 }).map((_, i) => <div key={i} className={`h-4 rounded bg-gray-100 ${i % 3 === 2 ? 'w-2/3' : 'w-full'}`} />)}
              </div>
            ) : (
              <motion.article initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
                className="bg-white rounded-3xl border border-gray-100 shadow-xl shadow-gray-200/40 overflow-hidden">
                {article.imageCouverture && <CouvertureArticle article={article} className="w-full aspect-[16/9]" />}
                <div className="p-6 sm:p-10">
                  <RenduContenu contenu={article.contenu} />

                  {article.tags.length > 0 && (
                    <ul className="mt-10 pt-6 border-t border-gray-100 flex flex-wrap gap-2" aria-label="Mots-clés">
                      {article.tags.map((t) => (
                        <li key={t}>
                          <Link to={`/blog?tag=${encodeURIComponent(t)}`} className="inline-block px-3 py-1.5 rounded-full bg-gray-50 border border-gray-100 text-xs font-semibold text-gray-600 hover:border-[#FC7701] hover:text-[#FC7701]">
                            #{t}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </motion.article>
            )}

            {similaires.length > 0 && (
              <section className="mt-14" aria-labelledby="a-lire-aussi">
                <div className="flex items-end justify-between mb-5">
                  <h2 id="a-lire-aussi" className="text-xl sm:text-2xl font-black text-[#011023]">À lire aussi</h2>
                  <Link to="/blog" className="text-sm font-bold text-[#FC7701] hover:underline">Tout le blog</Link>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {similaires.map((a) => <CarteArticle key={a._id} article={a} />)}
                </div>
              </section>
            )}
          </div>
        </div>
      </AcheteurLayout>
    </MotionConfig>
  );
}
