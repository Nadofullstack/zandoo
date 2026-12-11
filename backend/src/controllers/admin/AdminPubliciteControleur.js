import Publicite from '../../models/Publicite.js';
import Produit from '../../models/Produit.js';
import Vendeur from '../../models/Vendeur.js';
import { validationResult } from 'express-validator';
import { lirePagination } from '../../utils/pagination.js';

function getErreurs(req) {
  const e = validationResult(req);
  return e.isEmpty() ? null : e.array();
}

/** 422 avec un message lisible (le premier problème) en plus du détail par champ */
const refuser = (res, errs) =>
  res.status(422).json({ success: false, message: errs[0]?.msg ?? 'Données invalides.', errors: errs });

/**
 * Passe en « expirée » les campagnes dont la période est terminée,
 * pour que les listes et compteurs de l'admin reflètent la réalité.
 */
const expirerCampagnesTerminees = () =>
  Publicite.updateMany(
    { statut: { $in: ['active', 'pausee'] }, dateFin: { $lt: new Date() } },
    { $set: { statut: 'expiree' } },
  );

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/admin/publicites/statistiques
───────────────────────────────────────────────────────────────────────────── */
export const getStatistiquesPublicites = async (_req, res) => {
  try {
    await expirerCampagnesTerminees();
    const [brouillons, actives, pausees, expirees, total] = await Promise.all([
      Publicite.countDocuments({ statut: 'brouillon' }),
      Publicite.countDocuments({ statut: 'active'    }),
      Publicite.countDocuments({ statut: 'pausee'    }),
      Publicite.countDocuments({ statut: 'expiree'   }),
      Publicite.countDocuments(),
    ]);

    const aggr = await Publicite.aggregate([
      { $group: { _id: null, impressions: { $sum: '$impressions' }, clics: { $sum: '$clics' } } },
    ]);
    const { impressions = 0, clics = 0 } = aggr[0] ?? {};

    return res.status(200).json({
      success: true,
      data: { statistiques: { brouillons, actives, pausees, expirees, total, impressions, clics } },
    });
  } catch (err) {
    console.error('Erreur getStatistiquesPublicites:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/admin/publicites
───────────────────────────────────────────────────────────────────────────── */
export const getPublicites = async (req, res) => {
  const errs = getErreurs(req);
  if (errs) return refuser(res, errs);

  try {
    await expirerCampagnesTerminees();
    const { statut, type, emplacement } = req.query;
    const { page, limite, saut } = lirePagination(req.query, { defaut: 15 });
    const filtre = {};
    if (statut)      filtre.statut      = statut;
    if (type)        filtre.type        = type;
    if (emplacement) filtre.emplacement = emplacement;

    const [publicites, total] = await Promise.all([
      Publicite.find(filtre)
        .populate('creePar', 'fullName email')
        .populate('produit', 'nom reference photoCouverture')
        .populate('vendeur', 'nomEntreprise logo')
        .sort({ ordre: 1, createdAt: -1 })
        .skip(saut)
        .limit(Number(limite))
        .lean(),
      Publicite.countDocuments(filtre),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        publicites,
        pagination: { total, page: Number(page), limite: Number(limite), totalPages: Math.ceil(total / Number(limite)) },
      },
    });
  } catch (err) {
    console.error('Erreur getPublicites:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/admin/publicites/:id
───────────────────────────────────────────────────────────────────────────── */
export const getPubliciteParId = async (req, res) => {
  const errs = getErreurs(req);
  if (errs) return refuser(res, errs);

  try {
    const pub = await Publicite.findById(req.params.id)
      .populate('creePar', 'fullName email')
      .populate('produit', 'nom reference photoCouverture prix prixPromotionnel')
      .populate('vendeur', 'nomEntreprise logo banniere statut')
      .lean();

    if (!pub) return res.status(404).json({ success: false, message: 'Publicité introuvable.' });
    return res.status(200).json({ success: true, data: { publicite: pub } });
  } catch (err) {
    console.error('Erreur getPubliciteParId:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/** Champs modifiables par l'admin (impressions, clics et creePar sont gérés par le serveur) */
const CHAMPS_PUBLICITE = ['titre', 'type', 'emplacement', 'imageUrl', 'lienCible', 'texteAlt',
  'accroche', 'description', 'libelleBouton',
  'produit', 'vendeur', 'dateDebut', 'dateFin', 'statut', 'ordre'];

/* Champs pour lesquels une chaîne vide signifie « aucun » */
const CHAMPS_NULLABLES = ['imageUrl', 'produit', 'vendeur'];

const extraireChamps = (corps) =>
  Object.fromEntries(
    CHAMPS_PUBLICITE
      .filter((c) => corps[c] !== undefined)
      .map((c) => [c, CHAMPS_NULLABLES.includes(c) && !corps[c] ? null : corps[c]]),
  );

/**
 * Règles métier d'une campagne (sur l'état final : existant + modifications).
 * Ne garde que la cible utile selon le type, et vérifie qu'elle est diffusable.
 * Retourne { message } en cas de refus, sinon les champs à enregistrer.
 */
async function preparerCampagne(champs, existante = {}) {
  const final = { ...existante, ...champs };

  if (final.type === 'banniere') {
    if (!final.imageUrl) return { message: 'Ajoutez une image pour une bannière.' };
    champs.produit = null;
    champs.vendeur = null;
  }

  if (final.type === 'mise_en_avant_produit') {
    if (!final.produit) return { message: 'Choisissez le produit à mettre en avant.' };
    const produit = await Produit.findById(final.produit).select('statut moderation masque').lean();
    if (!produit) return { message: 'Le produit choisi est introuvable.' };
    if (produit.moderation?.statut === 'suspendu') return { message: 'Ce produit est suspendu : il ne peut pas être mis en avant.' };
    champs.vendeur = null;
  }

  if (final.type === 'mise_en_avant_vendeur') {
    if (!final.vendeur) return { message: 'Choisissez la boutique à mettre en avant.' };
    const vendeur = await Vendeur.findById(final.vendeur).select('statut').lean();
    if (!vendeur) return { message: 'La boutique choisie est introuvable.' };
    if (vendeur.statut !== 'approuve') return { message: "Cette boutique n'est pas approuvée : elle ne peut pas être mise en avant." };
    champs.produit = null;
  }

  const debut = new Date(final.dateDebut);
  const fin = new Date(final.dateFin);
  if (fin < debut) return { message: 'La date de fin doit être postérieure à la date de début.' };
  if (final.statut === 'active' && fin < new Date()) {
    return { message: 'La date de fin est passée : prolongez la campagne avant de l\'activer.' };
  }

  return { champs };
}

/* ─────────────────────────────────────────────────────────────────────────────
   POST /api/admin/publicites
───────────────────────────────────────────────────────────────────────────── */
export const creerPublicite = async (req, res) => {
  const errs = getErreurs(req);
  if (errs) return refuser(res, errs);

  try {
    const resultat = await preparerCampagne(extraireChamps(req.body));
    if (resultat.message) return res.status(422).json({ success: false, message: resultat.message });

    const pub = await Publicite.create({ ...resultat.champs, creePar: req.user._id });
    return res.status(201).json({ success: true, message: 'Campagne créée.', data: { publicite: pub } });
  } catch (err) {
    if (err.name === 'ValidationError' || err.name === 'CastError') {
      return res.status(422).json({ success: false, message: 'Certaines informations de la campagne sont invalides.' });
    }
    console.error('Erreur creerPublicite:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   PUT /api/admin/publicites/:id
───────────────────────────────────────────────────────────────────────────── */
export const modifierPublicite = async (req, res) => {
  const errs = getErreurs(req);
  if (errs) return refuser(res, errs);

  try {
    const existante = await Publicite.findById(req.params.id).lean();
    if (!existante) return res.status(404).json({ success: false, message: 'Publicité introuvable.' });

    const resultat = await preparerCampagne(extraireChamps(req.body), existante);
    if (resultat.message) return res.status(422).json({ success: false, message: resultat.message });

    const pub = await Publicite.findByIdAndUpdate(req.params.id, resultat.champs, { returnDocument: 'after', runValidators: true })
      .populate('creePar', 'fullName email')
      .lean();

    return res.status(200).json({ success: true, message: 'Campagne mise à jour.', data: { publicite: pub } });
  } catch (err) {
    if (err.name === 'ValidationError' || err.name === 'CastError') {
      return res.status(422).json({ success: false, message: 'Certaines informations de la campagne sont invalides.' });
    }
    console.error('Erreur modifierPublicite:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   DELETE /api/admin/publicites/:id
───────────────────────────────────────────────────────────────────────────── */
export const supprimerPublicite = async (req, res) => {
  const errs = getErreurs(req);
  if (errs) return refuser(res, errs);

  try {
    const pub = await Publicite.findByIdAndDelete(req.params.id);
    if (!pub) return res.status(404).json({ success: false, message: 'Publicité introuvable.' });
    return res.status(200).json({ success: true, message: 'Publicité supprimée.' });
  } catch (err) {
    console.error('Erreur supprimerPublicite:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};
