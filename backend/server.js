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
import { getConfigHorsLigneControleur, getParametresPublicsControleur } from './src/controllers/admin/AdminParametresControleur.js';
import { webhookFedapay } from './src/controllers/acheteur/CheckoutControleur.js';
import { verifierSignatureFedapay } from './src/middlewares/signatureFedapay.js';
import { limiteurDebit } from './src/middlewares/limiteurDebit.js';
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
import { demarrerTacheAbonnements } from './src/services/abonnementVendeurService.js';
import { demarrerTacheExpirationCommandes } from './src/services/expirationCommandesService.js';
import { demarrerMaintienEveil } from './src/services/maintienEveilService.js';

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
/* Articles du blog et pages statiques (CGU, FAQ…) : textes longs, routes réservées à l'admin */
app.use(['/api/admin/articles', '/api/admin/pages-statiques'], express.json({ limit: '300kb' }));
/* Événements FedaPay : contiennent l'objet transaction complet. Le corps brut est
   conservé pour vérifier la signature (calculée sur les octets exacts reçus). */
app.use('/api/paiements/fedapay/webhook', express.json({
  limit: '100kb',
  verify: (req, _res, tampon) => { req.corpsBrut = tampon; },
}));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));
app.use(cookieParser());

/* ── Protection CSRF par contrôle d'origine ───────────────────────────────────
   Indispensable quand le cookie de session est en SameSite=None (front et API sur
   des domaines différents) : le navigateur l'enverrait sinon avec un formulaire
   posté depuis n'importe quel site. Toute requête d'écriture portant un en-tête
   Origin doit venir du front (CLIENT_URL). Sans Origin (FedaPay, outils serveur) :
   pas de cookie de navigateur en jeu, la requête passe. */
const ORIGINE_FRONT = (env.server.clientUrl || 'http://localhost:5173').replace(/\/$/, '');
const METHODES_LECTURE = new Set(['GET', 'HEAD', 'OPTIONS']);
app.use((req, res, next) => {
  const origine = req.get('origin');
  if (METHODES_LECTURE.has(req.method) || !origine || origine === ORIGINE_FRONT) return next();
  return res.status(403).json({ success: false, message: 'Origine de la requête non autorisée.' });
});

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
app.get('/api/parametres/hors-ligne', getConfigHorsLigneControleur);  // public : quota hors ligne de l'application (PWA)
app.post('/api/paiements/fedapay/webhook',                           // public : appelé par FedaPay
  limiteurDebit({ max: 120, fenetreMs: 60 * 1000 }),
  verifierSignatureFedapay,
  webhookFedapay);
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
/* Erreurs provoquées par la requête elle-même (corps trop gros, JSON mal formé…) :
   réponse 4xx avec un message utile, pas une fausse « erreur serveur ». */
const MESSAGES_ERREURS_REQUETE = {
  'entity.too.large':       { statut: 413, message: 'Contenu trop volumineux. Réduisez la taille du texte ou du nombre d\'éléments envoyés.' },
  'entity.parse.failed':    { statut: 400, message: 'Données envoyées illisibles (format JSON invalide).' },
  'encoding.unsupported':   { statut: 415, message: 'Encodage des données non pris en charge.' },
  'request.aborted':        { statut: 400, message: 'Requête interrompue.' },
};

app.use((err, req, res, _next) => {
  const connue = MESSAGES_ERREURS_REQUETE[err?.type];
  if (connue) {
    return res.status(connue.statut).json({ success: false, message: connue.message });
  }
  const statut = Number(err?.status ?? err?.statusCode);
  if (statut >= 400 && statut < 500) {
    return res.status(statut).json({ success: false, message: 'Requête invalide.' });
  }
  console.error(`Erreur non gérée [${req.method} ${req.originalUrl}]:`, err);
  return res.status(500).json({ success: false, message: 'Erreur serveur interne' });
});

/* Serveur HTTP partagé entre l'API Express et le temps réel (Socket.IO) */
const serveur = createServer(app);
initialiserTempsReel(serveur);

serveur.listen(PORT, () => {
  console.log(`🚀 Serveur démarré sur le port ${PORT} (API + temps réel)`);
});

/* Abonnements vendeurs : rappels d'échéance et retour à la formule gratuite (toutes les heures) */
demarrerTacheAbonnements();

/* Commandes payables en ligne impayées après 24 h : annulées, stock libéré (toutes les 15 min) */
demarrerTacheExpirationCommandes();

/* Plan gratuit Render : empêche la mise en veille après 15 min d'inactivité */
demarrerMaintienEveil();
