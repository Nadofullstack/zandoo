import User    from '../../models/User.js';
import Livreur from '../../models/Livreur.js';
import { poserSession, hacherJeton } from '../../services/jetonService.js';

const REGEX_MDP_FORT = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/;

/** Jeton d'activation : 32 octets aléatoires en hexadécimal (voir genererJetonUnique) */
const FORMAT_JETON = /^[a-f0-9]{64}$/;

const LIEN_INVALIDE = { success: false, message: 'Ce lien d\'activation est invalide ou a expiré.' };

/**
 * Filtre de recherche d'un compte livreur par jeton d'activation.
 * Seule l'empreinte SHA-256 du jeton est stockée en base : une fuite de la base
 * (sauvegarde, accès en lecture) ne permet pas d'utiliser les liens en cours.
 * Retourne null si le jeton n'a pas le bon format (inutile d'interroger la base).
 */
const filtreJetonActivation = (token) => {
  if (typeof token !== 'string' || !FORMAT_JETON.test(token)) return null;
  return {
    activationToken:    hacherJeton(token),
    activationTokenExp: { $gt: new Date() },
    role:               'livreur',
  };
};


/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/livreur/activation/:token/verifier
   Vérifie la validité du token d'activation sans consommer le token.
───────────────────────────────────────────────────────────────────────────── */
export const verifierTokenActivation = async (req, res) => {
  try {
    const filtre = filtreJetonActivation(req.params.token);
    const utilisateur = filtre
      ? await User.findOne(filtre).select('fullName email activationTokenExp')
      : null;

    if (!utilisateur) {
      return res.status(400).json(LIEN_INVALIDE);
    }

    return res.status(200).json({
      success: true,
      data: {
        nomComplet:  utilisateur.fullName,
        email:       utilisateur.email,
        expireAt:    utilisateur.activationTokenExp,
      },
    });
  } catch (erreur) {
    console.error('Erreur verifierTokenActivation:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   POST /api/livreur/activation/:token/changer-mot-de-passe
   Première connexion — changement du mot de passe temporaire.
───────────────────────────────────────────────────────────────────────────── */
export const changerMotDePasseInitial = async (req, res) => {
  try {
    const { motDePasseTemp, nouveauMotDePasse, confirmationMotDePasse } = req.body ?? {};

    /* Validation des champs (chaînes uniquement : un tableau ou un objet ferait planter bcrypt) */
    if (
      typeof motDePasseTemp !== 'string' || typeof nouveauMotDePasse !== 'string'
      || typeof confirmationMotDePasse !== 'string'
      || !motDePasseTemp || !nouveauMotDePasse || !confirmationMotDePasse
      || motDePasseTemp.length > 128
    ) {
      return res.status(422).json({
        success: false,
        message: 'Tous les champs sont obligatoires.',
      });
    }

    if (nouveauMotDePasse !== confirmationMotDePasse) {
      return res.status(422).json({
        success: false,
        message: 'Les mots de passe ne correspondent pas.',
        errors: [{ field: 'confirmationMotDePasse', message: 'Les mots de passe ne correspondent pas.' }],
      });
    }

    if (!REGEX_MDP_FORT.test(nouveauMotDePasse)) {
      return res.status(422).json({
        success: false,
        message: 'Le mot de passe doit contenir entre 8 et 128 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.',
        errors: [{ field: 'nouveauMotDePasse', message: 'Mot de passe trop faible.' }],
      });
    }

    /* Récupération de l'utilisateur via le token */
    const filtre = filtreJetonActivation(req.params.token);
    const utilisateur = filtre
      ? await User.findOne(filtre).select('+password +mustChangePassword +activationToken +activationTokenExp')
      : null;

    if (!utilisateur) {
      return res.status(400).json({
        success: false,
        message: 'Ce lien d\'activation est invalide ou a expiré. Contactez votre administrateur.',
      });
    }

    /* Vérification du mot de passe temporaire */
    const mdpTempValide = await utilisateur.comparePassword(motDePasseTemp);
    if (!mdpTempValide) {
      return res.status(401).json({
        success: false,
        message: 'Le mot de passe temporaire est incorrect.',
        errors: [{ field: 'motDePasseTemp', message: 'Mot de passe temporaire incorrect.' }],
      });
    }

    /* Mise à jour */
    utilisateur.password           = nouveauMotDePasse;
    utilisateur.mustChangePassword = false;
    utilisateur.activationToken    = undefined;
    utilisateur.activationTokenExp = undefined;
    utilisateur.isVerified         = true;
    utilisateur.motDePasseModifieAt = new Date();
    /* Toute session antérieure (mot de passe temporaire) devient invalide */
    utilisateur.versionSession     = (utilisateur.versionSession ?? 0) + 1;
    await utilisateur.save();

    /* Connexion automatique après le changement */
    /* Le jeton vit uniquement dans le cookie httpOnly (jamais dans le corps de réponse) */
    poserSession(res, utilisateur);

    return res.status(200).json({
      success: true,
      message: 'Mot de passe changé avec succès. Vous êtes maintenant connecté.',
      data: {
        user: {
          id:       utilisateur._id,
          fullName: utilisateur.fullName,
          email:    utilisateur.email,
          role:     utilisateur.role,
        },
      },
    });
  } catch (erreur) {
    console.error('Erreur changerMotDePasseInitial:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   PUT /api/livreur/profil
   Complétion du profil livreur — requiert d'être connecté (protect).
───────────────────────────────────────────────────────────────────────────── */
export const completerProfil = async (req, res) => {
  try {
    /* Chaînes uniquement, longueur bornée : un tableau/objet ferait planter .trim() */
    const texte = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const telephone     = texte(req.body?.telephone, 30);
    const typeVehicule  = texte(req.body?.typeVehicule, 20);
    const numeroplaque  = texte(req.body?.numeroplaque, 20).toUpperCase();
    const villeService  = texte(req.body?.villeService, 100);
    const zonelivraison = texte(req.body?.zonelivraison, 200);

    /* Validation des champs obligatoires */
    const champsManquants = [];
    if (!telephone)     champsManquants.push('telephone');
    if (!typeVehicule)  champsManquants.push('typeVehicule');
    if (!villeService)  champsManquants.push('villeService');
    if (!zonelivraison) champsManquants.push('zonelivraison');

    if (champsManquants.length > 0) {
      return res.status(422).json({
        success: false,
        message: `Champs obligatoires manquants : ${champsManquants.join(', ')}.`,
        errors:  champsManquants.map((c) => ({ field: c, message: 'Ce champ est obligatoire.' })),
      });
    }

    if (!['moto', 'velo', 'voiture', 'camionnette', 'autre'].includes(typeVehicule)) {
      return res.status(422).json({
        success: false,
        message: 'Type de véhicule invalide.',
        errors: [{ field: 'typeVehicule', message: 'Valeur invalide.' }],
      });
    }

    if (!/^\+?[0-9\s\-().]{7,25}$/.test(telephone)) {
      return res.status(422).json({
        success: false,
        message: 'Numéro de téléphone invalide.',
        errors: [{ field: 'telephone', message: 'Numéro de téléphone invalide.' }],
      });
    }

    const actuel = await Livreur.findOne({ utilisateur: req.user._id }).select('statut profilComplete').lean();
    if (!actuel) {
      return res.status(404).json({ success: false, message: 'Profil livreur introuvable.' });
    }

    const miseAJour = {
      telephone,
      typeVehicule,
      numeroplaque:   numeroplaque || null,
      villeService,
      zonelivraison,
      profilComplete: true,
    };
    /* Le livreur ne choisit pas son statut : seule la toute première complétion
       d'un profil « en attente » l'active. Un statut posé ensuite par le vendeur
       ou l'admin (remis en attente, suspendu) n'est jamais annulé par le livreur. */
    if (!actuel.profilComplete && actuel.statut === 'en_attente') {
      miseAJour.statut = 'actif';
    }

    /* Mise à jour du profil Livreur (filtre sur l'état lu : pas de course avec un changement de statut) */
    const livreur = await Livreur.findOneAndUpdate(
      { _id: actuel._id, statut: actuel.statut },
      miseAJour,
      { returnDocument: 'after', runValidators: true }
    ).populate('utilisateur', 'fullName email phone').lean();

    if (!livreur) {
      return res.status(409).json({ success: false, message: 'Votre profil a été modifié entre-temps. Réessayez.' });
    }

    /* Met à jour le téléphone sur l'utilisateur si vide */
    if (!req.user.phone) {
      await User.findByIdAndUpdate(req.user._id, { phone: telephone });
    }

    return res.status(200).json({
      success: true,
      message: 'Profil complété avec succès. Bienvenue sur ZANDOO !',
      data: { livreur },
    });
  } catch (erreur) {
    console.error('Erreur completerProfil:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/livreur/profil
   Récupère le profil du livreur connecté.
───────────────────────────────────────────────────────────────────────────── */
export const getMonProfil = async (req, res) => {
  try {
    const livreur = await Livreur.findOne({ utilisateur: req.user._id })
      .populate('utilisateur', 'fullName email phone avatar isVerified')
      .lean();

    if (!livreur) {
      return res.status(404).json({ success: false, message: 'Profil livreur introuvable.' });
    }

    return res.status(200).json({ success: true, data: { livreur } });
  } catch (erreur) {
    console.error('Erreur getMonProfil:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};
