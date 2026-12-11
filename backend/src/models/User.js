import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

/** Nombre maximum d'adresses enregistrées par utilisateur */
export const MAX_ADRESSES = 10;

/* ── Carnet d'adresses de livraison ─────────────────────────────────────── */
const adresseSchema = new mongoose.Schema(
  {
    libelle:      { type: String, trim: true, maxlength: 40, default: '' },   // ex: "Maison", "Bureau"
    nomComplet:   { type: String, required: true, trim: true, maxlength: 100 },
    telephone:    { type: String, required: true, trim: true, maxlength: 30 },
    ville:        { type: String, required: true, trim: true, maxlength: 100 },
    quartier:     { type: String, trim: true, maxlength: 100, default: '' },
    rue:          { type: String, trim: true, maxlength: 200, default: '' },
    pays:         { type: String, trim: true, maxlength: 100, default: 'Bénin' },
    instructions: { type: String, trim: true, maxlength: 300, default: '' },
    parDefaut:    { type: Boolean, default: false },
  },
  { _id: true, timestamps: true }
);

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Le nom complet est requis'],
      trim: true,
      minlength: [2, 'Le nom doit contenir au moins 2 caractères'],
      maxlength: [100, 'Le nom ne peut pas dépasser 100 caractères'],
    },
    email: {
      type: String,
      required: [true, "L'adresse e-mail est requise"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Adresse e-mail invalide'],
    },
    phone: {
      type: String,
      /* Non obligatoire pour les comptes créés via Google OAuth */
      required: false,
      default: '',
      trim: true,
      maxlength: [30, 'Numéro de téléphone trop long'],
      /* Volontairement NON unique : seul l'e-mail identifie un compte.
         Le téléphone ne sert jamais à se connecter. */
    },
    password: {
      type: String,
      required: [true, 'Le mot de passe est requis'],
      minlength: [8, 'Le mot de passe doit contenir au moins 8 caractères'],
      select: false, // jamais retourné dans les requêtes par défaut
    },
    role: {
      type: String,
      enum: ['acheteur', 'vendeur', 'livreur', 'admin'],
      default: 'acheteur',
    },

    /**
     * Indique qu'un acheteur possède aussi une boutique approuvée.
     * Un user peut être à la fois acheteur et vendeur.
     * role reste 'acheteur' ; estVendeur = true donne accès à l'espace vendeur.
     */
    estVendeur: {
      type: Boolean,
      default: false,
    },

    isVerified: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    /* Identifiant Google — présent uniquement pour les comptes créés via OAuth */
    googleId: {
      type: String,
      default: null,
    },
    /* URL de l'avatar Google */
    avatar: {
      type: String,
      default: null,
    },

    /* Carnet d'adresses de livraison (une seule marquée parDefaut) */
    adresses: {
      type: [adresseSchema],
      default: [],
      validate: [(v) => v.length <= MAX_ADRESSES, `Maximum ${MAX_ADRESSES} adresses.`],
    },

    /* ── Préférences de notification (voir CATEGORIES_NOTIFICATION) ──
       Champ absent (anciens comptes) = valeurs par défaut. Les notifications
       de commande et de compte ne sont pas désactivables. */
    preferencesNotifications: {
      type: new mongoose.Schema(
        {
          messages:   { app: { type: Boolean, default: true }, email: { type: Boolean, default: true } },
          avis:       { app: { type: Boolean, default: true }, email: { type: Boolean, default: false } },
          promotions: { app: { type: Boolean, default: true } },
          nouveautes: { app: { type: Boolean, default: true } },
        },
        { _id: false },
      ),
      default: () => ({}),
    },

    /* ── Sécurité du compte ───────────────────────────────────────
       versionSession est inscrite dans chaque JWT : l'incrémenter invalide
       immédiatement toutes les sessions ouvertes (changement de mot de passe,
       « se déconnecter de partout »). Les jetons e-mail sont stockés hachés. */
    versionSession:       { type: Number, default: 0 },
    motDePasseModifieAt:  { type: Date, default: null },

    reinitialisationHash: { type: String, default: undefined, select: false },
    reinitialisationExp:  { type: Date,   default: undefined, select: false },

    verificationEmailHash: { type: String, default: undefined, select: false },
    verificationEmailExp:  { type: Date,   default: undefined, select: false },

    /* ── Champs pour le flux d'activation livreur ───────────────── */

    /** Indique que le livreur doit changer son mot de passe à la prochaine connexion */
    mustChangePassword: {
      type: Boolean,
      default: false,
      select: false,
    },

    /** Empreinte SHA-256 du jeton d'activation livreur (le jeton en clair n'existe que dans l'e-mail) */
    activationToken: {
      type: String,
      default: undefined,
      select: false,
    },

    /** Date d'expiration du token d'activation (48h) */
    activationTokenExp: {
      type: Date,
      default: undefined,
      select: false,
    },
  },
  {
    timestamps: true, // ajoute createdAt et updatedAt automatiquement
  }
);

/**
 * Hook pre-save : hache le mot de passe avant chaque enregistrement.
 * Ne s'exécute que si le champ password a été modifié.
 * Avec Mongoose 7+, un hook async ne doit pas appeler next() manuellement.
 */
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

/**
 * Méthode d'instance : compare un mot de passe en clair avec le hash stocké.
 * Retourne true si les mots de passe correspondent.
 */
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.model('User', userSchema);
export default User;
