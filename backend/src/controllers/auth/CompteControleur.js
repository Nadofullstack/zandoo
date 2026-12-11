import User from '../../models/User.js';
import {
  envoyerAlerteMotDePasse,
  envoyerEmailReinitialisation,
  envoyerEmailVerification,
} from '../../services/emailService.js';
import { genererJetonUnique, hacherJeton, lienFront, poserSession } from '../../services/jetonService.js';
import { deconnecterSocketsUtilisateur } from '../../realtime/socket.js';
import { trouverUtilisateurParEmail } from '../../utils/email.js';

/**
 * Sécurité du compte (un seul compte par adresse, acheteur et/ou vendeur) :
 * vérification d'e-mail, mot de passe oublié, changement de mot de passe,
 * déconnexion des autres appareils.
 *
 * Principes :
 *  - jetons e-mail aléatoires, stockés hachés, à durée limitée et usage unique ;
 *  - réponses identiques que l'adresse existe ou non (pas d'énumération) ;
 *  - tout changement de mot de passe révoque les autres sessions et alerte par e-mail.
 */

const DUREE_VERIFICATION_MS     = 24 * 60 * 60 * 1000;
const DUREE_REINITIALISATION_MS = 30 * 60 * 1000;

/** Même règle qu'à l'inscription : 8 caractères, majuscule, minuscule, chiffre */
const REGLE_MOT_DE_PASSE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,128}$/;
const MESSAGE_REGLE = 'Le mot de passe doit contenir au moins 8 caractères, dont une majuscule, une minuscule et un chiffre.';

const MESSAGE_OUBLI = 'Si un compte existe avec cette adresse, vous allez recevoir un e-mail contenant un lien de réinitialisation.';

const erreurServeur = (res, contexte, erreur) => {
  console.error(`Erreur ${contexte}:`, erreur);
  return res.status(500).json({ success: false, message: 'Erreur serveur. Veuillez réessayer.' });
};

/** Révoque toutes les sessions existantes du compte (les JWT antérieurs deviennent invalides). */
const revoquerSessions = (user) => {
  user.versionSession = (user.versionSession ?? 0) + 1;
};

/** Après enregistrement : coupe les connexions temps réel ouvertes avec l'ancien jeton */
/* Léger délai : l'appareil courant reçoit d'abord son nouveau cookie, puis se reconnecte avec. */
const couperTempsReel = (user) => setTimeout(() => deconnecterSocketsUtilisateur(user._id), 1500);

/** Génère un lien de vérification et l'envoie (utilisé aussi à l'inscription). */
export async function envoyerLienVerification(user) {
  const { jeton, empreinte } = genererJetonUnique();
  await User.updateOne(
    { _id: user._id },
    { $set: { verificationEmailHash: empreinte, verificationEmailExp: new Date(Date.now() + DUREE_VERIFICATION_MS) } },
  );
  await envoyerEmailVerification({ email: user.email, nom: user.fullName, lien: lienFront(`/verifier-email/${jeton}`) });
}

