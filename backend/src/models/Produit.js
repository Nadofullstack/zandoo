import mongoose from 'mongoose';
import { CODES_DEVISES, DEVISE_DEFAUT } from '../config/referentiel.js';
import { validateurUrlMedia, validateurListeUrlsMedia } from '../utils/urlsMedias.js';

/**
 * Modèle Produit — catalogue complet avec variantes, médias et attributs dynamiques.
 *
 * Variantes :
 *  - `variantes`    : les OPTIONS proposées, ex. [{ nom: 'Couleur', valeurs: ['Rouge','Bleu'] }]
 *  - `combinaisons` : chaque combinaison vendable (ex. Rouge / M) avec SON stock,
 *                     sa référence et, si besoin, son prix.
 * Quand un produit a des combinaisons, `quantiteDisponible` est la somme de leurs
 * stocks (recalculée automatiquement) et l'acheteur doit en choisir une.
 * Un produit sans combinaison garde son stock global (compatibilité).
 */

/** Seuil « stock faible » — règle unique pour tout le projet */
export const SEUIL_STOCK_FAIBLE = 5;

/** Statut de stock selon la quantité */
export const statutStock = (quantite) => {
  if (quantite <= 0) return 'en_rupture';
  if (quantite <= SEUIL_STOCK_FAIBLE) return 'faible';
  return 'en_stock';
};

/** Nombre maximum de combinaisons par produit (ex. 10 couleurs × 10 tailles) */
export const MAX_COMBINAISONS = 100;

/** Clé normalisée d'une combinaison : insensible à la casse et aux espaces superflus */
const normaliser = (s) => String(s ?? '').trim().toLowerCase();
export const cleCombinaison = (valeurs) =>
  valeurs.map((v) => `${normaliser(v.nom)}=${normaliser(v.valeur)}`).join('|');

/** Libellé lisible d'une combinaison, ex. "Rouge / M" */
export const libelleCombinaison = (combinaison) =>
  (combinaison?.valeurs ?? []).map((v) => v.valeur).join(' / ');

/**
 * Prix unitaire réellement payé pour un produit (et éventuellement une combinaison).
 * Une combinaison avec son propre prix utilise sa propre promotion ; sinon elle
 * hérite du prix (et de la promotion) du produit.
 */
export const prixPaye = (produit, combinaison = null) => {
  const aPrixPropre = combinaison && combinaison.prix !== null && combinaison.prix !== undefined;
  const base  = aPrixPropre ? combinaison.prix : produit.prix;
  const promo = aPrixPropre ? combinaison.prixPromotionnel : produit.prixPromotionnel;
  return promo > 0 && promo < base ? promo : base;
};

/** Combinaison d'un produit par identifiant (null si absente) */
export const trouverCombinaison = (produit, combinaisonId) =>
  combinaisonId
    ? (produit.combinaisons ?? []).find((c) => String(c._id) === String(combinaisonId)) ?? null
    : null;

const combinaisonSchema = new mongoose.Schema(
  {
    /* Une valeur par option, dans l'ordre des `variantes` : [{ nom: 'Couleur', valeur: 'Rouge' }, …] */
    valeurs: {
      type: [
        {
          _id: false,
          nom:    { type: String, required: true, trim: true, maxlength: 50 },
          valeur: { type: String, required: true, trim: true, maxlength: 50 },
        },
      ],
      validate: [(v) => v.length > 0, 'Une combinaison doit avoir au moins une valeur.'],
    },
    /* Clé technique d'unicité (générée) */
    cle: { type: String, required: true },
    /* Référence (SKU) propre à la combinaison — facultative */
    reference: { type: String, trim: true, uppercase: true, maxlength: 60, default: '' },
    /* Prix propre ; null = prix du produit */
    prix:             { type: Number, min: 0, default: null },
    prixPromotionnel: { type: Number, min: 0, default: null },
    stock: {
      type: Number,
      required: true,
      min: [0, 'Le stock ne peut pas être négatif'],
      validate: { validator: Number.isInteger, message: 'Le stock doit être un entier' },
    },
    /* Photo propre (ex. la couleur rouge) — facultative */
    photo: { type: String, trim: true, default: null },
    /* Combinaison désactivée : visible mais non achetable */
    actif: { type: Boolean, default: true },
  },
  { _id: true }
);

