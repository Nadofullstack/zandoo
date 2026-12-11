import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { NavigationService } from './services/navigationService';
import { PanierProvider } from './context/PanierContext';
import { FavorisProvider } from './context/FavorisContext';
import { TempsReelProvider } from './context/TempsReelContext';
import { CategoriesProvider } from './context/CategoriesContext';
import { getParametresPublics } from './services/parametresService';
import { definirDeviseCourante } from './utils/montants';
import AccueilPage from './pages/acheteur/AccueilPage';
import CataloguePage from './pages/acheteur/CataloguePage';
import DetailProduitPage from './pages/acheteur/DetailProduitPage';
import MonComptePage from './pages/acheteur/MonComptePage';
import PanierPage from './pages/acheteur/PanierPage';
import MesCommandesAcheteurPage from './pages/acheteur/MesCommandesPage';
import DetailMaCommandePage from './pages/acheteur/DetailMaCommandePage';
import PaiementRetourPage from './pages/acheteur/PaiementRetourPage';
import MesAdressesPage from './pages/acheteur/MesAdressesPage';
import MesFavorisPage from './pages/acheteur/MesFavorisPage';
import PreferencesNotificationsPage from './pages/acheteur/PreferencesNotificationsPage';
import PromotionsAcheteurPage from './pages/acheteur/PromotionsPage';
import BoutiquesPage from './pages/acheteur/BoutiquesPage';
import DetailBoutiquePage from './pages/acheteur/DetailBoutiquePage';
import PageContenuPage from './pages/acheteur/PageContenuPage';
import ContactPage from './pages/acheteur/ContactPage';
import BlogPage from './pages/acheteur/BlogPage';
import ArticleBlogPage from './pages/acheteur/ArticleBlogPage';
import MessagesPage from './pages/acheteur/MessagesPage';
import ParametresComptePage from './pages/acheteur/ParametresComptePage';
import ModerationAvisAdmin from './pages/admin/avis/ModerationAvisAdmin';
import ParametresPlateformeAdmin from './pages/admin/parametres/ParametresPlateformeAdmin';
import MotDePasseOubliePage from './pages/auth/MotDePasseOubliePage';
import ReinitialiserMotDePassePage from './pages/auth/ReinitialiserMotDePassePage';
import VerifierEmailPage from './pages/auth/VerifierEmailPage';
import MessagesVendeurPage from './pages/vendeur/MessagesVendeurPage';
import GardeConnexion from './components/acheteur/GardeConnexion';
import RegisterPage from './pages/auth/RegisterPage';
import LoginPage from './pages/auth/LoginPage';
import TableauDeBordAdmin from './pages/admin/vendeur/TableauDeBordAdmin';
import ListeVendeursAdmin from './pages/admin/vendeur/ListeVendeursAdmin';
import ProfilVendeurAdmin from './pages/admin/vendeur/ProfilVendeurAdmin';
import ListeProduitsAdmin from './pages/admin/produit/ListeProduitsAdmin';
import GestionCategoriesAdmin from './pages/admin/categorie/GestionCategoriesAdmin';
import ListeUtilisateursAdmin from './pages/admin/utilisateur/ListeUtilisateursAdmin';
import ProfilUtilisateurAdmin from './pages/admin/utilisateur/ProfilUtilisateurAdmin';
import ListeCommandesAdmin from './pages/admin/commande/ListeCommandesAdmin';
import DetailCommandeAdmin from './pages/admin/commande/DetailCommandeAdmin';
import ListeReclamationsAdmin from './pages/admin/reclamation/ListeReclamationsAdmin';
import DetailReclamationAdmin from './pages/admin/reclamation/DetailReclamationAdmin';
import ListePublicitesAdmin from './pages/admin/publicite/ListePublicitesAdmin';
import GestionPagesStatiquesAdmin from './pages/admin/contenu/GestionPagesStatiquesAdmin';
import ListeArticlesAdmin from './pages/admin/contenu/ListeArticlesAdmin';
import EditeurArticleAdmin from './pages/admin/contenu/EditeurArticleAdmin';
import ProfilLivreurAdmin from './pages/admin/livreur/ProfilLivreurAdmin';
import ListeLivreursAdmin from './pages/admin/livreur/ListeLivreursAdmin';
import PageDashboard from './pages/admin/PageDashboard';
import TableauDeBordLivreurPage from './pages/livreur/TableauDeBordLivreurPage';
import MesLivraisonsPage from './pages/livreur/MesLivraisonsPage';
import HistoriqueLivraisonsPage from './pages/livreur/HistoriqueLivraisonsPage';
import ProfilLivreurPage from './pages/livreur/ProfilLivreurPage';
import GardeRouteAdmin from './components/admin/layout/GardeRouteAdmin';
import GardeLivreur from './components/admin/livreurs/GardeLivreur';
import GardeVendeur from './components/vendeur/GardeVendeur';
import EcranBienvenue from './components/pwa/EcranBienvenue';
import GardeHorsLigne from './components/pwa/GardeHorsLigne';
import BanniereMiseAJour from './components/pwa/BanniereMiseAJour';
import ActivationPage from './pages/livreur/ActivationPage';
import ChangerMotDePassePage from './pages/livreur/ChangerMotDePassePage';
import CompleterProfilPage from './pages/livreur/CompleterProfilPage';
import DevenirVendeurPage from './pages/vendeur/DevenirVendeurPage';
import TableauDeBordVendeurPage from './pages/vendeur/TableauDeBordVendeurPage';
import BoutiquePage from './pages/vendeur/BoutiquePage';
import MesProduitsPage from './pages/vendeur/MesProduitsPage';
import MesCommandesPage from './pages/vendeur/MesCommandesPage';
import PromotionsPage from './pages/vendeur/PromotionsPage';
import AbonnementPage from './pages/vendeur/AbonnementPage';
import AbonnementRetourPage from './pages/vendeur/AbonnementRetourPage';
import LivraisonPage from './pages/vendeur/LivraisonPage';
import AvisClientsPage from './pages/vendeur/AvisClientsPage';
import MesLivreursPage from './pages/vendeur/livreur/MesLivreursPage';
import ProfilLivreurVendeurPage from './pages/vendeur/livreur/ProfilLivreurVendeurPage';

