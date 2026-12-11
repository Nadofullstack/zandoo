import { Router } from 'express';
import { enregistrerImpressions, enregistrerClic } from '../../controllers/acheteur/PubliciteSuiviControleur.js';
import { limiteurDebit } from '../../middlewares/limiteurDebit.js';

const routeur = Router();

/* Mesure d'audience : un navigateur normal envoie quelques requêtes par page.
   Au-delà, c'est un script : on refuse (le site n'en tient pas compte). */
const limiteImpressions = limiteurDebit({ max: 60, fenetreMs: 10 * 60 * 1000 });
const limiteClics       = limiteurDebit({ max: 30, fenetreMs: 10 * 60 * 1000 });

/* /api/acheteur/publicites — mesure d'audience des campagnes (public) */
routeur.post('/impressions', limiteImpressions, enregistrerImpressions);
routeur.post('/:id/clic',    limiteClics,       enregistrerClic);

export default routeur;
