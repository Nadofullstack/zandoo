import { Router } from 'express';
import { protect, requireRole } from '../../middlewares/authentification.js';
import {
  getParametresAdmin,
  modifierParametresAdmin,
} from '../../controllers/admin/AdminParametresControleur.js';

const routeur = Router();

routeur.use(protect, requireRole('admin'));

/* /api/admin/parametres — devise, pays actifs, modules financiers, commission */
routeur.get('/', getParametresAdmin);
routeur.put('/', modifierParametresAdmin);

export default routeur;
