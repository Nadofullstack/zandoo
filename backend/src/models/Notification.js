import mongoose from 'mongoose';

/**
 * Notification in-app d'un utilisateur (cloche).
 * Créée par services/notificationService.js, qui la pousse aussi en temps réel.
 */
export const TYPES_NOTIFICATION = [
  'commande_nouvelle',   // vendeur : une commande arrive
  'commande_statut',     // acheteur : sa commande avance (confirmée, expédiée, livrée…)
  'commande_annulee',    // vendeur ou acheteur : annulation
  'avis_nouveau',        // vendeur : un client a noté un produit
  'avis_reponse',        // acheteur : la boutique a répondu à son avis
  'moderation',          // vendeur : produit suspendu ou réactivé par l'administration
  'message_nouveau',     // acheteur ou vendeur : nouveau message dans une conversation
  'promotion',           // acheteur : baisse de prix sur un produit en favori
  'retour_stock',        // acheteur : un produit en favori est de nouveau disponible
  'nouveaute_boutique',  // acheteur : nouveau produit dans une boutique dont il a des favoris
  'boutique_statut',     // vendeur : boutique approuvée, suspendue ou remise en attente
  'abonnement',          // vendeur : paiement confirmé, échéance proche, retour à la formule gratuite
  'systeme',             // annonces de la plateforme
];

/**
 * Catégories réglables par l'utilisateur (page « Préférences de notification »).
 * `email: false` = canal non proposé : les alertes de masse (promotions,
 * nouveautés) restent dans l'application pour ne pas saturer l'envoi SMTP.
 * Les types absents (commandes, modération, statut boutique) sont toujours envoyés.
 */
export const CATEGORIES_NOTIFICATION = {
  messages:   { types: ['message_nouveau'],             defaut: { app: true, email: true },  email: true },
  avis:       { types: ['avis_nouveau', 'avis_reponse'], defaut: { app: true, email: false }, email: true },
  promotions: { types: ['promotion', 'retour_stock'],    defaut: { app: true },               email: false },
  nouveautes: { types: ['nouveaute_boutique'],           defaut: { app: true },               email: false },
};

/** Catégorie d'un type de notification (null = non désactivable) */
export const categorieDuType = (type) =>
  Object.keys(CATEGORIES_NOTIFICATION).find((c) => CATEGORIES_NOTIFICATION[c].types.includes(type)) ?? null;

/** Préférences d'un utilisateur complétées par les valeurs par défaut */
export const preferencesEffectives = (preferences = {}) =>
  Object.fromEntries(Object.entries(CATEGORIES_NOTIFICATION).map(([cle, c]) => {
    const p = preferences?.[cle] ?? {};
    return [cle, {
      app: typeof p.app === 'boolean' ? p.app : c.defaut.app,
      ...(c.email ? { email: typeof p.email === 'boolean' ? p.email : c.defaut.email } : {}),
    }];
  }));

const notificationSchema = new mongoose.Schema(
  {
    destinataire: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type:         { type: String, enum: TYPES_NOTIFICATION, required: true },
    titre:        { type: String, required: true, trim: true, maxlength: 120 },
    contenu:      { type: String, trim: true, maxlength: 300, default: '' },
    /** Page à ouvrir au clic (chemin interne, ex. /mes-commandes/…) */
    lien:         { type: String, trim: true, default: '' },
    luAt:         { type: Date, default: null },
    /**
     * Clé de regroupement anti-doublon (ex. `message:<conversationId>`, `promo:<produitId>`) :
     * permet de ne pas renvoyer la même alerte tant qu'elle n'est pas lue ou avant un délai.
     */
    cle:          { type: String, trim: true, maxlength: 150, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

notificationSchema.index({ destinataire: 1, createdAt: -1 });
notificationSchema.index({ destinataire: 1, luAt: 1 });
notificationSchema.index({ cle: 1, destinataire: 1, createdAt: -1 }, { partialFilterExpression: { cle: { $gt: '' } } });
/* Purge automatique après 90 jours */
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });

const Notification = mongoose.model('Notification', notificationSchema);
export default Notification;
