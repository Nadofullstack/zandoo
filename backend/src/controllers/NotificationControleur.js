import mongoose from 'mongoose';
import Notification, { CATEGORIES_NOTIFICATION, preferencesEffectives } from '../models/Notification.js';
import User from '../models/User.js';

/**
 * Notifications in-app de l'utilisateur connecté — /api/notifications.
 */

const erreurServeur = (res, contexte, erreur) => {
  console.error(`Erreur ${contexte}:`, erreur);
  return res.status(500).json({ success: false, message: 'Erreur serveur.' });
};

/* GET /?page=1&limite=20 */
export const getNotifications = async (req, res) => {
  try {
    const page   = Math.max(1, Number(req.query.page) || 1);
    const limite = Math.min(50, Math.max(1, Number(req.query.limite) || 20));
    const filtre = { destinataire: req.user._id };

    const [notifications, total, nonLues] = await Promise.all([
      Notification.find(filtre).sort({ createdAt: -1 }).skip((page - 1) * limite).limit(limite).lean(),
      Notification.countDocuments(filtre),
      Notification.countDocuments({ ...filtre, luAt: null }),
    ]);

    return res.status(200).json({
      success: true,
      data: { notifications, nonLues, pagination: { total, page, limite, totalPages: Math.ceil(total / limite) } },
    });
  } catch (erreur) {
    return erreurServeur(res, 'getNotifications', erreur);
  }
};

/* GET /non-lues */
export const getNombreNonLues = async (req, res) => {
  try {
    const nonLues = await Notification.countDocuments({ destinataire: req.user._id, luAt: null });
    return res.status(200).json({ success: true, data: { nonLues } });
  } catch (erreur) {
    return erreurServeur(res, 'getNombreNonLues', erreur);
  }
};

/* PATCH /:id/lue */
export const marquerNotificationLue = async (req, res) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ success: false, message: 'Notification introuvable.' });
    await Notification.updateOne({ _id: req.params.id, destinataire: req.user._id, luAt: null }, { $set: { luAt: new Date() } });
    return res.status(200).json({ success: true });
  } catch (erreur) {
    return erreurServeur(res, 'marquerNotificationLue', erreur);
  }
};

/* GET /preferences — préférences effectives + description des catégories */
export const getPreferences = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('preferencesNotifications').lean();
    return res.status(200).json({
      success: true,
      data: {
        preferences: preferencesEffectives(user?.preferencesNotifications),
        /* Canaux proposés par catégorie (l'interface n'affiche que ceux-là) */
        canaux: Object.fromEntries(Object.entries(CATEGORIES_NOTIFICATION).map(([c, d]) => [c, d.email ? ['app', 'email'] : ['app']])),
      },
    });
  } catch (erreur) {
    return erreurServeur(res, 'getPreferences', erreur);
  }
};

/* PUT /preferences   { messages: { app, email }, promotions: { app }, … } (partiel accepté) */
export const modifierPreferences = async (req, res) => {
  try {
    const corps = req.body ?? {};
    const maj = {};
    /* Liste blanche stricte : seules les catégories et canaux connus, en booléens */
    for (const [categorie, def] of Object.entries(CATEGORIES_NOTIFICATION)) {
      const valeur = corps[categorie];
      if (!valeur || typeof valeur !== 'object') continue;
      for (const canal of def.email ? ['app', 'email'] : ['app']) {
        if (valeur[canal] === undefined) continue;
        if (typeof valeur[canal] !== 'boolean') {
          return res.status(422).json({ success: false, message: `Valeur invalide pour ${categorie}.${canal}.` });
        }
        maj[`preferencesNotifications.${categorie}.${canal}`] = valeur[canal];
      }
    }
    if (!Object.keys(maj).length) {
      return res.status(422).json({ success: false, message: 'Aucune préférence à modifier.' });
    }

    const user = await User.findByIdAndUpdate(req.user._id, { $set: maj }, { returnDocument: 'after' })
      .select('preferencesNotifications').lean();
    return res.status(200).json({
      success: true,
      message: 'Préférences enregistrées.',
      data: { preferences: preferencesEffectives(user?.preferencesNotifications) },
    });
  } catch (erreur) {
    return erreurServeur(res, 'modifierPreferences', erreur);
  }
};

/* PATCH /tout-lire */
export const toutMarquerLu = async (req, res) => {
  try {
    await Notification.updateMany({ destinataire: req.user._id, luAt: null }, { $set: { luAt: new Date() } });
    return res.status(200).json({ success: true });
  } catch (erreur) {
    return erreurServeur(res, 'toutMarquerLu', erreur);
  }
};
