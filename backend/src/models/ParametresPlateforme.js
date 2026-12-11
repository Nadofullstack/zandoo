import mongoose from 'mongoose';
import {
  CODES_DEVISES, CODES_PAYS, DEVISE_DEFAUT, PAYS_DEFAUT, TAUX_COMMISSION_MAX,
} from '../config/referentiel.js';

/** Code de la formule gratuite : toujours présente, jamais payante ni supprimable */
export const FORMULE_GRATUITE = 'gratuit';

/**
 * Formule d'abonnement vendeur (modifiable par l'administration).
 * Seul avantage en V2 : le nombre de produits en ligne.
 */
const formuleSchema = new mongoose.Schema(
  {
    /** Identifiant stable (référencé par Vendeur.abonnement.formule) : non modifiable */
    code:           { type: String, required: true, trim: true, lowercase: true, match: /^[a-z0-9-]{2,30}$/ },
    nom:            { type: String, required: true, trim: true, maxlength: 40 },
    description:    { type: String, trim: true, maxlength: 200, default: '' },
    /** Prix d'un mois, en devise principale (0 pour la formule gratuite) */
    prixMensuel:    { type: Number, required: true, min: 0, max: 10_000_000 },
    /** Nombre maximum de produits en ligne (null = illimité) */
    limiteProduits: { type: Number, min: 1, max: 100_000, default: null },
    /** false = n'est plus proposée (les abonnés en cours la gardent jusqu'à l'échéance) */
    actif:          { type: Boolean, default: true },
  },
  { _id: false }
);

/** Formules livrées par défaut — prix et limites à ajuster par l'administration */
export const FORMULES_DEFAUT = [
  { code: FORMULE_GRATUITE, nom: 'Gratuit', description: 'Pour démarrer sa boutique.', prixMensuel: 0, limiteProduits: 20, actif: true },
  { code: 'pro', nom: 'Pro', description: 'Pour les boutiques qui grandissent.', prixMensuel: 5000, limiteProduits: 100, actif: true },
  { code: 'premium', nom: 'Premium', description: 'Catalogue sans limite.', prixMensuel: 15000, limiteProduits: null, actif: true },
];

/** Quota quotidien d'usage hors connexion de l'application, en minutes */
export const QUOTA_HORS_LIGNE_DEFAUT = 120;
export const QUOTA_HORS_LIGNE_MAX = 1440;

/** Durées d'abonnement proposées au paiement, en mois */
export const DUREES_ABONNEMENT = [1, 3, 6, 12];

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

    abonnement: {
      formules: {
        type: [formuleSchema],
        default: () => FORMULES_DEFAUT.map((f) => ({ ...f })),
      },
      /** Jours pendant lesquels la formule payée reste appliquée après l'échéance */
      delaiGraceJours: { type: Number, min: 0, max: 30, default: 3 },
    },

    /**
     * Application installable (PWA) : consultation hors connexion limitée.
     * Chaque utilisateur dispose chaque jour de ce quota d'usage sans internet ;
     * une fois épuisé, l'application exige une connexion. 0 = hors ligne désactivé.
     */
    horsLigne: {
      quotaMinutesParJour: { type: Number, min: 0, max: QUOTA_HORS_LIGNE_MAX, default: QUOTA_HORS_LIGNE_DEFAUT },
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
