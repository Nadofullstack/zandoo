import mongoose from 'mongoose';
import Abonnement from '../../models/Abonnement.js';
import Vendeur from '../../models/Vendeur.js';

/**
 * « Suivre la boutique » — l'utilisateur est prévenu des nouveaux produits.
 *   GET    /api/acheteur/boutiques/suivies          — mes boutiques suivies
 *   GET    /api/acheteur/boutiques/:slug/abonnement — suis-je abonné ? + nombre d'abonnés
 *   POST   /api/acheteur/boutiques/:slug/abonnement — suivre (idempotent)
 *   DELETE /api/acheteur/boutiques/:slug/abonnement — ne plus suivre (idempotent)
 */

const MAX_ABONNEMENTS = 500;

const erreurServeur = (res, contexte, erreur) => {
  console.error(`Erreur ${contexte}:`, erreur);
  return res.status(500).json({ success: false, message: 'Erreur serveur.' });
};

/** Boutique approuvée par slug (ou identifiant pour les anciennes boutiques sans slug) */
const trouverBoutique = (identifiant) => {
  const id = String(identifiant ?? '').slice(0, 100);
  const filtre = mongoose.isObjectIdOrHexString(id)
    ? { $or: [{ slug: id.toLowerCase() }, { _id: id }] }
    : { slug: id.toLowerCase() };
  return Vendeur.findOne({ ...filtre, statut: 'approuve' }).select('_id utilisateur').lean();
};

const etat = async (vendeurId, userId) => {
  const [abonne, nombreAbonnes] = await Promise.all([
    Abonnement.exists({ utilisateur: userId, vendeur: vendeurId }),
    Abonnement.countDocuments({ vendeur: vendeurId }),
  ]);
  return { abonne: !!abonne, nombreAbonnes };
};

export const getAbonnement = async (req, res) => {
  try {
    const boutique = await trouverBoutique(req.params.slug);
    if (!boutique) return res.status(404).json({ success: false, message: 'Boutique introuvable.' });
    return res.status(200).json({ success: true, data: await etat(boutique._id, req.user._id) });
  } catch (erreur) {
    return erreurServeur(res, 'getAbonnement', erreur);
  }
};

export const suivreBoutique = async (req, res) => {
  try {
    const boutique = await trouverBoutique(req.params.slug);
    if (!boutique) return res.status(404).json({ success: false, message: 'Boutique introuvable.' });
    if (String(boutique.utilisateur) === String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Vous ne pouvez pas suivre votre propre boutique.' });
    }
    if (await Abonnement.countDocuments({ utilisateur: req.user._id }) >= MAX_ABONNEMENTS) {
      return res.status(422).json({ success: false, message: `Vous suivez déjà ${MAX_ABONNEMENTS} boutiques (maximum).` });
    }

    /* Upsert : deux clics simultanés ne créent pas deux abonnements */
    await Abonnement.updateOne(
      { utilisateur: req.user._id, vendeur: boutique._id },
      { $setOnInsert: { utilisateur: req.user._id, vendeur: boutique._id } },
      { upsert: true },
    );
    return res.status(200).json({ success: true, message: 'Vous suivez cette boutique.', data: await etat(boutique._id, req.user._id) });
  } catch (erreur) {
    if (erreur?.code === 11000) {
      const boutique = await trouverBoutique(req.params.slug);
      return res.status(200).json({ success: true, data: await etat(boutique._id, req.user._id) });
    }
    return erreurServeur(res, 'suivreBoutique', erreur);
  }
};

export const nePlusSuivre = async (req, res) => {
  try {
    const boutique = await trouverBoutique(req.params.slug);
    if (!boutique) return res.status(404).json({ success: false, message: 'Boutique introuvable.' });
    await Abonnement.deleteOne({ utilisateur: req.user._id, vendeur: boutique._id });
    return res.status(200).json({ success: true, message: 'Vous ne suivez plus cette boutique.', data: await etat(boutique._id, req.user._id) });
  } catch (erreur) {
    return erreurServeur(res, 'nePlusSuivre', erreur);
  }
};

export const getBoutiquesSuivies = async (req, res) => {
  try {
    const abonnements = await Abonnement.find({ utilisateur: req.user._id })
      .sort({ createdAt: -1 })
      .limit(MAX_ABONNEMENTS)
      .populate({ path: 'vendeur', select: 'nomEntreprise slug logo adresse.ville statut' })
      .lean();

    /* Les boutiques suspendues ou supprimées n'apparaissent pas */
    const boutiques = abonnements
      .filter((a) => a.vendeur?.statut === 'approuve')
      .map((a) => ({
        _id:           a.vendeur._id,
        slug:          a.vendeur.slug ?? String(a.vendeur._id),
        nomEntreprise: a.vendeur.nomEntreprise,
        logo:          a.vendeur.logo ?? null,
        ville:         a.vendeur.adresse?.ville ?? '',
        suivieDepuis:  a.createdAt,
      }));

    return res.status(200).json({ success: true, data: { boutiques } });
  } catch (erreur) {
    return erreurServeur(res, 'getBoutiquesSuivies', erreur);
  }
};