const produitSchema = new mongoose.Schema(
  {
    /* ── Informations de base ───────────────────────────────────────────── */
    nom: {
      type: String,
      required: [true, 'Le nom du produit est requis'],
      trim: true,
      maxlength: [255, 'Le nom ne peut pas dépasser 255 caractères'],
    },

    /* Slug unique pour les URLs */
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    description: {
      type: String,
      required: [true, 'La description est requise'],
      maxlength: [10000, 'La description ne peut pas dépasser 10 000 caractères'],
    },

    /* Référence unique du produit (SKU) */
    reference: {
      type: String,
      required: [true, 'La référence produit est requise'],
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: [50, 'La référence ne peut pas dépasser 50 caractères'],
    },

    /* ── Médias ─────────────────────────────────────────────────────────── */

    /* Photo de couverture principale (1 seule) */
    photoCouverture: {
      type: String,
      default: null,
      trim: true,
      validate: validateurUrlMedia,
    },

    /* Variantes photos : [{ photos: ["url1","url2"] }] */
    variantesPhotos: {
      type: [
        {
          photos: {
            type: [String],
            validate: [
              {
                validator: (arr) => arr.length <= 10,
                message: 'Maximum 10 photos par variante photo',
              },
              validateurListeUrlsMedia,
            ],
            default: [],
          },
        },
      ],
      validate: {
        validator: (arr) => arr.length <= 20,
        message: 'Maximum 20 variantes photos',
      },
    },

    video: {
      type: String,
      default: null,
      trim: true,
      validate: validateurUrlMedia,
    },

    /* ── Catégorie ──────────────────────────────────────────────────────── */
    categorie: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Categorie',
      required: [true, 'La catégorie est requise'],
    },

    /* ── Vendeur propriétaire ───────────────────────────────────────────── */
    vendeur: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendeur',
      default: null,
    },

    /* ── Prix ───────────────────────────────────────────────────────────── */
    prix: {
      type: Number,
      required: [true, 'Le prix est requis'],
      min: [0, 'Le prix ne peut pas être négatif'],
    },

    /**
     * Devise des prix = devise du pays de la boutique (fixée à la création par
     * le serveur, jamais choisie par le vendeur). Bénin → XOF.
     */
    devise: { type: String, enum: CODES_DEVISES, default: DEVISE_DEFAUT },

    prixPromotionnel: {
      type: Number,
      default: null,
      min: [0, 'Le prix promotionnel ne peut pas être négatif'],
      validate: {
        validator: function (val) {
          /* Le prix promo doit être strictement inférieur au prix normal */
          if (val === null || val === undefined) return true;
          return val < this.prix;
        },
        message: 'Le prix promotionnel doit être inférieur au prix normal',
      },
    },

    /* ── Stock ──────────────────────────────────────────────────────────── */
    quantiteDisponible: {
      type: Number,
      required: [true, 'La quantité est requise'],
      min: [0, 'La quantité ne peut pas être négative'],
      validate: {
        validator: Number.isInteger,
        message: 'La quantité doit être un entier',
      },
    },

    enStock: {
      type: Boolean,
      default: true,
    },

    /* ── Variantes ──────────────────────────────────────────────────────── */
    /**
     * Exemple : [{ nom: "Taille", valeurs: ["S", "M", "L"] }]
     */
    variantes: [
      {
        nom:     { type: String, required: true, trim: true, maxlength: 50 },
        valeurs: [{ type: String, trim: true, maxlength: 50 }],
      },
    ],

    /* Combinaisons vendables (stock / prix / référence par combinaison) */
    combinaisons: {
      type: [combinaisonSchema],
      default: [],
      validate: [(v) => v.length <= MAX_COMBINAISONS, `Maximum ${MAX_COMBINAISONS} combinaisons par produit.`],
    },

    /* Dénormalisé : vrai si l'acheteur doit choisir une combinaison (maintenu par le hook) */
    aCombinaisons: { type: Boolean, default: false },

    /* ── Attributs dynamiques (issus de la catégorie) ───────────────────── */
    attributs: [
      {
        nom:    { type: String, trim: true },
        valeur: { type: String, trim: true },
      },
    ],

    /* ── Statut de stock ────────────────────────────────────────────────── */
    statut: {
      type: String,
      enum: ['en_stock', 'en_rupture', 'faible'],
      default: 'en_stock',
    },

    /* Motif de rejet renseigné par l'admin */
    motifRejet: {
      type: String,
      maxlength: 500,
      default: '',
    },

    /* Notes internes admin */
    notesAdmin: {
      type: String,
      maxlength: 500,
      default: '',
    },

    /**
     * Modération par l'administration — indépendante du stock (`statut`) :
     * un produit suspendu disparaît de toutes les pages publiques et ne peut
     * plus être acheté, quel que soit son stock. Seul l'admin peut le réactiver.
     */
    moderation: {
      statut:   { type: String, enum: ['actif', 'suspendu'], default: 'actif' },
      motif:    { type: String, trim: true, maxlength: 500, default: '' },
      par:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      modifieAt: { type: Date, default: null },
    },

    /**
     * Produit retiré du site public sans être supprimé (abonnement vendeur) :
     *  - 'abonnement' : au-delà de la limite de la formule (posé à l'échéance, levé au renouvellement) ;
     *  - 'vendeur'    : mis hors ligne volontairement par la boutique.
     * Il reste visible et modifiable dans l'espace vendeur.
     */
    masque:       { type: Boolean, default: false },
    masqueRaison: { type: String, enum: ['abonnement', 'vendeur', null], default: null },

    /* Avis clients — valeurs dénormalisées, maintenues par services/avisService.js */
    noteMoyenne: { type: Number, min: 0, max: 5, default: 0 },
    nombreAvis:  { type: Number, min: 0, default: 0 },

    /* Historique des changements de statut */
    historiqueStatut: [
      {
        statut:      { type: String, enum: ['en_stock', 'en_rupture', 'faible'] },
        modifiePar:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        raison:      { type: String, maxlength: 500 },
        modifieAt:   { type: Date, default: Date.now },
      },
    ],
  },
  {
    timestamps: true,
  }
);

