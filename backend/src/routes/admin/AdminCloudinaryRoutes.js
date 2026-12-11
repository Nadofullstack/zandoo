import { Router } from 'express';
import { protect, requireRole } from '../../middlewares/authentification.js';
import { uploadPhotos as uploadPhotosCtrl, uploadVideo as uploadVideoCtrl } from '../../controllers/admin/AdminCloudinaryControleur.js';
import { recevoirPhotos, recevoirVideo } from '../../middlewares/televersement.js';

const routeur = Router();

routeur.use(protect, requireRole('admin'));

/** POST /api/admin/upload/photos — champ multipart "photos" (tableau, max 10) */
routeur.post('/photos', ...recevoirPhotos, uploadPhotosCtrl);

/** POST /api/admin/upload/video — champ multipart "video" (fichier unique) */
routeur.post('/video', ...recevoirVideo, uploadVideoCtrl);

export default routeur;
