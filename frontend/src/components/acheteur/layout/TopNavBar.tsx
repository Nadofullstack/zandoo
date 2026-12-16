import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Search, ShoppingCart, User, Menu, Heart, Flame, MessagesSquare, Store } from 'lucide-react';
import logozandoo from '../../../assets/logozandoo.png';
import { lireSession, rafraichirSession } from '../../../services/auth/authService';
import { useNombreArticlesPanier } from '../../../context/PanierContext';
import { useFavoris } from '../../../context/FavorisContext';
import { useTempsReel } from '../../../context/TempsReelContext';
import ClocheNotifications from '../../notifications/ClocheNotifications';
import { useCategories } from '../../../context/CategoriesContext';
import TiroirCategories from '../categories/TiroirCategories';

/** Rayons affichés en raccourci sous l'en-tête (les plus fournis) */
const NB_RAYONS_RACCOURCIS = 8;

const CLASSE_PASTILLE =
  'shrink-0 inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FC7701]/60';
const pastille = (actif: boolean) =>
  `${CLASSE_PASTILLE} ${actif ? 'bg-white text-[#011023]' : 'bg-white/10 text-white/85 hover:bg-white/20 hover:text-white'}`;

export default function TopNavBar() {
  const [recherche, setRecherche]     = useState('');
  const [scrolled,  setScrolled]      = useState(false);
  const [tiroirOuvert, setTiroirOuvert] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [utilisateur, setUtilisateur] = useState(lireSession);
  const estConnecte = !!utilisateur;
  const nombreArticles = useNombreArticlesPanier();
  const { nombre: nombreFavoris } = useFavoris();
  const { messagesNonLus } = useTempsReel();
  /* Les raccourcis de rayons sont visibles sur toutes les pages : chargement immédiat (mis en cache) */
  const { categories, chargement } = useCategories(true);

  const rayonsRaccourcis = useMemo(
    () => [...categories]
      .filter((c) => (c.nombreProduits ?? 0) > 0)
      .sort((a, b) => (b.nombreProduits ?? 0) - (a.nombreProduits ?? 0))
      .slice(0, NB_RAYONS_RACCOURCIS),
    [categories],
  );

  /* Rafraîchir la session au montage */
  useEffect(() => {
    if (lireSession()) {
      rafraichirSession().then((u) => { if (u) setUtilisateur(u); });
    }
  }, []);

  /* Scroll effect */
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  /* Fermeture du menu si l'URL change (bouton retour du navigateur…) */
  const [dernierChemin, setDernierChemin] = useState(pathname);
  if (pathname !== dernierChemin) {
    setDernierChemin(pathname);
    if (tiroirOuvert) setTiroirOuvert(false);
  }

  const fermerTiroir = useCallback(() => setTiroirOuvert(false), []);

  const soumettreRecherche = (e: React.FormEvent) => {
    e.preventDefault();
    const terme = recherche.trim();
    if (terme) navigate(`/catalogue?q=${encodeURIComponent(terme)}`);
  };

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'bg-[#011023]/95 backdrop-blur-md shadow-lg shadow-black/20'
          : 'bg-[#011023]'
      }`}
    >
      {/* ── Ligne principale ──────────────────────────────── */}
      <div className={`max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-10 flex items-center gap-2 sm:gap-4 transition-all duration-300 ${scrolled ? 'py-2' : 'py-3'}`}>

        {/* Menu des rayons */}
        <button
          type="button"
          onClick={() => setTiroirOuvert(true)}
          aria-haspopup="dialog"
          aria-expanded={tiroirOuvert}
          className="shrink-0 inline-flex items-center gap-2 h-9 px-2.5 sm:px-3.5 rounded-full border border-white/25 text-sm font-semibold text-white hover:bg-white hover:text-[#011023] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FC7701]"
        >
          <Menu size={18} aria-hidden="true" />
          <span className="hidden sm:inline">Menu</span>
        </button>

        {/* Logo */}
        <Link to="/" className="flex items-center shrink-0">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center text-white font-black text-lg leading-none">
            <img src={logozandoo} alt="ZanDoo" />
          </div>
          <span className="hidden sm:block font-black text-white text-xl tracking-tight">
            AN<span className="text-[#FC7701]">DOO</span>
          </span>
        </Link>

        {/* Recherche (tablette et ordinateur) */}
        <form
          onSubmit={soumettreRecherche}
          role="search"
          className="hidden md:flex flex-1 max-w-2xl mx-auto items-center bg-white rounded-full pl-5 pr-1 h-11 gap-2 shadow-sm focus-within:ring-2 focus-within:ring-[#FC7701]/60 transition-shadow"
        >
          <input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Qu'est-ce qui vous ferait plaisir ?"
            aria-label="Rechercher un produit"
            className="bg-transparent border-none outline-none text-sm text-[#011023] placeholder-gray-400 w-full"
          />
          <button
            type="submit"
            aria-label="Lancer la recherche"
            className="shrink-0 w-9 h-9 rounded-full bg-[#FC7701] hover:bg-[#e06900] text-white flex items-center justify-center transition-colors"
          >
            <Search size={17} />
          </button>
        </form>

        {/* Icônes droite */}
        <div className="flex items-center gap-1 sm:gap-2 ml-auto md:ml-0">

          {/* Recherche mobile : ouvre le menu, qui contient la barre de recherche */}
          <button
            type="button"
            onClick={() => setTiroirOuvert(true)}
            className="md:hidden w-9 h-9 flex items-center justify-center rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-all"
            aria-label="Rechercher"
          >
            <Search size={18} />
          </button>

          {/* Profil (connecté) ou connexion */}
          {estConnecte ? (
            <Link
              to="/mon-compte"
              className="hidden sm:flex w-9 h-9 items-center justify-center rounded-full bg-[#FC7701] hover:bg-[#e06900] transition-all"
              aria-label="Mon profil"
            >
              <User size={18} className="text-white" />
            </Link>
          ) : (
            <Link
              to="/connexion"
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium text-white/80 hover:text-white hover:bg-white/10 transition-all"
            >
              <User size={18} />
              <span className="hidden lg:block">Se connecter</span>
            </Link>
          )}

          {/* Messages + notifications (connecté) */}
          {estConnecte && (
            <>
              <Link
                to="/messages"
                className="relative flex w-9 h-9 items-center justify-center rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-all"
                aria-label={`Messages${messagesNonLus.acheteur > 0 ? ` — ${messagesNonLus.acheteur} non lu${messagesNonLus.acheteur > 1 ? 's' : ''}` : ''}`}
              >
                <MessagesSquare size={20} />
                {messagesNonLus.acheteur > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-[#FC7701] rounded-full text-[10px] font-bold text-white flex items-center justify-center px-1">
                    {messagesNonLus.acheteur > 99 ? '99+' : messagesNonLus.acheteur}
                  </span>
                )}
              </Link>
              <ClocheNotifications theme="sombre" />
            </>
          )}

          {/* Favoris (connecté) */}
          {estConnecte && (
            <Link
              to="/favoris"
              className="relative hidden sm:flex w-9 h-9 items-center justify-center rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-all"
              aria-label={`Mes favoris${nombreFavoris > 0 ? ` — ${nombreFavoris}` : ''}`}
            >
              <Heart size={20} />
              {nombreFavoris > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-red-500 rounded-full text-[10px] font-bold text-white flex items-center justify-center px-1">
                  {nombreFavoris > 99 ? '99+' : nombreFavoris}
                </span>
              )}
            </Link>
          )}

          {/* Panier */}
          <Link
            to="/panier"
            className="relative w-9 h-9 flex items-center justify-center rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-all"
            aria-label={`Panier${nombreArticles > 0 ? ` — ${nombreArticles} article${nombreArticles > 1 ? 's' : ''}` : ''}`}
          >
            <ShoppingCart size={20} />
            {nombreArticles > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-[#FC7701] rounded-full text-[10px] font-bold text-white flex items-center justify-center px-1">
                {nombreArticles > 99 ? '99+' : nombreArticles}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* ── Raccourcis : promotions + rayons principaux ───── */}
      <nav aria-label="Rayons principaux" className="border-t border-white/10">
        <ul className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-10 py-2 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <li className="shrink-0">
            <NavLink to="/promotions" className={({ isActive }) => pastille(isActive)}>
              <Flame size={14} className="text-[#FC7701]" aria-hidden="true" />
              Promos
            </NavLink>
          </li>

          {chargement
            ? Array.from({ length: 6 }).map((_, i) => (
                <li key={i} className="shrink-0 h-8 w-24 rounded-full bg-white/10 animate-pulse" aria-hidden="true" />
              ))
            : rayonsRaccourcis.map((c) => {
                const chemin = `/catalogue/categorie/${c.slug}`;
                return (
                  <li key={c._id} className="shrink-0">
                    <Link to={chemin} className={pastille(pathname === chemin)}>{c.nom}</Link>
                  </li>
                );
              })}

          <li className="shrink-0">
            <NavLink to="/boutiques" className={({ isActive }) => pastille(isActive)}>
              <Store size={14} aria-hidden="true" />
              Boutiques
            </NavLink>
          </li>
        </ul>
      </nav>

      <TiroirCategories
        ouvert={tiroirOuvert}
        onFermer={fermerTiroir}
        categories={categories}
        chargement={chargement}
        estConnecte={estConnecte}
      />
    </header>
  );
}
