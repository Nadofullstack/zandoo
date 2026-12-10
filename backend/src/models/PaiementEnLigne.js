import mongoose from 'mongoose';
import { CODES_DEVISES, DEVISE_DEFAUT } from '../config/referentiel.js';

/**
 * Paiement en ligne d'un passage en caisse (FedaPay).
 *
 * Un passage en caisse = un groupe de commandes (une par boutique) = une
 * transaction payée en une fois par l'acheteur. Un nouvel essai (paiement
 * refusé ou abandonné) crée une nouvelle transaction : on garde ici la plus
 * récente, et l'historique des précédentes.
 */
const paiementEnLigneSchema = new mongoose.Schema(
  {
    groupeCommandeId: { type: String, required: true, index: true },
    acheteur:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    passerelle: { type: String, enum: ['fedapay'], default: 'fedapay' },

    /** Transaction en cours (identifiant FedaPay) */
    transactionId: { type: String, required: true, unique: true },
    /** Référence unique envoyée à FedaPay (groupe + numéro d'essai) */
    referenceMarchand: { type: String, required: true, unique: true },

    montant: { type: Number, required: true, min: 0 },
    devise:  { type: String, enum: CODES_DEVISES, default: DEVISE_DEFAUT },

    /** Statut FedaPay relu auprès de l'API */
    statut: {
      type: String,
      enum: ['pending', 'approved', 'declined', 'canceled', 'refunded', 'transferred', 'expired'],
      default: 'pending',
    },
    urlPaiement: { type: String, default: '' },
    approuveAt:  { type: Date, default: null },

    /** Les commandes ont été marquées payées et les vendeurs prévenus (une seule fois) */
    traite: { type: Boolean, default: false },
    /** Transaction qui a effectivement payé le groupe */
    transactionValidee: { type: String, default: null },

    essais: {
      type: [{
        transactionId: String,
        statut:        String,
        creeAt:        { type: Date, default: Date.now },
        _id: false,
      }],
      default: [],
    },
  },
  { timestamps: true }
);

/* Retrouver un ancien essai à partir de son identifiant (webhook tardif) */
paiementEnLigneSchema.index({ 'essais.transactionId': 1 });

const PaiementEnLigne = mongoose.model('PaiementEnLigne', paiementEnLigneSchema);
export default PaiementEnLigne;
