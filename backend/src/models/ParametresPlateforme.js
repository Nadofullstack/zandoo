import mongoose from 'mongoose';
import {
  CODES_DEVISES, CODES_PAYS, DEVISE_DEFAUT, PAYS_DEFAUT, TAUX_COMMISSION_MAX,
} from '../config/referentiel.js';

/**
 * Paramètres globaux de la plateforme — document UNIQUE (cle = 'global').
 *
 * Prépare la V2 (plusieurs pays, plusieurs devises, commissions) sans rien
 * changer au fonctionnement de la V1 : par défaut un seul pays (Bénin), une
 * seule devise (XOF) et tous les modules financiers désactivés.
 * Lu via services/parametresService.js (mis en cache), jamais directement.
 */
const parametresSchema = new mongoose.Schema(
  {
    cle: { type: String, default: 'global', unique: true, immutable: true },

    /** Devise de référence : prix des produits et montants des commandes */
    devisePrincipale: { type: String, enum: CODES_DEVISES, default: DEVISE_DEFAUT },

    /** Pays où l'on peut ouvrir une boutique et se faire livrer */
    paysActifs: {
      type: [{ type: String, enum: CODES_PAYS }],
      default: [PAYS_DEFAUT],
      validate: [(v) => v.length >= 1, 'Au moins un pays doit rester actif.'],
    },

    /**
     * Modules financiers — prévus dans l'architecture, désactivés en V1
     * (cahier des charges : inscription, boutique et ventes gratuites).
     */
    modules: {
      /** Commission prélevée sur les ventes (calculée et enregistrée sur chaque commande) */
      commission:        { type: Boolean, default: false },
      /** Paiement en ligne (Mobile Money, carte) — nécessite une passerelle, non branchée */
      paiementEnLigne:   { type: Boolean, default: false },
      /** Abonnement payant des vendeurs */
      abonnementVendeur: { type: Boolean, default: false },
    },

    commission: {
      /** Taux par défaut, en % du sous-total produits (hors livraison) */
      tauxDefaut: { type: Number, min: 0, max: TAUX_COMMISSION_MAX, default: 0 },
      /** Montant minimum prélevé par commande (dans la devise principale) */
      minimum:    { type: Number, min: 0, default: 0 },
    },

    /** Traçabilité : qui a modifié quoi */
    historique: {
      type: [{
        modifiePar: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        resume:     { type: String, maxlength: 300 },
        modifieAt:  { type: Date, default: Date.now },
        _id: false,
      }],
      default: [],
    },
  },
  { timestamps: true }
);

/* Pays sans doublon ; historique limité aux 50 dernières modifications */
parametresSchema.pre('validate', function () {
  this.paysActifs = [...new Set(this.paysActifs)];
  if (this.historique.length > 50) this.historique = this.historique.slice(-50);
});

const ParametresPlateforme = mongoose.model('ParametresPlateforme', parametresSchema);
export default ParametresPlateforme;
