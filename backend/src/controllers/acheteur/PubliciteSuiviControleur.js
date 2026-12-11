import mongoose from 'mongoose';
import Publicite from '../../models/Publicite.js';
import { adresseVisiteur, creerDedoublonneur } from '../../utils/dedoublonneur.js';

/**
 * Mesure d'audience des campagnes (public, sans authentification).
 *   POST /api/acheteur/publicites/impressions   { ids: [...] }  — campagnes réellement vues
 *   POST /api/acheteur/publicites/:id/clic
 *
 * Anti-gonflage : une impression est comptée au plus une fois par visiteur et par
 * campagne toutes les 30 min, un clic une fois par heure (en plus de la limite de
 * débit des routes). Le client déduplique aussi par session.
 * Réponse 204 : rien à renvoyer, et un échec ne doit jamais gêner la navigation.
 */

const MAX_LOT = 20;

const impressionNouvelle = creerDedoublonneur({ dureeMs: 30 * 60 * 1000 });
const clicNouveau        = creerDedoublonneur({ dureeMs: 60 * 60 * 1000 });

export const enregistrerImpressions = async (req, res) => {
  try {
    const visiteur = adresseVisiteur(req);
    const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : [])
      .filter((id) => typeof id === 'string' && mongoose.isValidObjectId(id)))]
      .slice(0, MAX_LOT)
      .filter((id) => impressionNouvelle(`${visiteur}:${id}`));

    if (ids.length) {
      await Publicite.updateMany({ _id: { $in: ids }, statut: 'active' }, { $inc: { impressions: 1 } });
    }
    return res.status(204).end();
  } catch (erreur) {
    console.error('Erreur enregistrerImpressions:', erreur.message);
    return res.status(204).end();
  }
};

export const enregistrerClic = async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.isValidObjectId(id) && clicNouveau(`${adresseVisiteur(req)}:${id}`)) {
      await Publicite.updateOne({ _id: id, statut: 'active' }, { $inc: { clics: 1 } });
    }
    return res.status(204).end();
  } catch (erreur) {
    console.error('Erreur enregistrerClic:', erreur.message);
    return res.status(204).end();
  }
};
