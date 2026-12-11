import { Router } from 'express';
import {
  getCategories,
  getCategoriesPlates,
  getCategorieParId,
  modifierCategorie,
  supprimerCategorie,
} from '../../controllers/admin/AdminCategorieControleur.js';
import { protect, requireRole } from '../../middlewares/authentification.js';

const routeur = Router();

routeur.use(protect, requireRole('admin'));

/* Les vendeurs créent les catégories ; l'admin consulte et modère */
routeur.get('/liste-plate', getCategoriesPlates);
routeur.get('/',            getCategories);
routeur.get('/:id',         getCategorieParId);
routeur.patch('/:id',       modifierCategorie);
routeur.delete('/:id',      supprimerCategorie);

export default routeur;