/**
 * Composant interne monté sous <BrowserRouter> pour injecter
 * la fonction navigate dans NavigationService.
 * Doit rester à l'intérieur du routeur.
 */
function NavigationInjector() {
  const navigate = useNavigate();
  useEffect(() => {
    NavigationService.setNavigate(navigate);
  }, [navigate]);
  return null;
}

/* Devise de la plateforme pour tous les affichages de prix (XOF par défaut en attendant) */
getParametresPublics().then((p) => definirDeviseCourante(p.devise)).catch(() => {});

export default function App() {
  return (
    <BrowserRouter>
      <NavigationInjector />
      {/* Application installable : accueil 1re visite, hors connexion, mises à jour */}
      <EcranBienvenue />
      <GardeHorsLigne />
      <BanniereMiseAJour />
      <PanierProvider>
      <FavorisProvider>
      <TempsReelProvider>
      <CategoriesProvider>
        <Routes>
        {/* ── Acheteur ───────────────────────────────────────────────────────── */}
        <Route path="/"                             element={<AccueilPage />} />
        <Route path="/catalogue"                    element={<CataloguePage />} />
        <Route path="/catalogue/categorie/:slug"    element={<CataloguePage />} />
        <Route path="/produit/:slug"                element={<DetailProduitPage />} />
        <Route path="/promotions"                   element={<PromotionsAcheteurPage />} />
        <Route path="/boutiques"                    element={<BoutiquesPage />} />
        <Route path="/boutique/:slug"               element={<DetailBoutiquePage />} />

        {/* ── Contenus et informations ───────────────────────────────────── */}
        <Route path="/contact"                      element={<ContactPage />} />
        <Route path="/blog"                         element={<BlogPage />} />
        <Route path="/blog/:slug"                   element={<ArticleBlogPage />} />
        <Route path="/pages/:slug"                  element={<PageContenuPage />} />
        <Route path="/a-propos"                     element={<PageContenuPage slugFixe="a-propos" />} />
        <Route path="/cgu"                          element={<PageContenuPage slugFixe="cgu" />} />
        <Route path="/confidentialite"              element={<PageContenuPage slugFixe="confidentialite" />} />

        {/* ── Auth ───────────────────────────────────────────────────────── */}
        <Route path="/inscription" element={<RegisterPage />} />
        <Route path="/connexion"   element={<LoginPage />} />
        <Route path="/mot-de-passe-oublie"                element={<MotDePasseOubliePage />} />
        <Route path="/reinitialiser-mot-de-passe/:token"  element={<ReinitialiserMotDePassePage />} />
        <Route path="/verifier-email/:token"              element={<VerifierEmailPage />} />

        {/* ── Acheteur — pages protégées ─────────────────────────────────── */}
        <Route path="/mon-compte"    element={<MonComptePage />} />
        <Route path="/mes-commandes"     element={<GardeConnexion><MesCommandesAcheteurPage /></GardeConnexion>} />
        <Route path="/mes-commandes/:id" element={<GardeConnexion><DetailMaCommandePage /></GardeConnexion>} />
        <Route path="/paiement/retour/:groupe" element={<GardeConnexion><PaiementRetourPage /></GardeConnexion>} />
        <Route path="/mes-adresses"      element={<GardeConnexion><MesAdressesPage /></GardeConnexion>} />
        <Route path="/favoris"           element={<GardeConnexion><MesFavorisPage /></GardeConnexion>} />
        <Route path="/mon-compte/notifications" element={<GardeConnexion><PreferencesNotificationsPage /></GardeConnexion>} />
        <Route path="/parametres"        element={<GardeConnexion><ParametresComptePage /></GardeConnexion>} />
        <Route path="/messages"          element={<GardeConnexion><MessagesPage /></GardeConnexion>} />
        <Route path="/messages/:id"      element={<GardeConnexion><MessagesPage /></GardeConnexion>} />
        <Route path="/panier"        element={<PanierPage />} />

        {/* ── Vendeur — inscription (public, utilisateur connecté) ───────── */}
        <Route path="/devenir-vendeur" element={<DevenirVendeurPage />} />

        {/* ── Vendeur — espace protégé (JWT + rôle vendeur) ──────────────── */}
        <Route path="/vendeur/tableau-de-bord" element={<GardeVendeur><TableauDeBordVendeurPage /></GardeVendeur>} />
        <Route path="/vendeur/boutique"         element={<GardeVendeur><BoutiquePage /></GardeVendeur>} />
        <Route path="/vendeur/produits"         element={<GardeVendeur><MesProduitsPage /></GardeVendeur>} />
        <Route path="/vendeur/commandes"        element={<GardeVendeur><MesCommandesPage /></GardeVendeur>} />
        <Route path="/vendeur/promotions"       element={<GardeVendeur><PromotionsPage /></GardeVendeur>} />
        <Route path="/vendeur/abonnement"        element={<GardeVendeur><AbonnementPage /></GardeVendeur>} />
        <Route path="/vendeur/abonnement/retour" element={<GardeVendeur><AbonnementRetourPage /></GardeVendeur>} />
        <Route path="/vendeur/livraison"        element={<GardeVendeur><LivraisonPage /></GardeVendeur>} />
        <Route path="/vendeur/avis"             element={<GardeVendeur><AvisClientsPage /></GardeVendeur>} />
        <Route path="/vendeur/messages"         element={<GardeVendeur><MessagesVendeurPage /></GardeVendeur>} />
        <Route path="/vendeur/messages/:id"     element={<GardeVendeur><MessagesVendeurPage /></GardeVendeur>} />
        <Route path="/vendeur/livreurs"         element={<GardeVendeur><MesLivreursPage /></GardeVendeur>} />
        <Route path="/vendeur/livreurs/:id"     element={<GardeVendeur><ProfilLivreurVendeurPage /></GardeVendeur>} />

        {/* ── Livreur — flux d'activation (public, token dans l'URL) ─────── */}
        <Route path="/livreur/activation/:token"                          element={<ActivationPage />} />
        <Route path="/livreur/activation/:token/changer-mot-de-passe"    element={<ChangerMotDePassePage />} />

        {/* ── Livreur — pages protégées (JWT + rôle livreur) ─────────────── */}
        <Route path="/livreur/completer-profil"       element={<GardeLivreur><CompleterProfilPage /></GardeLivreur>} />
        <Route path="/livreur/tableau-de-bord"        element={<GardeLivreur><TableauDeBordLivreurPage /></GardeLivreur>} />
        <Route path="/livreur/mes-livraisons"         element={<GardeLivreur><MesLivraisonsPage /></GardeLivreur>} />
        <Route path="/livreur/historique"             element={<GardeLivreur><HistoriqueLivraisonsPage /></GardeLivreur>} />
        <Route path="/livreur/profil"                 element={<GardeLivreur><ProfilLivreurPage /></GardeLivreur>} />

        {/* ── Admin ──────────────────────────────────────────────────────── */}
        <Route path="/admin" element={<GardeRouteAdmin><TableauDeBordAdmin /></GardeRouteAdmin>} />
        <Route path="/admin/dashboard" element={<GardeRouteAdmin><PageDashboard /></GardeRouteAdmin>} />

        {/* Utilisateurs */}
        <Route path="/admin/utilisateurs"     element={<GardeRouteAdmin><ListeUtilisateursAdmin /></GardeRouteAdmin>} />
        <Route path="/admin/utilisateurs/:id" element={<GardeRouteAdmin><ProfilUtilisateurAdmin /></GardeRouteAdmin>} />

        {/* Vendeurs */}
        <Route path="/admin/vendeurs"         element={<GardeRouteAdmin><ListeVendeursAdmin /></GardeRouteAdmin>} />
        <Route path="/admin/vendeurs/:id"     element={<GardeRouteAdmin><ProfilVendeurAdmin /></GardeRouteAdmin>} />

        {/* Livreurs */}
        <Route path="/admin/livreurs"         element={<GardeRouteAdmin><ListeLivreursAdmin /></GardeRouteAdmin>} />
        <Route path="/admin/livreurs/:id"     element={<GardeRouteAdmin><ProfilLivreurAdmin /></GardeRouteAdmin>} />

        {/* Produits — lecture + modération uniquement */}
        <Route path="/admin/produits" element={<GardeRouteAdmin><ListeProduitsAdmin /></GardeRouteAdmin>} />

        {/* Catégories */}
        <Route path="/admin/categories" element={<GardeRouteAdmin><GestionCategoriesAdmin /></GardeRouteAdmin>} />

        {/* Commandes */}
        <Route path="/admin/commandes"     element={<GardeRouteAdmin><ListeCommandesAdmin /></GardeRouteAdmin>} />
        <Route path="/admin/commandes/:id" element={<GardeRouteAdmin><DetailCommandeAdmin /></GardeRouteAdmin>} />

        {/* Réclamations */}
        <Route path="/admin/reclamations"     element={<GardeRouteAdmin><ListeReclamationsAdmin /></GardeRouteAdmin>} />
        <Route path="/admin/avis"             element={<GardeRouteAdmin><ModerationAvisAdmin /></GardeRouteAdmin>} />
        <Route path="/admin/parametres"       element={<GardeRouteAdmin><ParametresPlateformeAdmin /></GardeRouteAdmin>} />
        <Route path="/admin/reclamations/:id" element={<GardeRouteAdmin><DetailReclamationAdmin /></GardeRouteAdmin>} />

        {/* Publicités */}
        <Route path="/admin/publicites"          element={<GardeRouteAdmin><ListePublicitesAdmin /></GardeRouteAdmin>} />
        {/* Mêmes pages : la liste ouvre le modal de création / modification selon l'URL */}
        <Route path="/admin/publicites/nouvelle" element={<GardeRouteAdmin><ListePublicitesAdmin /></GardeRouteAdmin>} />
        <Route path="/admin/publicites/:id"      element={<GardeRouteAdmin><ListePublicitesAdmin /></GardeRouteAdmin>} />

        {/* Contenu — Pages statiques */}
        <Route path="/admin/pages-statiques" element={<GardeRouteAdmin><GestionPagesStatiquesAdmin /></GardeRouteAdmin>} />

        {/* Contenu — Blog */}
        <Route path="/admin/articles"         element={<GardeRouteAdmin><ListeArticlesAdmin /></GardeRouteAdmin>} />
        {/* Anciennes adresses de l'éditeur : la rédaction se fait désormais dans une fenêtre */}
        <Route path="/admin/articles/nouveau" element={<EditeurArticleAdmin />} />
        <Route path="/admin/articles/:id"     element={<EditeurArticleAdmin />} />

        {/* ── Défaut ─────────────────────────────────────────────────────── */}
        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </CategoriesProvider>
      </TempsReelProvider>
      </FavorisProvider>
      </PanierProvider>
    </BrowserRouter>
  );
}
