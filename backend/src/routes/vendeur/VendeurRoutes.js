import { Router } from 'express';
import { validationResult } from 'express-validator';
import {
  soumettreInscription,
  getStatutInscription,
} from '../../controllers/vendeur/VendeurInscriptionControleur.js';
import {
  getBoutique,
  mettreAJourBoutique,
} from '../../controllers/vendeur/VendeurBoutiqueControleur.js';
import {
  getPolitiqueLivraison,
  mettreAJourPolitiqueLivraison,
} from '../../controllers/vendeur/VendeurLivraisonControleur.js';
import { getAvisBoutique, repondreAvis } from '../../controllers/vendeur/VendeurAvisControleur.js';
import {
  getMesProduits,
  getStatistiquesProduits,
  creerProduit,
  getProduitParId,
  modifierProduit,
  supprimerProduit,
  mettreAJourStock,
  modifierStatutProduit,
} from '../../controllers/vendeur/VendeurProduitControleur.js';
import {
  getMesCommandes,
  getCommandeParId,
  marquerCommande,
  getStatistiquesCommandes,
  annulerCommande,
} from '../../controllers/vendeur/VendeurCommandeControleur.js';
import {
  getMesPromotions,
  gererPromotion,
} from '../../controllers/vendeur/VendeurPromotionControleur.js';
import {
  getTableauDeBord,
  getStatistiquesVentes,
} from '../../controllers/vendeur/VendeurTableauDeBordControleur.js';
import {
  getMonAbonnement,
  demarrerPaiement as demarrerPaiementAbonnement,
  verifierPaiement as verifierPaiementAbonnement,
  modifierVisibiliteProduit,
} from '../../controllers/vendeur/VendeurAbonnementControleur.js';
import { getCategoriesPlates, creerCategorie } from '../../controllers/vendeur/VendeurCategorieControleur.js';
import { protect, requireRole } from '../../middlewares/authentification.js';
import { limiteurDebit } from '../../middlewares/limiteurDebit.js';
import { recevoirPhotos, recevoirVideo } from '../../middlewares/televersement.js';
import { uploadPhotos as uploadPhotosCtrl, uploadVideo as uploadVideoCtrl } from '../../controllers/admin/AdminCloudinaryControleur.js';
import {
  validerFiltresCommandesVendeur,
  validerChangementStatutVendeur,
  validerIdCommande,
} from '../../validators/commandeValidators.js';

const routeur = Router();

/* ── Middleware de gestion des erreurs de validation ─────────────────────── */
const gererErreurs = (req, res, next) => {
  const erreurs = validationResult(req);
  if (!erreurs.isEmpty()) {
    return res.status(422).json({ success: false, errors: erreurs.array() });
  }
  next();
};

/* ── Routes accessibles à tout utilisateur connecté ─────────────────────── */
routeur.post('/inscription',       protect, soumettreInscription);
routeur.get('/statut-inscription', protect, getStatutInscription);

/* ── Routes protégées (JWT + rôle vendeur) ───────────────────────────────── */
const auth = [protect, requireRole('vendeur')];

/* Tableau de bord */
routeur.get('/tableau-de-bord',                     ...auth, getTableauDeBord);
routeur.get('/tableau-de-bord/statistiques-ventes', ...auth, getStatistiquesVentes);

/* Boutique */
routeur.get('/boutique',   ...auth, getBoutique);
routeur.patch('/boutique', ...auth, mettreAJourBoutique);

/* ── Livraison (tarifs par zone, retrait en boutique) ─────────────────────── */
routeur.get('/livraison', ...auth, getPolitiqueLivraison);
routeur.put('/livraison', ...auth, mettreAJourPolitiqueLivraison);

/* ── Avis clients (lecture + réponse publique) ────────────────────────────── */
routeur.get('/avis',               ...auth, getAvisBoutique);
routeur.patch('/avis/:id/reponse', ...auth, repondreAvis);

/* Produits */
routeur.get('/produits/statistiques',  ...auth, getStatistiquesProduits);
routeur.get('/produits',               ...auth, getMesProduits);
routeur.post('/produits',              ...auth, creerProduit);
routeur.get('/produits/:id',           ...auth, getProduitParId);
routeur.put('/produits/:id',           ...auth, modifierProduit);
routeur.delete('/produits/:id',        ...auth, supprimerProduit);
routeur.patch('/produits/:id/stock',   ...auth, mettreAJourStock);
routeur.patch('/produits/:id/statut',  ...auth, modifierStatutProduit);
routeur.patch('/produits/:id/visibilite', ...auth, modifierVisibiliteProduit);

/* Abonnement (formule, quota de produits, paiement FedaPay) */
routeur.get('/abonnement',                                   ...auth, getMonAbonnement);
routeur.post('/abonnement/paiement',                         ...auth, demarrerPaiementAbonnement);
routeur.post('/abonnement/paiement/:transactionId/verifier', ...auth, verifierPaiementAbonnement);

/* Commandes — statistiques doit être AVANT /:id pour éviter le conflit de route */
routeur.get('/commandes/statistiques',
  ...auth,
  getStatistiquesCommandes
);
routeur.get('/commandes',
  ...auth,
  validerFiltresCommandesVendeur,
  gererErreurs,
  getMesCommandes
);
routeur.get('/commandes/:id',
  ...auth,
  validerIdCommande,
  gererErreurs,
  getCommandeParId
);
routeur.patch('/commandes/:id/statut',
  ...auth,
  validerChangementStatutVendeur,
  gererErreurs,
  marquerCommande
);
routeur.patch('/commandes/:id/annuler',
  ...auth,
  validerIdCommande,
  gererErreurs,
  annulerCommande
);

/* Promotions */
routeur.get('/promotions',             ...auth, getMesPromotions);
routeur.patch('/promotions/:produitId',...auth, gererPromotion);

/* Envoi de photos et vidéos (limité par vendeur : le stockage Cloudinary est payant) */
routeur.post('/upload/photos', ...auth, ...recevoirPhotos, uploadPhotosCtrl);
routeur.post('/upload/video',  ...auth, ...recevoirVideo,  uploadVideoCtrl);

/* Catégories */
routeur.get('/categories',  ...auth, getCategoriesPlates);
/* Anti-spam : 10 nouvelles catégories par heure et par vendeur */
const limiteCreationCategorie = limiteurDebit({
  max: 10, fenetreMs: 60 * 60 * 1000, cle: (req) => `cat:${req.user._id}`,
  message: 'Vous avez créé beaucoup de catégories. Réessayez plus tard.',
});
routeur.post('/categories', ...auth, limiteCreationCategorie, creerCategorie);

export default routeur;
