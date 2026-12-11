/**
 * Catalogue des stickers de la messagerie.
 *
 * Liste fermée : un message ne peut porter qu'un identifiant de ce catalogue,
 * jamais une image ou un texte libre fourni par le client. L'apparence de chaque
 * sticker est définie côté frontend (components/messagerie/stickers.ts), qui
 * DOIT utiliser exactement les mêmes identifiants.
 */
export const STICKERS = Object.freeze({
  bonjour:      'Bonjour !',
  merci:        'Merci !',
  super:        'Super !',
  'bien-recu':  'Bien reçu',
  'd-accord':   "D'accord",
  disponible:   'Disponible',
  'en-route':   'En route !',
  livre:        'Livré',
  promo:        'Promo !',
  qualite:      'Top qualité',
  patience:     'Un instant…',
  'a-bientot':  'À bientôt !',
});

export const IDENTIFIANTS_STICKERS = Object.keys(STICKERS);

export const estStickerValide = (id) => typeof id === 'string' && Object.hasOwn(STICKERS, id);
