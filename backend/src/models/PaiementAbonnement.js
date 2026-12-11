import mongoose from 'mongoose';
import { CODES_DEVISES, DEVISE_DEFAUT } from '../config/referentiel.js';

/**
 * Paiement d'un abonnement vendeur (FedaPay) — une transaction par tentative.
 *
 * La formule (nom, limite, prix) est figée au moment de la demande : une
 * modification ultérieure des formules par l'administration ne change pas
 * ce que le vendeur a acheté.
 */
const paiementAbonnementSchema = new mongoose.Schema(
  {
    vendeur: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendeur', required: true, index: true },
    /** Utilisateur qui a lancé le paiement (propriétaire de la boutique) */
    utilisateur: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    formule: {
      code:           { type: String, required: true },
      nom:            { type: String, required: true },
      prixMensuel:    { type: Number, required: true, min: 0 },
      limiteProduits: { type: Number, default: null },
    },
    mois:    { type: Number, required: true, min: 1, max: 12 },
    montant: { type: Number, required: true, min: 0 },
    devise:  { type: String, enum: CODES_DEVISES, default: DEVISE_DEFAUT },

    /** 'fedapay' = payé en ligne ; 'admin' = attribué par l'administration (aucune transaction) */
    passerelle:        { type: String, enum: ['fedapay', 'admin'], default: 'fedapay' },
    transactionId:     { type: String, unique: true, sparse: true },
    referenceMarchand: { type: String, unique: true, sparse: true },
    urlPaiement:       { type: String, default: '' },

    statut: {
      type: String,
      enum: ['pending', 'approved', 'declined', 'canceled', 'refunded', 'transferred', 'expired'],
      default: 'pending',
    },
    /** Période accordée une fois le paiement validé */
    periode: {
      debut: { type: Date, default: null },
      fin:   { type: Date, default: null },
    },
    /** Abonnement prolongé (une seule fois, posé de façon atomique) */
    traite:     { type: Boolean, default: false },
    approuveAt: { type: Date, default: null },
  },
  { timestamps: true }
);

paiementAbonnementSchema.index({ vendeur: 1, createdAt: -1 });

const PaiementAbonnement = mongoose.model('PaiementAbonnement', paiementAbonnementSchema);
export default PaiementAbonnement;
