import crypto from 'crypto';
import path from 'path';
import { cloudinary } from '../config/cloudinary.js';

/**
 * Pièces jointes de la messagerie (photos et documents).
 *
 * Sécurité :
 *  - Le type réel est déterminé par la SIGNATURE BINAIRE du fichier, jamais par le
 *    type MIME annoncé par le navigateur (falsifiable). Un .exe renommé en .jpg est refusé.
 *  - Word / Excel : seuls les formats sans macro (.docx, .xlsx) sont acceptés, et un
 *    fichier contenant un projet de macros (vbaProject.bin) est refusé.
 *  - Les fichiers sont stockés sur Cloudinary en mode « authenticated » : ils ne sont
 *    accessibles que par des URL signées, que seul le serveur sait produire et qu'il ne
 *    remet qu'aux deux participants de la conversation.
 *  - Les photos sont réencodées (dimension limitée) et ne sont jamais servies dans leur
 *    version d'origine : les métadonnées EXIF (position GPS, appareil) ne sortent pas.
 *  - Le nom de fichier est nettoyé (chemins, caractères de contrôle, caractères
 *    d'inversion du sens d'écriture utilisés pour déguiser « gpj.exe » en « exe.jpg »).
 */

const MO = 1024 * 1024;

export const MAX_PIECES_PAR_MESSAGE = 4;
export const TAILLE_MAX_FICHIER = 10 * MO; // plafond multer ; chaque type a sa propre limite

const DOSSIER = 'zandoo/messagerie';

/* ─── Signatures binaires ─────────────────────────────────────────────────── */

const octets = (texte) => [...Buffer.from(texte, 'latin1')];
const commencePar = (buf, attendus, decalage = 0) =>
  buf.length >= decalage + attendus.length && attendus.every((o, i) => buf[decalage + i] === o);
const contient = (buf, texte) => buf.includes(Buffer.from(texte, 'latin1'));

/** Archive Office Open XML (docx/xlsx) : zip + fichier caractéristique, sans macros */
const estOfficeSansMacro = (buf, fichierCaracteristique) =>
  commencePar(buf, [0x50, 0x4b, 0x03, 0x04])
  && contient(buf, '[Content_Types].xml')
  && contient(buf, fichierCaracteristique)
  && !contient(buf, 'vbaProject.bin');

const estTexteUtf8 = (buf) => {
  if (buf.includes(0)) return false; // un octet nul = fichier binaire
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return true;
  } catch {
    return false;
  }
};

/**
 * Types acceptés. `ext` : extensions reconnues (la première est l'extension canonique).
 * Garder en phase avec TYPES_ACCEPTES côté frontend (components/messagerie/piecesJointes.ts).
 */
