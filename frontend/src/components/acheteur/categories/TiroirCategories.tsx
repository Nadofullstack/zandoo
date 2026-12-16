import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight, ChevronLeft, ChevronRight, Flame, Heart, LayoutGrid, Package, Search, Store, User, X,
} from 'lucide-react';
import type { CategorieResumee } from '../../../types/acheteur';
import IconeCategorie from './IconeCategorie';
import BoutonInstallerApp from '../../pwa/BoutonInstallerApp';

interface Props {
  ouvert: boolean;
  onFermer: () => void;
  categories: CategorieResumee[];
  chargement: boolean;
  estConnecte: boolean;
}

const EASE = [0.32, 0.72, 0, 1] as const;
const formatNombre = (n: number) => n.toLocaleString('fr-FR');

/**
 * Menu latéral des rayons (inspiré des grandes enseignes) :
 *  - niveau 1 : liste des rayons (catégories racines) ;
 *  - niveau 2 : un clic sur un rayon fait glisser ses sous-catégories,
 *    avec retour « Tous les rayons » et lien « Voir tout le rayon ».
 * Fermeture : croix, clic sur le fond, touche Échap, ou navigation.
 */
export default function TiroirCategories({ ouvert, onFermer, categories, chargement, estConnecte }: Props) {
  const [rayon, setRayon] = useState<CategorieResumee | null>(null);
  const [recherche, setRecherche] = useState('');
  const boutonFermer = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();

  /* Retour au niveau 1 à chaque réouverture (ajustement pendant le rendu) */
  const [etaitOuvert, setEtaitOuvert] = useState(ouvert);
  if (ouvert !== etaitOuvert) {
    setEtaitOuvert(ouvert);
    if (ouvert) setRayon(null);
  }

  /* Focus sur « Fermer » à l'ouverture (clavier, lecteurs d'écran) */
  useEffect(() => {
    if (!ouvert) return;
    const id = requestAnimationFrame(() => boutonFermer.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [ouvert]);

  /* Échap + blocage du défilement de la page */
  useEffect(() => {
    if (!ouvert) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (rayon) setRayon(null);
      else onFermer();
    };
    const debordement = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', surTouche);
    return () => {
      document.body.style.overflow = debordement;
      window.removeEventListener('keydown', surTouche);
    };
  }, [ouvert, rayon, onFermer]);

  const soumettreRecherche = (e: React.FormEvent) => {
    e.preventDefault();
    const terme = recherche.trim();
    if (!terme) return;
    onFermer();
    navigate(`/catalogue?q=${encodeURIComponent(terme)}`);
  };

  /* Sous-catégories garnies d'abord */
  const sousCategories = [...(rayon?.sousCategories ?? [])]
    .sort((a, b) => (b.nombreProduits ?? 0) - (a.nombreProduits ?? 0));

  /* Portail vers <body> : l'en-tête (flou d'arrière-plan) piégerait sinon le
     positionnement « fixed » du tiroir dans sa propre hauteur. */
  return createPortal(
    <AnimatePresence>
      {ouvert && (
        <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Menu des rayons">
          {/* Fond */}
          <motion.div
            className="absolute inset-0 bg-[#011023]/50 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onFermer}
          />

          {/* Tiroir */}
          <motion.aside
            className="absolute inset-y-0 left-0 w-[88vw] max-w-[360px] bg-white shadow-2xl flex flex-col"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: 0.35, ease: EASE }}
          >
            {/* ── En-tête : raccourcis du compte ──────────────────────── */}
            <div className="relative bg-[#011023] text-white px-5 pt-5 pb-4">
              <button
                ref={boutonFermer}
                type="button"
                onClick={onFermer}
                aria-label="Fermer le menu"
                className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FC7701]"
              >
                <X size={20} />
              </button>
              <nav aria-label="Mon espace" className="flex flex-col gap-0.5 pr-10">
                <LienEntete vers={estConnecte ? '/mon-compte' : '/connexion'} icone={<User size={16} />} onClic={onFermer}>
                  {estConnecte ? 'Mon compte' : 'Se connecter'}
                </LienEntete>
                <LienEntete vers="/mes-commandes" icone={<Package size={16} />} onClic={onFermer}>Suivi de commande</LienEntete>
                <LienEntete vers="/favoris" icone={<Heart size={16} />} onClic={onFermer}>Mes favoris</LienEntete>
              </nav>

              {/* Recherche (petits écrans : la barre de l'en-tête y est masquée) */}
              <form onSubmit={soumettreRecherche} className="md:hidden mt-3 flex items-center gap-2 bg-white/10 border border-white/15 rounded-full px-4 py-2 focus-within:border-[#FC7701]/60">
                <Search size={16} className="text-white/50 shrink-0" aria-hidden="true" />
                <input
                  type="search"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder="Rechercher un produit…"
                  aria-label="Rechercher un produit"
                  className="bg-transparent outline-none text-sm text-white placeholder-white/40 w-full"
                />
              </form>
            </div>

            {/* ── Contenu : deux niveaux qui glissent ─────────────────── */}
            <div className="relative flex-1 overflow-hidden">
              <AnimatePresence initial={false} mode="popLayout">
                {rayon ? (
                  <motion.div
                    key={rayon._id}
                    className="absolute inset-0 overflow-y-auto defilement-fin"
                    initial={{ x: '100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '100%' }}
                    transition={{ duration: 0.3, ease: EASE }}
                  >
                    <button
                      type="button"
                      onClick={() => setRayon(null)}
                      className="w-full flex items-center gap-2 px-5 py-3.5 text-sm font-semibold text-[#011023] border-b border-gray-100 hover:bg-gray-50 transition-colors"
                    >
                      <ChevronLeft size={18} className="text-[#FC7701]" aria-hidden="true" />
                      Tous les rayons
                    </button>

                    <div className="px-5 pt-5 pb-3 flex items-center gap-3">
                      <span className="w-11 h-11 rounded-xl bg-[#FFF3E6] text-[#FC7701] flex items-center justify-center shrink-0">
                        <IconeCategorie nom={rayon.nom} size={22} strokeWidth={1.7} />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-lg font-black text-[#011023] leading-tight">{rayon.nom}</h2>
                        {(rayon.nombreProduits ?? 0) > 0 && (
                          <p className="text-xs text-gray-400 tabular-nums">{formatNombre(rayon.nombreProduits ?? 0)} produits</p>
                        )}
                      </div>
                    </div>

                    <div className="px-5 pb-3">
                      <Link
                        to={`/catalogue/categorie/${rayon.slug}`}
                        onClick={onFermer}
                        className="group flex items-center justify-between gap-2 w-full rounded-xl bg-[#011023] hover:bg-[#FC7701] text-white text-sm font-semibold px-4 py-3 transition-colors"
                      >
                        Voir tout le rayon
                        <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
                      </Link>
                    </div>

                    <ul className="pb-6">
                      {sousCategories.map((s) => {
                        const nb = s.nombreProduits ?? 0;
                        return (
                          <li key={s._id}>
                            <Link
                              to={`/catalogue/categorie/${s.slug}`}
                              onClick={onFermer}
                              className="group flex items-center gap-3 px-5 py-2.5 hover:bg-[#FFF7ED] transition-colors"
                            >
                              <span className="w-10 h-10 rounded-full overflow-hidden bg-[#F3F4F8] flex items-center justify-center shrink-0 ring-1 ring-black/[0.04]">
                                {s.image ? (
                                  <img src={s.image} alt="" loading="lazy" className="w-full h-full object-cover" />
                                ) : (
                                  <IconeCategorie nom={s.nom} size={18} strokeWidth={1.6} className="text-[#011023]/60" />
                                )}
                              </span>
                              <span className="flex-1 min-w-0">
                                <span className="block text-sm font-medium text-[#011023] group-hover:text-[#FC7701] truncate transition-colors">{s.nom}</span>
                                <span className="block text-[11px] text-gray-400 tabular-nums">
                                  {nb > 0 ? `${formatNombre(nb)} produit${nb > 1 ? 's' : ''}` : 'Bientôt disponible'}
                                </span>
                              </span>
                              <ChevronRight size={16} className="text-gray-300 group-hover:text-[#FC7701] shrink-0 transition-colors" aria-hidden="true" />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </motion.div>
                ) : (
                  <motion.div
                    key="rayons"
                    className="absolute inset-0 overflow-y-auto defilement-fin"
                    initial={{ x: '-30%', opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: '-30%', opacity: 0 }}
                    transition={{ duration: 0.3, ease: EASE }}
                  >
                    <TitreBloc>Nos rayons</TitreBloc>

                    {chargement ? (
                      <ul aria-busy="true" className="px-5">
                        {Array.from({ length: 8 }).map((_, i) => (
                          <li key={i} className="h-12 flex items-center"><div className="h-4 w-full rounded bg-gray-100 animate-pulse" /></li>
                        ))}
                      </ul>
                    ) : (
                      <ul>
                        {categories.map((c) => {
                          const aDesEnfants = (c.sousCategories?.length ?? 0) > 0;
                          const contenu = (
                            <>
                              <IconeCategorie nom={c.nom} size={19} strokeWidth={1.6} className="text-[#011023]/70 group-hover:text-[#FC7701] shrink-0 transition-colors" />
                              <span className="flex-1 min-w-0 text-sm font-semibold text-[#011023] group-hover:text-[#FC7701] truncate transition-colors">{c.nom}</span>
                              <ChevronRight size={17} className="text-gray-300 group-hover:text-[#FC7701] group-hover:translate-x-0.5 shrink-0 transition-all" aria-hidden="true" />
                            </>
                          );
                          const classe = 'group w-full flex items-center gap-3.5 px-5 h-12 text-left hover:bg-[#FFF7ED] transition-colors focus:outline-none focus-visible:bg-[#FFF7ED]';
                          return (
                            <li key={c._id}>
                              {aDesEnfants ? (
                                <button type="button" onClick={() => setRayon(c)} className={classe} aria-label={`${c.nom} : voir les sous-catégories`}>
                                  {contenu}
                                </button>
                              ) : (
                                <Link to={`/catalogue/categorie/${c.slug}`} onClick={onFermer} className={classe}>
                                  {contenu}
                                </Link>
                              )}
                            </li>
                          );
                        })}
                        <li>
                          <Link
                            to="/catalogue"
                            onClick={onFermer}
                            className="group w-full flex items-center gap-3.5 px-5 h-12 hover:bg-[#FFF7ED] transition-colors"
                          >
                            <LayoutGrid size={19} strokeWidth={1.6} className="text-[#FC7701] shrink-0" aria-hidden="true" />
                            <span className="flex-1 text-sm font-bold text-[#FC7701]">Voir tous les produits</span>
                            <ChevronRight size={17} className="text-[#FC7701] shrink-0" aria-hidden="true" />
                          </Link>
                        </li>
                      </ul>
                    )}

                    <div className="mt-2 border-t border-gray-100 pb-6">
                      <TitreBloc>Découvrez aussi</TitreBloc>
                      <LienSecondaire vers="/promotions" icone={<Flame size={18} className="text-[#FC7701]" />} onClic={onFermer}>Promotions</LienSecondaire>
                      <LienSecondaire vers="/boutiques" icone={<Store size={18} />} onClic={onFermer}>Boutiques</LienSecondaire>
                      <LienSecondaire vers="/devenir-vendeur" icone={<ArrowRight size={18} />} onClic={onFermer}>Vendre sur ZANDOO</LienSecondaire>
                      <div className="px-2">
                        <BoutonInstallerApp theme="clair" />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function TitreBloc({ children }: { children: React.ReactNode }) {
  return <p className="px-5 pt-5 pb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-gray-400">{children}</p>;
}

function LienEntete({ vers, icone, onClic, children }: { vers: string; icone: React.ReactNode; onClic: () => void; children: React.ReactNode }) {
  return (
    <Link to={vers} onClick={onClic} className="flex items-center gap-2.5 py-1.5 text-sm font-medium text-white/85 hover:text-[#FC7701] transition-colors">
      <span className="text-white/60" aria-hidden="true">{icone}</span>
      {children}
    </Link>
  );
}

function LienSecondaire({ vers, icone, onClic, children }: { vers: string; icone: React.ReactNode; onClic: () => void; children: React.ReactNode }) {
  return (
    <Link to={vers} onClick={onClic} className="group flex items-center gap-3.5 px-5 h-11 text-sm font-medium text-[#011023] hover:bg-gray-50 hover:text-[#FC7701] transition-colors">
      <span className="text-[#011023]/60 group-hover:text-[#FC7701] transition-colors" aria-hidden="true">{icone}</span>
      {children}
    </Link>
  );
}
