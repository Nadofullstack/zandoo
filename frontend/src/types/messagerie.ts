/* ─── Types — messagerie et notifications (communs acheteur / vendeur) ─── */

export type RoleConversation = 'acheteur' | 'vendeur';

export interface ProduitMessage {
  _id: string;
  nom: string;
  slug: string;
  photo: string | null;
  prix: number;
  prixPromotionnel: number | null;
}

export interface Conversation {
  _id: string;
  monRole: RoleConversation;
  interlocuteur: { nom: string; image: string | null; slug: string | null; type: 'boutique' | 'client' };
  /** Dernier produit évoqué (contexte affiché en tête du fil) */
  produit: ProduitMessage | null;
  dernierMessage: { texte: string; aProduit: boolean; deMoi: boolean; envoyeAt: string } | null;
  nonLus: number;
  updatedAt: string;
}

/** Pièce jointe telle que renvoyée par le serveur (URL signées, accès privé) */
export interface PieceJointe {
  _id: string;
  genre: 'image' | 'document';
  nom: string;
  taille: number;
  mime: string;
  largeur: number | null;
  hauteur: number | null;
  /** Photo : version affichée dans le fil ; document : lien d'ouverture */
  url: string;
  /** Photo : grande version (visionneuse) ; document : identique à `url` */
  urlComplete: string;
}

/** Fichier choisi localement, pas encore envoyé (aperçu optimiste) */
export interface PieceLocale {
  id: string;
  fichier: File;
  genre: 'image' | 'document';
  /** URL blob: pour l'aperçu d'une photo (à libérer après usage) */
  apercu: string | null;
}

export interface Message {
  _id: string;
  conversation: string;
  auteur: string;
  roleAuteur: RoleConversation;
  texte: string;
  produit: ProduitMessage | null;
  pieces: PieceJointe[];
  /** Identifiant du catalogue de stickers (components/messagerie/stickers.ts) */
  sticker: string | null;
  luAt: string | null;
  createdAt: string;
  /** Renvoyé à l'auteur uniquement : relie le message à son aperçu optimiste */
  idClient?: string;
  /** Côté client uniquement : message en cours d'envoi (affichage optimiste) */
  enAttente?: boolean;
  /** Côté client uniquement : l'envoi a échoué */
  echec?: boolean;
  /** Côté client uniquement : fichiers en cours d'envoi */
  piecesLocales?: PieceLocale[];
  /** Côté client uniquement : progression de l'envoi des fichiers (0 → 1) */
  progression?: number;
}

export type TypeNotification =
  | 'commande_nouvelle'
  | 'commande_statut'
  | 'commande_annulee'
  | 'avis_nouveau'
  | 'avis_reponse'
  | 'moderation'
  | 'message_nouveau'
  | 'promotion'
  | 'retour_stock'
  | 'nouveaute_boutique'
  | 'boutique_statut'
  | 'systeme';

export interface Notification {
  _id: string;
  type: TypeNotification;
  titre: string;
  contenu: string;
  lien: string;
  luAt: string | null;
  createdAt: string;
}

/** Événements Socket.IO reçus du serveur */
export interface EvenementsServeur {
  'message:nouveau': (donnees: { message: Message; conversation: Conversation }) => void;
  'conversation:lue': (donnees: { conversationId: string; luAt: string }) => void;
  'conversation:lue_par_moi': (donnees: { conversationId: string }) => void;
  'conversation:ecrit': (donnees: { conversationId: string; ecrit: boolean }) => void;
  'notification:nouvelle': (notification: Notification) => void;
}
