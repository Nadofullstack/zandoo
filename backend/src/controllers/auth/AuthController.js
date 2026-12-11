import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import User from '../../models/User.js';
import env from '../../config/env.js';
import { poserSession, effacerSession } from '../../services/jetonService.js';
import { envoyerLienVerification } from './CompteControleur.js';
import { deconnecterSocketsUtilisateur } from '../../realtime/socket.js';
import { trouverUtilisateurParEmail, emailDejaUtilise } from '../../utils/email.js';

/* Client Google pour vérifier les tokens envoyés depuis le frontend */
const googleClient = new OAuth2Client(env.google.clientId);

/**
 * Empreinte bcrypt factice : comparée quand le compte n'existe pas, pour que le
 * temps de réponse ne révèle pas si une adresse est inscrite (énumération de comptes).
 */
const EMPREINTE_FACTICE = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 12);

/** Mot de passe aléatoire pour les comptes créés via Google (jamais communiqué) */
const motDePasseAleatoire = () => crypto.randomBytes(32).toString('hex');

const ECHEC_CONNEXION = { success: false, message: 'Identifiants incorrects.' };

/**
 * Compte livreur pas encore activé : le mot de passe temporaire reçu par e-mail
 * ne doit jamais ouvrir de session. Il sert uniquement, avec le lien d'activation,
 * à choisir un mot de passe définitif.
 */
const ACTIVATION_REQUISE = {
  success: false,
  code:    'ACTIVATION_REQUISE',
  message: "Votre compte n'est pas encore activé. Utilisez le lien d'activation reçu par e-mail pour choisir votre mot de passe, ou demandez une nouvelle invitation.",
};

/** Construit l'objet user à retourner dans les réponses auth */
const buildUserPayload = (user) => ({
  id:         user._id,
  fullName:   user.fullName,
  email:      user.email,
  phone:      user.phone,
  role:       user.role,
  estVendeur: user.estVendeur ?? false,
  emailVerifie: user.isVerified ?? false,
});

/**
 * POST /api/auth/google
 * Authentifie ou crée un compte via Google OAuth.
 */
export const googleLogin = async (req, res) => {
  try {
    const { credential } = req.body;

    if (!credential) {
      return res.status(400).json({
        success: false,
        message: 'Token Google manquant.',
      });
    }

    const ticket = await googleClient.verifyIdToken({
      idToken:  credential,
      audience: env.google.clientId,
    });

    const payload = ticket.getPayload();
    const { email, name, sub: googleId, picture, email_verified: emailVerifie } = payload;

    /* Sans adresse vérifiée par Google, on ne peut pas rattacher le compte à cet e-mail */
    if (!email || !emailVerifie) {
      return res.status(401).json({ success: false, message: 'Votre adresse Google doit être vérifiée.' });
    }

    /* Retrouve aussi les anciens comptes Gmail enregistrés sans points (pas de doublon) */
    let user = await trouverUtilisateurParEmail(email, { select: '+password +mustChangePassword' });

    if (!user) {
      user = await User.create({
        fullName: name,
        email:    email.toLowerCase(),
        phone:    '',
        password: motDePasseAleatoire(),
        googleId,
        avatar:   picture,
        isVerified: true, // adresse vérifiée par Google (email_verified)
      });
    } else {
      if (!user.isActive) {
        return res.status(403).json({ success: false, message: 'Compte suspendu. Contactez le support.' });
      }
      /* Livreur non activé : Google ne remplace pas l'étape d'activation */
      if (user.mustChangePassword) {
        return res.status(403).json(ACTIVATION_REQUISE);
      }
      let modifie = false;
      let sessionsRevoquees = false;

      /* Assainissement des comptes créés autrefois avec l'identifiant Google comme mot de passe */
      if (user.googleId && await user.comparePassword(user.googleId)) {
        user.password = motDePasseAleatoire();
        modifie = true;
      }

      /* Prise de contrôle préalable (« pre-account takeover ») : un compte dont l'adresse
         n'a jamais été confirmée a pu être créé par un tiers avec l'e-mail de la victime.
         Google prouve que c'est la victime qui arrive : on retire au créateur inconnu
         son mot de passe et ses sessions avant de rattacher le compte. */
      if (!user.isVerified) {
        user.password = motDePasseAleatoire();
        user.versionSession = (user.versionSession ?? 0) + 1;
        user.reinitialisationHash = undefined;
        user.reinitialisationExp  = undefined;
        sessionsRevoquees = true;
        modifie = true;
      }

      if (!user.googleId || !user.isVerified) {
        user.googleId = user.googleId || googleId;
        user.isVerified = true; // Google garantit la propriété de l'adresse
        modifie = true;
      }

      if (modifie) await user.save();
      if (sessionsRevoquees) deconnecterSocketsUtilisateur(user._id);
    }

    poserSession(res, user);

    return res.status(200).json({
      success: true,
      message: 'Connexion Google réussie.',
      data:    { user: buildUserPayload(user) },
    });
  } catch (error) {
    console.error('Erreur googleLogin:', error);
    return res.status(401).json({
      success: false,
      message: 'Token Google invalide ou expiré.',
    });
  }
};