/* ─────────────────────────────────────────────────────────────────────────────
   POST /api/auth/verification-email   (connecté) — renvoyer le lien
───────────────────────────────────────────────────────────────────────────── */
export const renvoyerVerification = async (req, res) => {
  try {
    if (req.user.isVerified) {
      return res.status(200).json({ success: true, message: 'Votre adresse e-mail est déjà confirmée.' });
    }
    await envoyerLienVerification(req.user);
    return res.status(200).json({ success: true, message: `Un lien de confirmation a été envoyé à ${req.user.email}.` });
  } catch (erreur) {
    return erreurServeur(res, 'renvoyerVerification', erreur);
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   POST /api/auth/verifier-email   { token }
───────────────────────────────────────────────────────────────────────────── */
export const verifierEmail = async (req, res) => {
  try {
    const jeton = String(req.body?.token ?? '');
    if (!/^[a-f0-9]{64}$/.test(jeton)) {
      return res.status(400).json({ success: false, message: 'Lien de confirmation invalide.' });
    }

    const user = await User.findOneAndUpdate(
      { verificationEmailHash: hacherJeton(jeton), verificationEmailExp: { $gt: new Date() } },
      { $set: { isVerified: true }, $unset: { verificationEmailHash: 1, verificationEmailExp: 1 } },
      { returnDocument: 'after' },
    );

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Ce lien a expiré ou a déjà été utilisé. Demandez un nouveau lien depuis votre compte.',
      });
    }

    return res.status(200).json({ success: true, message: 'Votre adresse e-mail est confirmée. Merci !' });
  } catch (erreur) {
    return erreurServeur(res, 'verifierEmail', erreur);
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   POST /api/auth/mot-de-passe-oublie   { email }
   Réponse identique dans tous les cas (aucune information sur l'existence du compte).
───────────────────────────────────────────────────────────────────────────── */
export const motDePasseOublie = async (req, res) => {
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();

    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      /* Inclut les anciens comptes Gmail enregistrés sans points ; le lien part
         toujours à l'adresse enregistrée sur le compte, jamais à celle tapée */
      const user = await trouverUtilisateurParEmail(email, {
        select: '_id email fullName role',
        filtre: { isActive: true },
      });
      if (user) {
        const { jeton, empreinte } = genererJetonUnique();
        await User.updateOne(
          { _id: user._id },
          { $set: { reinitialisationHash: empreinte, reinitialisationExp: new Date(Date.now() + DUREE_REINITIALISATION_MS) } },
        );
        /* Envoi sans attente : le temps de réponse ne révèle pas l'existence du compte */
        envoyerEmailReinitialisation({
          email: user.email,
          nom:   user.fullName,
          lien:  lienFront(`/reinitialiser-mot-de-passe/${jeton}`),
        }).catch((e) => console.error('E-mail de réinitialisation:', e.message));
      }
    }

    return res.status(200).json({ success: true, message: MESSAGE_OUBLI });
  } catch (erreur) {
    return erreurServeur(res, 'motDePasseOublie', erreur);
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   POST /api/auth/reinitialiser-mot-de-passe   { token, motDePasse }
───────────────────────────────────────────────────────────────────────────── */
export const reinitialiserMotDePasse = async (req, res) => {
  try {
    const jeton = String(req.body?.token ?? '');
    const motDePasse = String(req.body?.motDePasse ?? '');

    if (!/^[a-f0-9]{64}$/.test(jeton)) {
      return res.status(400).json({ success: false, message: 'Lien de réinitialisation invalide.' });
    }
    if (!REGLE_MOT_DE_PASSE.test(motDePasse)) {
      return res.status(422).json({ success: false, message: MESSAGE_REGLE });
    }

    const user = await User.findOne({
      reinitialisationHash: hacherJeton(jeton),
      reinitialisationExp:  { $gt: new Date() },
    }).select('+reinitialisationHash +reinitialisationExp');

    if (!user) {
      return res.status(400).json({ success: false, message: 'Ce lien a expiré ou a déjà été utilisé. Faites une nouvelle demande.' });
    }

    user.password = motDePasse;            // haché par le hook pre-save
    user.reinitialisationHash = undefined; // usage unique
    user.reinitialisationExp  = undefined;
    user.motDePasseModifieAt  = new Date();
    user.mustChangePassword   = false;
    /* Recevoir le lien prouve la possession de l'adresse */
    user.isVerified = true;
    revoquerSessions(user);
    await user.save();
    couperTempsReel(user);

    envoyerAlerteMotDePasse({ email: user.email, nom: user.fullName, lienReinitialisation: lienFront('/mot-de-passe-oublie') })
      .catch((e) => console.error('Alerte mot de passe:', e.message));

    return res.status(200).json({ success: true, message: 'Votre mot de passe a été modifié. Vous pouvez vous connecter.' });
  } catch (erreur) {
    return erreurServeur(res, 'reinitialiserMotDePasse', erreur);
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   PUT /api/auth/mot-de-passe   (connecté)   { motDePasseActuel, nouveauMotDePasse }
   Les autres appareils sont déconnectés ; l'appareil courant reste connecté.
───────────────────────────────────────────────────────────────────────────── */
export const changerMotDePasse = async (req, res) => {
  try {
    const actuel  = String(req.body?.motDePasseActuel ?? '');
    const nouveau = String(req.body?.nouveauMotDePasse ?? '');

    if (!REGLE_MOT_DE_PASSE.test(nouveau)) {
      return res.status(422).json({ success: false, message: MESSAGE_REGLE, errors: [{ field: 'nouveauMotDePasse', message: MESSAGE_REGLE }] });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!(await user.comparePassword(actuel))) {
      return res.status(401).json({
        success: false,
        message: 'Mot de passe actuel incorrect.',
        errors: [{ field: 'motDePasseActuel', message: 'Mot de passe actuel incorrect.' }],
      });
    }
    if (await user.comparePassword(nouveau)) {
      return res.status(422).json({
        success: false,
        message: 'Le nouveau mot de passe doit être différent de l’actuel.',
        errors: [{ field: 'nouveauMotDePasse', message: 'Choisissez un mot de passe différent.' }],
      });
    }

    user.password = nouveau;
    user.motDePasseModifieAt = new Date();
    revoquerSessions(user);
    await user.save();
    couperTempsReel(user);

    /* Nouvelle session pour l'appareil courant (les autres sont révoquées) */
    poserSession(res, user);

    envoyerAlerteMotDePasse({ email: user.email, nom: user.fullName, lienReinitialisation: lienFront('/mot-de-passe-oublie') })
      .catch((e) => console.error('Alerte mot de passe:', e.message));

    return res.status(200).json({ success: true, message: 'Mot de passe modifié. Vos autres appareils ont été déconnectés.' });
  } catch (erreur) {
    return erreurServeur(res, 'changerMotDePasse', erreur);
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   POST /api/auth/deconnexion-autres-appareils   (connecté)
───────────────────────────────────────────────────────────────────────────── */
export const deconnecterAutresAppareils = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    revoquerSessions(user);
    await user.save();
    couperTempsReel(user);
    poserSession(res, user);
    return res.status(200).json({ success: true, message: 'Tous vos autres appareils ont été déconnectés.' });
  } catch (erreur) {
    return erreurServeur(res, 'deconnecterAutresAppareils', erreur);
  }
};
