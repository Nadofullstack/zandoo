import mongoose from 'mongoose';

/**
 * Abonnement — un utilisateur suit une boutique pour être prévenu de ses
 * nouveaux produits (notification « Nouveau chez … »).
 * Collection dédiée : volume non borné, comptage rapide des abonnés par boutique.
 */
const abonnementSchema = new mongoose.Schema(
  {
    utilisateur: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    vendeur:     { type: mongoose.Schema.Types.ObjectId, ref: 'Vendeur', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

abonnementSchema.index({ utilisateur: 1, vendeur: 1 }, { unique: true });
abonnementSchema.index({ vendeur: 1 });
abonnementSchema.index({ utilisateur: 1, createdAt: -1 });

const Abonnement = mongoose.model('Abonnement', abonnementSchema);
export default Abonnement;
