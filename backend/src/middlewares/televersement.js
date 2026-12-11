import multer from 'multer';
import { limiteurDebit } from './limiteurDebit.js';
import { uploadPhotos as multerPhotos, uploadVideo as multerVideo } from '../config/cloudinary.js';

/**
 * Envoi de photos / vidéos vers Cloudinary (vendeurs et admin).
 *
 * Le stockage Cloudinary est payant : sans limite, un compte pourrait envoyer
 * des fichiers en boucle et faire exploser la facture. Limites par utilisateur :
 *   - photos : 40 envois par heure et 150 par jour (chaque envoi = 10 photos max) ;
 *   - vidéos : 6 par heure et 20 par jour.
 * Les erreurs sont traduites en messages clairs (jamais le détail technique).
 */

const parUtilisateur = (prefixe) => (req) => `${prefixe}:${req.user?._id ?? req.ip}`;
const HEURE = 60 * 60 * 1000;
const JOUR = 24 * HEURE;

const limitesPhotos = [
  limiteurDebit({ max: 40,  fenetreMs: HEURE, cle: parUtilisateur('photos-h'), message: "Vous avez envoyé beaucoup de photos en peu de temps. Réessayez dans une heure." }),
  limiteurDebit({ max: 150, fenetreMs: JOUR,  cle: parUtilisateur('photos-j'), message: "Limite quotidienne d'envoi de photos atteinte. Réessayez demain." }),
];
const limitesVideos = [
  limiteurDebit({ max: 6,  fenetreMs: HEURE, cle: parUtilisateur('videos-h'), message: "Vous avez envoyé beaucoup de vidéos en peu de temps. Réessayez dans une heure." }),
  limiteurDebit({ max: 20, fenetreMs: JOUR,  cle: parUtilisateur('videos-j'), message: "Limite quotidienne d'envoi de vidéos atteinte. Réessayez demain." }),
];

const MESSAGES_MULTER = {
  LIMIT_FILE_SIZE:       'Fichier trop volumineux (photos : 5 Mo maximum, vidéo : 50 Mo maximum).',
  LIMIT_FILE_COUNT:      'Trop de fichiers envoyés en une fois (10 photos maximum).',
  LIMIT_UNEXPECTED_FILE: 'Champ de fichier inattendu.',
};

/** Exécute multer et renvoie une erreur 400 lisible au lieu d'une 500 */
const recevoir = (traitement) => (req, res, next) => {
  traitement(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ success: false, message: MESSAGES_MULTER[err.code] ?? "Le fichier n'a pas pu être reçu." });
    }
    if (/Format non supporté/.test(err.message ?? '')) {
      return res.status(400).json({ success: false, message: err.message });
    }
    /* Refus de Cloudinary (format réel invalide, fichier corrompu) ou panne réseau */
    console.error('Envoi Cloudinary:', err.message ?? err);
    const formatRefuse = /format|invalid image|unsupported/i.test(err.message ?? '');
    return res.status(formatRefuse ? 400 : 502).json({
      success: false,
      message: formatRefuse
        ? "Ce fichier n'est pas une image ou une vidéo valide."
        : "L'envoi du fichier a échoué. Réessayez dans un instant.",
    });
  });
};

/** Middlewares à placer après protect + requireRole */
export const recevoirPhotos = [...limitesPhotos, recevoir(multerPhotos.array('photos', 10))];
export const recevoirVideo  = [...limitesVideos, recevoir(multerVideo.single('video'))];
