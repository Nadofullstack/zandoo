import mongoose from 'mongoose';
import { IDENTIFIANTS_STICKERS } from '../utils/stickers.js';

/**
 * Pièce jointe (photo ou document) stockée en accès privé sur Cloudinary.
 * L'URL n'est pas enregistrée : une URL signée est produite à chaque lecture
 * (services/piecesJointesService.js → versPieceClient).
 */
const pieceSchema = new mongoose.Schema({
  genre:        { type: String, enum: ['image', 'document'], required: true },
  publicId:     { type: String, required: true, maxlength: 300 },
  resourceType: { type: String, enum: ['image', 'raw'], required: true },
  nom:          { type: String, required: true, maxlength: 120 },
  taille:       { type: Number, required: true, min: 0 },
  mime:         { type: String, required: true, maxlength: 120 },
  largeur:      { type: Number, default: null },
  hauteur:      { type: Number, default: null },
});

/**
 * Message d'une conversation acheteur ⇄ boutique.
 * `produit` est un instantané (nom, photo, prix au moment de l'envoi) : la carte
 * reste fidèle à ce qui a été discuté même si le produit change ensuite.
 * Un message porte au moins l'un de : texte, produit, pièces jointes, sticker
 * (un sticker est toujours envoyé seul).
 */
const messageSchema = new mongoose.Schema(
  {
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
    auteur:       { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    roleAuteur:   { type: String, enum: ['acheteur', 'vendeur'], required: true },

    texte: { type: String, trim: true, maxlength: 2000, default: '' },

    produit: {
      type: new mongoose.Schema(
        {
          _id:              { type: mongoose.Schema.Types.ObjectId, ref: 'Produit' },
          nom:              String,
          slug:             String,
          photo:            String,
          prix:             Number,
          prixPromotionnel: Number,
        },
        { _id: false }
      ),
      default: null,
    },

    pieces: {
      type: [pieceSchema],
      default: [],
      validate: { validator: (liste) => liste.length <= 4, message: '4 pièces jointes maximum par message.' },
    },

    /** Identifiant du catalogue utils/stickers.js (jamais de contenu libre) */
    sticker: { type: String, enum: IDENTIFIANTS_STICKERS, default: null },

    luAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

messageSchema.index({ conversation: 1, createdAt: -1 });

const Message = mongoose.model('Message', messageSchema);
export default Message;
