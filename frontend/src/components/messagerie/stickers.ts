/**
 * Catalogue des stickers et des émojis de la messagerie.
 *
 * Les identifiants DOIVENT être identiques à ceux de backend/src/utils/stickers.js :
 * le serveur refuse tout sticker inconnu. Un identifiant reçu mais absent d'ici
 * (version du site plus ancienne) s'affiche avec un visuel neutre.
 */

export interface Sticker {
  id: string;
  emoji: string;
  libelle: string;
  /** Dégradé de fond (classes Tailwind) */
  fond: string;
}

export const STICKERS: Sticker[] = [
  { id: 'bonjour',   emoji: '👋', libelle: 'Bonjour !',   fond: 'from-amber-100 to-orange-200' },
  { id: 'merci',     emoji: '🙏', libelle: 'Merci !',     fond: 'from-rose-100 to-pink-200' },
  { id: 'super',     emoji: '🤩', libelle: 'Super !',     fond: 'from-yellow-100 to-amber-200' },
  { id: 'bien-recu', emoji: '👍', libelle: 'Bien reçu',   fond: 'from-sky-100 to-blue-200' },
  { id: 'd-accord',  emoji: '🤝', libelle: "D'accord",    fond: 'from-emerald-100 to-green-200' },
  { id: 'disponible',emoji: '✅', libelle: 'Disponible',  fond: 'from-lime-100 to-emerald-200' },
  { id: 'en-route',  emoji: '🛵', libelle: 'En route !',  fond: 'from-orange-100 to-amber-200' },
  { id: 'livre',     emoji: '📦', libelle: 'Livré',       fond: 'from-stone-100 to-amber-100' },
  { id: 'promo',     emoji: '🔥', libelle: 'Promo !',     fond: 'from-red-100 to-orange-200' },
  { id: 'qualite',   emoji: '⭐', libelle: 'Top qualité', fond: 'from-yellow-100 to-yellow-200' },
  { id: 'patience',  emoji: '⏳', libelle: 'Un instant…', fond: 'from-indigo-100 to-violet-200' },
  { id: 'a-bientot', emoji: '😊', libelle: 'À bientôt !', fond: 'from-fuchsia-100 to-pink-200' },
];

const PAR_ID = new Map(STICKERS.map((s) => [s.id, s]));

export const trouverSticker = (id: string): Sticker =>
  PAR_ID.get(id) ?? { id, emoji: '💬', libelle: 'Sticker', fond: 'from-gray-100 to-gray-200' };

/** Émojis insérés dans le texte, par thème */
export const EMOJIS: { titre: string; liste: string[] }[] = [
  { titre: 'Sourires', liste: ['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🙂', '😉', '😊', '😍', '🥰', '😘', '😎', '🤩', '🤔', '😐', '😴', '😢', '😭', '😮', '😡', '🙄', '😇'] },
  { titre: 'Gestes', liste: ['👍', '👎', '👌', '✌️', '🤞', '👏', '🙌', '🙏', '🤝', '💪', '👋', '☝️', '👉', '👈', '✋', '🫶'] },
  { titre: 'Commerce', liste: ['🛍️', '🛒', '📦', '🚚', '🛵', '💰', '💵', '💳', '🧾', '🏷️', '🎁', '⭐', '🔥', '✅', '❌', '⏳', '📍', '📞', '🕐', '🎉'] },
  { titre: 'Cœurs', liste: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💯', '✨'] },
];
