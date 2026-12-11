import multer from 'multer';
import {
  MAX_PIECES_PAR_MESSAGE,
  TAILLE_MAX_FICHIER,
  LIBELLE_FORMATS,
  extensionAcceptee,
} from '../services/piecesJointesService.js';

/**
 * Réception des pièces jointes d'un message (champ « fichiers »).
 *
 * Stockage en mémoire, volontairement : le contenu réel doit être vérifié
 * (signature binaire) AVANT tout envoi vers Cloudinary. Plafonds stricts pour
 * borner la mémoire : 4 fichiers × 10 Mo, champs texte limités.
 * Les requêtes JSON (message texte seul) traversent ce middleware sans effet.
 */
const recepteur = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8', // noms de fichier accentués (« reçu.pdf »)
  limits: {
    fileSize:  TAILLE_MAX_FICHIER,
    files:     MAX_PIECES_PAR_MESSAGE,
    fields:    6,
    fieldSize: 16 * 1024, // texte de 2000 caractères, même entièrement en émojis
    parts:     MAX_PIECES_PAR_MESSAGE + 6,
    headerPairs: 50,
  },
  fileFilter: (_req, fichier, cb) => {
    if (extensionAcceptee(fichier.originalname)) return cb(null, true);
    const erreur = new Error(`« ${String(fichier.originalname).slice(0, 60)} » : format non accepté. Envoyez des ${LIBELLE_FORMATS}.`);
    erreur.code = 'FORMAT_REFUSE';
    return cb(erreur);
  },
}).array('fichiers', MAX_PIECES_PAR_MESSAGE);

const MESSAGES_MULTER = {
  LIMIT_FILE_SIZE:       'Fichier trop volumineux : 8 Mo maximum par photo, 10 Mo par document.',
  LIMIT_FILE_COUNT:      `${MAX_PIECES_PAR_MESSAGE} fichiers maximum par message.`,
  LIMIT_UNEXPECTED_FILE: `${MAX_PIECES_PAR_MESSAGE} fichiers maximum par message.`,
  LIMIT_FIELD_VALUE:     'Message trop long.',
};

export function recevoirPiecesMessage(req, res, next) {
  recepteur(req, res, (erreur) => {
    if (!erreur) return next();
    if (erreur.code === 'FORMAT_REFUSE') return res.status(415).json({ success: false, message: erreur.message });
    if (erreur instanceof multer.MulterError) {
      const status = erreur.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ success: false, message: MESSAGES_MULTER[erreur.code] ?? 'Envoi de fichier invalide.' });
    }
    /* Requête interrompue ou corps multipart malformé */
    return res.status(400).json({ success: false, message: 'Envoi de fichier interrompu. Réessayez.' });
  });
}