/**
 * Cohérence des combinaisons avant chaque enregistrement :
 *  - chaque combinaison a exactement une valeur par option, et cette valeur existe ;
 *  - pas deux combinaisons identiques ;
 *  - prix promo < prix (celui de la combinaison ou du produit) ;
 *  - stock global = somme des stocks des combinaisons actives, statut recalculé.
 */
produitSchema.pre('validate', function () {
  const combinaisons = this.combinaisons ?? [];
  this.aCombinaisons = combinaisons.length > 0;
  if (!combinaisons.length) return;

  const options = (this.variantes ?? []).filter((v) => v.valeurs?.length);
  if (!options.length) {
    this.invalidate('combinaisons', 'Ajoutez des options (ex. Taille, Couleur) avant de créer des combinaisons.');
    return;
  }
  const valeursParOption = new Map(
    options.map((o) => [normaliser(o.nom), new Set(o.valeurs.map(normaliser))])
  );

  const cles = new Set();
  combinaisons.forEach((c, i) => {
    const libelle = libelleCombinaison(c) || `n°${i + 1}`;

    if (c.valeurs.length !== options.length) {
      this.invalidate(`combinaisons.${i}`, `La combinaison « ${libelle} » doit avoir une valeur pour chaque option.`);
      return;
    }
    const nomsVus = new Set();
    for (const v of c.valeurs) {
      const valeursAutorisees = valeursParOption.get(normaliser(v.nom));
      if (!valeursAutorisees || !valeursAutorisees.has(normaliser(v.valeur)) || nomsVus.has(normaliser(v.nom))) {
        this.invalidate(`combinaisons.${i}`, `La combinaison « ${libelle} » ne correspond pas aux options du produit.`);
        return;
      }
      nomsVus.add(normaliser(v.nom));
    }

    /* Ordre canonique = ordre des options, pour une clé stable */
    const rang = (v) => options.findIndex((o) => normaliser(o.nom) === normaliser(v.nom));
    c.valeurs = [...c.valeurs]
      .map((v) => ({ nom: v.nom, valeur: v.valeur }))
      .sort((a, b) => rang(a) - rang(b));
    c.cle = cleCombinaison(c.valeurs);

    if (cles.has(c.cle)) {
      this.invalidate(`combinaisons.${i}`, `La combinaison « ${libelle} » est en double.`);
      return;
    }
    cles.add(c.cle);

    const base = c.prix ?? this.prix;
    const promo = c.prix !== null && c.prix !== undefined ? c.prixPromotionnel : null;
    if (promo !== null && promo !== undefined && promo >= base) {
      this.invalidate(`combinaisons.${i}`, `« ${libelle} » : le prix promotionnel doit être inférieur au prix.`);
    }
  });

  const total = combinaisons.filter((c) => c.actif !== false).reduce((t, c) => t + (c.stock ?? 0), 0);
  this.quantiteDisponible = total;
  this.enStock = total > 0;
  this.statut = statutStock(total);
});

