import type { PieceLocale } from '../../types/messagerie';

/**
 * Règles des pièces jointes, côté navigateur.
 * Simple confort (refus immédiat avec un message clair) : le serveur revérifie tout,
 * y compris le contenu réel du fichier. Garder en phase avec
 * backend/src/services/piecesJointesService.js (TYPES_PIECES).
 */

const MO = 1024 * 1024;

export const MAX_PIECES = 4;

const TYPES = [
  { ext: ['jpg', 'jpeg'], genre: 'image', max: 8 * MO },
  { ext: ['png'], genre: 'image', max: 8 * MO },
  { ext: ['webp'], genre: 'image', max: 8 * MO },
  { ext: ['pdf'], genre: 'document', max: 10 * MO },
  { ext: ['docx'], genre: 'document', max: 10 * MO },
  { ext: ['xlsx'], genre: 'document', max: 10 * MO },
  { ext: ['txt'], genre: 'document', max: 1 * MO },
] as const;

/** Valeurs de l'attribut `accept` des sélecteurs de fichiers */
export const ACCEPT_PHOTOS = 'image/jpeg,image/png,image/webp';
export const ACCEPT_DOCUMENTS = '.pdf,.docx,.xlsx,.txt,application/pdf';

export const LIBELLE_FORMATS = 'photos (JPEG, PNG, WebP), PDF, Word (.docx), Excel (.xlsx) ou texte (.txt)';

const extension = (nom: string) => nom.split('.').pop()?.toLowerCase() ?? '';

/** Type d'un fichier d'après son extension, ou d'après son type MIME pour les photos sans extension */
function typeDe(fichier: File) {
  const ext = extension(fichier.name);
  const parExtension = TYPES.find((t) => (t.ext as readonly string[]).includes(ext));
  if (parExtension) return parExtension;
  if (fichier.type === 'image/jpeg') return TYPES[0];
  if (fichier.type === 'image/png') return TYPES[1];
  if (fichier.type === 'image/webp') return TYPES[2];
  return null;
}

export function formatTaille(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < MO) return `${Math.round(octets / 1024)} Ko`;
  return `${(octets / MO).toFixed(octets < 10 * MO ? 1 : 0).replace('.', ',')} Mo`;
}

/**
 * Prépare les fichiers choisis : garde les valides (dans la limite de places libres),
 * renvoie un message pour ceux qui sont refusés.
 */
export function preparerPieces(fichiers: File[], placesLibres: number): { pieces: PieceLocale[]; erreur: string | null } {
  const pieces: PieceLocale[] = [];
  const refus: string[] = [];

  for (const fichier of fichiers) {
    const type = typeDe(fichier);
    if (!type) { refus.push(`« ${fichier.name} » : format non accepté`); continue; }
    if (fichier.size === 0) { refus.push(`« ${fichier.name} » est vide`); continue; }
    if (fichier.size > type.max) { refus.push(`« ${fichier.name} » dépasse ${formatTaille(type.max)}`); continue; }
    if (pieces.length >= placesLibres) { refus.push(`${MAX_PIECES} fichiers maximum par message`); break; }
    pieces.push({
      id: `pj-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fichier,
      genre: type.genre,
      apercu: type.genre === 'image' ? URL.createObjectURL(fichier) : null,
    });
  }

  return {
    pieces,
    erreur: refus.length ? `${refus.slice(0, 2).join(' · ')}. Formats acceptés : ${LIBELLE_FORMATS}.` : null,
  };
}

/** Libère la mémoire des aperçus (URL blob:) */
export const libererApercus = (pieces: PieceLocale[] | undefined) =>
  pieces?.forEach((p) => { if (p.apercu) URL.revokeObjectURL(p.apercu); });
