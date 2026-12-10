import { createServer } from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import connectDB from './src/config/db.js';
import env from './src/config/env.js';
import { initialiserTempsReel } from './src/realtime/socket.js';
import routesAuth             from './src/routes/AuthRoutes.js';
import routesMessagerie       from './src/routes/MessagerieRoutes.js';
import routesNotifications    from './src/routes/NotificationRoutes.js';
import routesAdminVendeur     from './src/routes/admin/AdminVendeurRoutes.js';
import routesAdminProduit     from './src/routes/admin/AdminProduitRoutes.js';
import routesAdminCategorie   from './src/routes/admin/AdminCategorieRoutes.js';
import routesAdminUtilisateur from './src/routes/admin/AdminUtilisateurRoutes.js';
import routesAdminCommande    from './src/routes/admin/AdminCommandeRoutes.js';
import routesAdminReclamation from './src/routes/admin/AdminReclamationRoutes.js';
import routesAdminPublicite   from './src/routes/admin/AdminPubliciteRoutes.js';
import routesAdminPageStatique from './src/routes/admin/AdminPageStatiqueRoutes.js';
import routesAdminArticle     from './src/routes/admin/AdminArticleRoutes.js';
import routesAdminLivreur     from './src/routes/admin/AdminLivreurRoutes.js';
import routesAdminUpload      from './src/routes/admin/AdminCloudinaryRoutes.js';
import routesAdminDashboard   from './src/routes/admin/AdminDashboardRoutes.js';
import routesAdminAvis       from './src/routes/admin/AdminAvisRoutes.js';
import routesAdminParametres from './src/routes/admin/AdminParametresRoutes.js';
import { getParametresPublicsControleur } from './src/controllers/admin/AdminParametresControleur.js';
import { webhookFedapay } from './src/controllers/acheteur/CheckoutControleur.js';
import routesVendeur          from './src/routes/vendeur/VendeurRoutes.js';
import routesVendeurLivreur   from './src/routes/vendeur/VendeurLivreurRoutes.js';
import routesLivreur          from './src/routes/LivreurRoutes.js';
import routesAcheteurAccueil  from './src/routes/acheteur/AcheteurAccueilRoutes.js';
import routesAcheteurCatalogue from './src/routes/acheteur/AcheteurCatalogueRoutes.js';
import routesAcheteurCommande from './src/routes/acheteur/AcheteurCommandeRoutes.js';
import routesAcheteurPanier   from './src/routes/acheteur/AcheteurPanierRoutes.js';
import routesAcheteurAdresse  from './src/routes/acheteur/AcheteurAdresseRoutes.js';
import routesAcheteurFavori   from './src/routes/acheteur/AcheteurFavoriRoutes.js';
import routesAcheteurAvis     from './src/routes/acheteur/AcheteurAvisRoutes.js';
import routesAcheteurPublicite from './src/routes/acheteur/AcheteurPubliciteRoutes.js';
import routesAcheteurBoutique  from './src/routes/acheteur/AcheteurBoutiqueRoutes.js';
import routesAcheteurContenu   from './src/routes/acheteur/AcheteurContenuRoutes.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Connect to MongoDB
connectDB();

// ── Sécurité ─────────────────────────────────────────────────────────────────
/* Adresse réelle du visiteur derrière un proxy (TRUST_PROXY = nombre de proxys) */
app.set('trust proxy', env.server.trustProxy);

/* En-têtes de sécurité HTTP (HSTS, nosniff, frameguard, masquage de X-Powered-By…) */
app.use(helmet());

// ── Middlewares ──────────────────────────────────────────────────────────────
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);
/* Fiches produit (description jusqu'à 10 000 caractères + combinaisons) : limite
   plus large, réservée aux routes produits authentifiées. Doit précéder le parseur global. */
app.use(['/api/vendeur/produits', '/api/admin/produits'], express.json({ limit: '200kb' }));
/* Événements FedaPay : contiennent l'objet transaction complet */
app.use('/api/paiements/fedapay/webhook', express.json({ limit: '100kb' }));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));
app.use(cookieParser());

// ── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth',                 routesAuth);
app.use('/api/messagerie',           routesMessagerie);
app.use('/api/notifications',        routesNotifications);
app.use('/api/admin/vendeurs',       routesAdminVendeur);
app.use('/api/admin/produits',       routesAdminProduit);
app.use('/api/admin/categories',     routesAdminCategorie);
app.use('/api/admin/utilisateurs',   routesAdminUtilisateur);
app.use('/api/admin/commandes',      routesAdminCommande);
app.use('/api/admin/reclamations',   routesAdminReclamation);
app.use('/api/admin/publicites',     routesAdminPublicite);
app.use('/api/admin/pages-statiques',routesAdminPageStatique);
app.use('/api/admin/articles',       routesAdminArticle);
app.use('/api/admin/livreurs',         routesAdminLivreur);
app.use('/api/admin/upload',         routesAdminUpload);
app.use('/api/admin/dashboard',      routesAdminDashboard);
app.use('/api/admin/avis',           routesAdminAvis);
app.use('/api/admin/parametres',     routesAdminParametres);
app.get('/api/parametres',           getParametresPublicsControleur); // public : devise, pays actifs
app.post('/api/paiements/fedapay/webhook', webhookFedapay);          // public : appelé par FedaPay
app.use('/api/vendeur',              routesVendeur);
app.use('/api/vendeur/livreurs',     routesVendeurLivreur);
app.use('/api/livreur',              routesLivreur);
app.use('/api/acheteur/accueil',    routesAcheteurAccueil);
app.use('/api/acheteur/produits',   routesAcheteurCatalogue);
app.use('/api/acheteur/panier',     routesAcheteurPanier);
app.use('/api/acheteur/adresses',   routesAcheteurAdresse);
app.use('/api/acheteur/favoris',    routesAcheteurFavori);
app.use('/api/acheteur/avis',       routesAcheteurAvis);
app.use('/api/acheteur/publicites', routesAcheteurPublicite);
app.use('/api/acheteur/boutiques',  routesAcheteurBoutique);
app.use('/api/acheteur',            routesAcheteurContenu);
app.use('/api/acheteur',            routesAcheteurCommande);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ success: true, message: 'ZANDOO API is running 🚀' });
});

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route non trouvée' });
});

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('Erreur non gérée:', err);
  res.status(500).json({ success: false, message: 'Erreur serveur interne' });
});

/* Serveur HTTP partagé entre l'API Express et le temps réel (Socket.IO) */
const serveur = createServer(app);
initialiserTempsReel(serveur);

serveur.listen(PORT, () => {
  console.log(`🚀 Serveur démarré sur le port ${PORT} (API + temps réel)`);
});