/* Index pour les recherches fréquentes */
/* Recherche plein texte en FRANÇAIS : racinisation (« chaussures » trouve
   « chaussure »), mots vides français ignorés (« de », « la »…), insensible aux
   accents. Le nom pèse plus que la description. MongoDB n'autorise qu'un index
   texte par collection : l'ancien est remplacé au démarrage (config/migrations.js). */
export const NOM_INDEX_TEXTE = 'recherche_texte_fr';
produitSchema.index(
  { nom: 'text', reference: 'text', 'combinaisons.reference': 'text', description: 'text' },
  {
    name: NOM_INDEX_TEXTE,
    default_language: 'french',
    language_override: 'langueIndexTexte', // champ inexistant : tout est indexé en français
    weights: { nom: 10, reference: 8, 'combinaisons.reference': 6, description: 2 },
  },
);
produitSchema.index({ categorie: 1, statut: 1 });
produitSchema.index({ vendeur: 1, statut: 1 });
// produitSchema.index({ slug: 1 });
// produitSchema.index({ reference: 1 });

produitSchema.index({ 'moderation.statut': 1 });
produitSchema.index({ vendeur: 1, masque: 1, updatedAt: -1 });
/* Catalogue public : produits d'un ensemble de boutiques, les plus récents d'abord */
produitSchema.index({ vendeur: 1, createdAt: -1 });

/**
 * Filtre des produits visibles par le public : en stock (ou stock faible), non suspendus
 * et non masqués. `$ne` inclut les produits créés avant ces champs (champ absent = visible).
 */
export const FILTRE_PRODUIT_PUBLIC = Object.freeze({
  statut: { $in: ['en_stock', 'faible'] },
  'moderation.statut': { $ne: 'suspendu' },
  masque: { $ne: true },
});

/** Produit suspendu par l'administration */
export const estSuspendu = (produit) => produit?.moderation?.statut === 'suspendu';

/** Produit hors ligne côté public : suspendu par l'administration ou masqué (abonnement, boutique) */
export const estRetireDuPublic = (produit) => estSuspendu(produit) || produit?.masque === true;

const Produit = mongoose.model('Produit', produitSchema);
export default Produit;
