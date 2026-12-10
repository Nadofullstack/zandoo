import { Router } from 'express';
import {
  getProduits,
  getProduitParSlug,
  getCategories,
  getProduitsParCategorie,
  getFiltresCatalogue,
  rechercherProduits,
} from '../../controllers/acheteur/CatalogueControleur.js';
import { getAvisProduit } from '../../controllers/acheteur/AvisControleur.js';
import { getPromotions } from '../../controllers/acheteur/AccueilControleur.js';
import validate from '../../middlewares/validate.js';
import { limiteurDebit } from '../../middlewares/limiteurDebit.js';
import {
  validerListeProduits,
  validerRecherche,
  validerProduitsCategorie,
} from '../../validators/catalogueValidators.js';

const routeur = Router();

/**
 * Limite anti-abus des routes de recherche (requêtes coûteuses en base) :
 * 120 requêtes / minute / IP, largement au-dessus d'un usage humain.
 */
const limiteRecherche = limiteurDebit({
  max: 120,
  fenetreMs: 60 * 1000,
  message: 'Trop de recherches. Patientez quelques secondes.',
});

/* Routes publiques — aucune authentification requise */
routeur.get('/',                              limiteRecherche, validerListeProduits, validate, getProduits);
routeur.get('/recherche',                     limiteRecherche, validerRecherche, validate, rechercherProduits);
routeur.get('/filtres',                       getFiltresCatalogue);                 // avant /:slug
routeur.get('/categories',                    getCategories);
routeur.get('/categories/:slug/produits',     limiteRecherche, validerProduitsCategorie, validate, getProduitsParCategorie);
routeur.get('/promotions',                    getPromotions);   // avant /:slug
routeur.get('/:produitId/avis',               getAvisProduit);
routeur.get('/:slug',                         getProduitParSlug);

export default routeur;
