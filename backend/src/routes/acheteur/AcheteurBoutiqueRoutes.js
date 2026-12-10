import { Router } from 'express';
import { protect } from '../../middlewares/authentification.js';
import { limiteurDebit } from '../../middlewares/limiteurDebit.js';
import {
  getBoutiques,
  getBoutique,
  getProduitsBoutique,
  getAvisBoutiquePublic,
} from '../../controllers/acheteur/BoutiqueControleur.js';
import {
  getAbonnement,
  suivreBoutique,
  nePlusSuivre,
  getBoutiquesSuivies,
} from '../../controllers/acheteur/AbonnementControleur.js';

const routeur = Router();

/* Suivre / ne plus suivre : limité pour éviter les clics automatisés en boucle */
const limiteAbonnement = limiteurDebit({
  max: 60,
  fenetreMs: 60 * 1000,
  message: 'Trop d’actions en peu de temps. Réessayez dans une minute.',
});

/* /api/acheteur/boutiques — pages publiques des boutiques (aucune authentification) */
routeur.get('/',               getBoutiques);
routeur.get('/suivies',        protect, getBoutiquesSuivies);   // avant /:slug
routeur.get('/:slug',          getBoutique);
routeur.get('/:slug/produits', getProduitsBoutique);
routeur.get('/:slug/avis',     getAvisBoutiquePublic);

/* Abonnement (utilisateur connecté) */
routeur.get('/:slug/abonnement',    protect, getAbonnement);
routeur.post('/:slug/abonnement',   protect, limiteAbonnement, suivreBoutique);
routeur.delete('/:slug/abonnement', protect, limiteAbonnement, nePlusSuivre);

export default routeur;