export const TYPES_PIECES = Object.freeze([
  { genre: 'image', ext: ['jpg', 'jpeg'], mime: 'image/jpeg', max: 8 * MO,
    verifier: (b) => commencePar(b, [0xff, 0xd8, 0xff]) },
  { genre: 'image', ext: ['png'], mime: 'image/png', max: 8 * MO,
    verifier: (b) => commencePar(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  { genre: 'image', ext: ['webp'], mime: 'image/webp', max: 8 * MO,
    verifier: (b) => commencePar(b, octets('RIFF')) && commencePar(b, octets('WEBP'), 8) },
  { genre: 'document', ext: ['pdf'], mime: 'application/pdf', max: 10 * MO,
    verifier: (b) => b.subarray(0, 1024).includes(Buffer.from('%PDF-', 'latin1')) },
  { genre: 'document', ext: ['docx'], mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', max: 10 * MO,
    verifier: (b) => estOfficeSansMacro(b, 'word/document.xml') },
  { genre: 'document', ext: ['xlsx'], mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', max: 10 * MO,
    verifier: (b) => estOfficeSansMacro(b, 'xl/workbook.xml') },
  { genre: 'document', ext: ['txt'], mime: 'text/plain', max: 1 * MO,
    verifier: estTexteUtf8 },
]);

const EXTENSIONS_ACCEPTEES = new Set(TYPES_PIECES.flatMap((t) => t.ext));
export const LIBELLE_FORMATS = 'photos (JPEG, PNG, WebP), PDF, Word (.docx), Excel (.xlsx) ou texte (.txt)';

const extensionDe = (nom) => path.extname(String(nom ?? '')).slice(1).toLowerCase();

/** Premier tri à la réception (multer) : extension connue. Le contenu est vérifié ensuite. */
export const extensionAcceptee = (nomOriginal) => EXTENSIONS_ACCEPTEES.has(extensionDe(nomOriginal));

/**
 * Identifie le type réel d'un fichier reçu.
 * Photos : reconnues par leur contenu, quelle que soit l'extension (téléphones mal nommés).
 * Documents : l'extension ET le contenu doivent concorder.
 * @returns {object|null} entrée de TYPES_PIECES
 */
export function identifierPiece({ buffer, originalname }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return null;
  const image = TYPES_PIECES.find((t) => t.genre === 'image' && t.verifier(buffer));
  if (image) return image;
  const ext = extensionDe(originalname);
  const document = TYPES_PIECES.find((t) => t.genre === 'document' && t.ext.includes(ext));
  return document && document.verifier(buffer) ? document : null;
}

/* ─── Noms de fichier ─────────────────────────────────────────────────────── */

const CARACTERES_INTERDITS = /[\u0000-\u001f\u007f<>:"/\\|?*‎‏‪-‮⁦-⁩]/g;

/** Nom affiché : sans chemin ni caractères dangereux, extension canonique du type réel */
export function nettoyerNomFichier(nomOriginal, type) {
  /* Le nom est décodé en UTF-8 par multer (defParamCharset, middlewares/uploadMessagerie.js) */
  const nom = String(nomOriginal ?? '');
  const base = path.basename(nom, path.extname(nom))
    .normalize('NFC')
    .replace(CARACTERES_INTERDITS, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
  return `${base || (type.genre === 'image' ? 'photo' : 'document')}.${type.ext[0]}`;
}

/** Version ASCII du nom, pour l'identifiant Cloudinary (nom du fichier téléchargé) */
const slugFichier = (nom) => nom
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\.[^.]+$/, '')
  .replace(/[^A-Za-z0-9_-]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 60) || 'document';

/* ─── Envoi, suppression, URL signées ─────────────────────────────────────── */

const televerser = (buffer, options) => new Promise((resolve, reject) => {
  const flux = cloudinary.uploader.upload_stream(
    { ...options, type: 'authenticated', overwrite: false, unique_filename: false, use_filename: false },
    (erreur, resultat) => (erreur ? reject(erreur) : resolve(resultat)),
  );
  flux.end(buffer);
});

/**
 * Envoie un fichier déjà identifié vers Cloudinary (accès privé).
 * @returns {Promise<object>} sous-document `pieces` du modèle Message
 */
export async function enregistrerPiece(fichier, type) {
  const nom = nettoyerNomFichier(fichier.originalname, type);
  const aleatoire = crypto.randomBytes(16).toString('hex');

  const resultat = type.genre === 'image'
    ? await televerser(fichier.buffer, {
      resource_type:   'image',
      public_id:       `${DOSSIER}/${aleatoire}`,
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
      /* Réencodage à l'arrivée : dimension plafonnée */
      transformation:  [{ width: 2560, height: 2560, crop: 'limit' }],
    })
    : await televerser(fichier.buffer, {
      resource_type: 'raw',
      /* Dossier aléatoire + nom lisible : le fichier téléchargé garde un nom parlant */
      public_id:     `${DOSSIER}/${aleatoire}/${slugFichier(nom)}.${type.ext[0]}`,
    });

  return {
    genre:        type.genre,
    publicId:     resultat.public_id,
    resourceType: resultat.resource_type,
    nom,
    taille:       resultat.bytes ?? fichier.buffer.length,
    mime:         type.mime,
    largeur:      resultat.width ?? null,
    hauteur:      resultat.height ?? null,
  };
}

/** Supprime des pièces déjà envoyées (annulation si l'envoi du message échoue) */
export async function supprimerPieces(pieces) {
  await Promise.allSettled(pieces.map((p) => cloudinary.uploader.destroy(p.publicId, {
    resource_type: p.resourceType, type: 'authenticated', invalidate: true,
  })));
}

/**
 * Forme envoyée au client. L'identifiant Cloudinary n'est jamais exposé :
 * seules des URL signées (impossibles à fabriquer sans la clé secrète) sont remises.
 * Photos : toujours une version transformée (jamais l'original avec ses métadonnées).
 */
export function versPieceClient(p) {
  const base = {
    _id:     String(p._id),
    genre:   p.genre,
    nom:     p.nom,
    taille:  p.taille,
    mime:    p.mime,
    largeur: p.largeur ?? null,
    hauteur: p.hauteur ?? null,
  };

  if (p.genre === 'image') {
    const url = (dimension) => cloudinary.url(p.publicId, {
      resource_type: 'image', type: 'authenticated', sign_url: true, secure: true,
      transformation: [{ width: dimension, height: dimension, crop: 'limit' }, { quality: 'auto', fetch_format: 'auto' }],
    });
    return { ...base, url: url(720), urlComplete: url(2048) };
  }

  const url = cloudinary.url(p.publicId, { resource_type: 'raw', type: 'authenticated', sign_url: true, secure: true });
  return { ...base, url, urlComplete: url };
}