/**
 * POST /api/auth/login
 * Authentifie un utilisateur existant avec son e-mail et son mot de passe.
 */
export const login = async (req, res) => {
  try {
    const { identifier, password } = req.body;

    /* Connexion par e-mail uniquement : l'e-mail est l'identifiant unique d'un compte.
       Le téléphone, partageable entre comptes, ne permet plus de se connecter.
       (identifier est validé comme chaîne e-mail par loginValidators.)
       Les anciens comptes Gmail enregistrés sans points restent accessibles. */
    const user = await trouverUtilisateurParEmail(identifier, { select: '+password +mustChangePassword' });

    /* Même réponse et même coût de calcul que le compte existe ou non */
    if (!user) {
      await bcrypt.compare(String(password), EMPREINTE_FACTICE);
      return res.status(401).json(ECHEC_CONNEXION);
    }

    const motDePasseValide = await user.comparePassword(password);

    /* Un identifiant Google n'est jamais un mot de passe valide (anciens comptes Google) */
    if (!motDePasseValide || (user.googleId && password === user.googleId)) {
      return res.status(401).json(ECHEC_CONNEXION);
    }

    /* Le statut n'est révélé qu'au titulaire du compte (mot de passe correct) */
    if (!user.isActive) {
      return res.status(403).json({ success: false, message: 'Compte suspendu. Contactez le support.' });
    }

    /* Mot de passe temporaire (livreur invité) : il n'ouvre jamais de session */
    if (user.mustChangePassword) {
      return res.status(403).json(ACTIVATION_REQUISE);
    }

    poserSession(res, user);

    return res.status(200).json({
      success: true,
      message: 'Connexion réussie.',
      data:    { user: buildUserPayload(user) },
    });
  } catch (error) {
    console.error('Erreur login:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur. Veuillez réessayer.',
    });
  }
};

/**
 * POST /api/auth/logout
 * Déconnecte l'utilisateur en vidant le cookie JWT httpOnly.
 */
export const logout = async (_req, res) => {
  effacerSession(res);
  return res.status(200).json({ success: true, message: 'Déconnexion réussie.' });
};

/**
 * POST /api/auth/register
 * Crée un nouveau compte acheteur.
 */
export const register = async (req, res) => {
  try {
    const { fullName, email, phone, password } = req.body;

    /* Refuse aussi jean.dupont@gmail.com si un ancien compte jeandupont@gmail.com existe */
    if (await emailDejaUtilise(email)) {
      return res.status(409).json({
        success: false,
        message: 'Un compte avec cette adresse e-mail existe déjà.',
        errors: [{ field: 'email', message: 'Adresse e-mail déjà utilisée.' }],
      });
    }

    const user = await User.create({ fullName, email, phone, password });

    poserSession(res, user);

    /* Vérification de l'adresse : best-effort (le compte reste utilisable) */
    envoyerLienVerification(user).catch((e) => console.error('E-mail de vérification:', e.message));

    return res.status(201).json({
      success: true,
      message: 'Compte créé avec succès.',
      data:    { user: buildUserPayload(user) },
    });
  } catch (error) {
    console.error('Erreur register:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur. Veuillez réessayer.',
    });
  }
};

/**
 * GET /api/auth/me
 * Retourne le profil frais de l'utilisateur connecté depuis la base.
 * Permet de rafraîchir la session localStorage sans se reconnecter
 * (utile après approbation de boutique par l'admin).
 */
export const getMe = async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      data:    { user: buildUserPayload(req.user) },
    });
  } catch (error) {
    console.error('Erreur getMe:', error);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * PUT /api/auth/me
 * Met à jour le profil de l'utilisateur connecté (fullName, phone).
 * L'email et le rôle ne sont pas modifiables ici.
 */
export const updateMe = async (req, res) => {
  try {
    /* fullName et phone sont validés (type, longueur, format) par updateMeValidators */
    const { fullName, phone } = req.body;

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { fullName, phone: typeof phone === 'string' ? phone : '' },
      { returnDocument: 'after', runValidators: true }
    );

    return res.status(200).json({
      success: true,
      message: 'Profil mis à jour avec succès.',
      data:    { user: buildUserPayload(user) },
    });
  } catch (error) {
    console.error('Erreur updateMe:', error);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};
