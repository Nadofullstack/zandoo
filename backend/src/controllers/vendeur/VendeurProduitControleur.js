import mongoose from 'mongoose';
import Produit, { MAX_COMBINAISONS, statutStock } from '../../models/Produit.js';
import Vendeur from '../../models/Vendeur.js';
import Categorie from '../../models/Categorie.js';
import { deviseDuPays } from '../../config/referentiel.js';
import slugify from 'slugify';
import { genererIconeCategorie } from '../acheteur/CatalogueControleur.js';
import {
  annoncerNouveauProduit,
  declencherAlertesProduit,
  instantaneAlerte,
} from '../../services/alertesProduitService.js';
import { verifierPeutPublier, estErreurAbonnement } from '../../services/abonnementVendeurService.js';
import { motifRecherche } from '../../utils/recherche.js';
import { lirePagination } from '../../utils/pagination.js';
import { estUrlMediaAutorisee } from '../../utils/urlsMedias.js';

/* ── Nettoyage des données de variantes envoyées par le client ──────────────
   Seuls les champs attendus sont conservés et typés : aucun champ arbitraire
   (ex. `cle`, `__proto__`) ne peut être injecté dans le document. */

const texteCourt = (v, max = 50) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const nombreOuNull = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : NaN; // NaN → rejeté par la validation Mongoose
};

class ErreurDonnees extends Error {}

/**
 * La catégorie doit exister et être active : une catégorie désactivée par l'admin
 * (modération) n'accepte plus de nouveaux produits.
 */
const categorieUtilisable = async (id) =>
  typeof id === 'string' && mongoose.isValidObjectId(id) && Boolean(await Categorie.exists({ _id: id, active: true }));

const REPONSE_CATEGORIE_INVALIDE = {
  success: false,
  message: 'Catégorie invalide ou désactivée. Choisissez une catégorie dans la liste.',
};

/** Options : [{ nom, valeurs[] }] — noms et valeurs uniques, non vides */
const normaliserVariantes = (brut) => {
  if (brut === undefined) return undefined;
  if (!Array.isArray(brut) || brut.length > 5) throw new ErreurDonnees('5 options maximum (ex. Taille, Couleur).');
  return brut
    .map((v) => ({
      nom: texteCourt(v?.nom),
      valeurs: [...new Set((Array.isArray(v?.valeurs) ? v.valeurs : []).map((x) => texteCourt(x)).filter(Boolean))].slice(0, 30),
    }))
    .filter((v) => v.nom);
};

/** Combinaisons : seuls les champs connus, _id conservé pour ne pas casser les paniers */
const normaliserCombinaisons = (brut) => {
  if (brut === undefined) return undefined;
  if (!Array.isArray(brut)) throw new ErreurDonnees('Combinaisons invalides.');
  if (brut.length > MAX_COMBINAISONS) throw new ErreurDonnees(`Maximum ${MAX_COMBINAISONS} combinaisons par produit.`);
  return brut.map((c) => ({
    ...(mongoose.isObjectIdOrHexString(c?._id) ? { _id: c._id } : {}),
    valeurs: (Array.isArray(c?.valeurs) ? c.valeurs : []).slice(0, 5).map((v) => ({
      nom: texteCourt(v?.nom), valeur: texteCourt(v?.valeur),
    })),
    reference:        texteCourt(c?.reference, 60),
    prix:             nombreOuNull(c?.prix),
    prixPromotionnel: nombreOuNull(c?.prixPromotionnel),
    stock:            Number(c?.stock ?? 0),
    photo:            typeof c?.photo === 'string' && c.photo && estUrlMediaAutorisee(c.photo) ? c.photo : null,
    actif:            c?.actif !== false,
  }));
};

/** Erreurs de validation Mongoose → message lisible (422) */
const repondreErreurValidation = (res, erreur) => {
  const messages = Object.values(erreur.errors ?? {}).map((e) => e.message);
  return res.status(422).json({ success: false, message: messages[0] ?? 'Données invalides.', errors: messages });
};

/* ── Helper génération référence : AAAA-MM-JJ-NNNN ──────────────────────── */
const genererReference = async () => {
  const maintenant = new Date();
  const annee = maintenant.getFullYear();
  const mois  = String(maintenant.getMonth() + 1).padStart(2, '0');
  const jour  = String(maintenant.getDate()).padStart(2, '0');
  const prefixe = `${annee}-${mois}-${jour}`;

  // Compte les produits créés aujourd'hui pour obtenir le prochain numéro
  const debutJour = new Date(annee, maintenant.getMonth(), maintenant.getDate(), 0, 0, 0);
  const finJour   = new Date(annee, maintenant.getMonth(), maintenant.getDate(), 23, 59, 59, 999);
  const compte = await Produit.countDocuments({
    createdAt: { $gte: debutJour, $lte: finJour },
  });
  const numero = String(compte + 1).padStart(4, '0');
  return `${prefixe}-${numero}`;
};

const genererSlugUnique = async (nom) => {
  const base = slugify(nom, { lower: true, strict: true });
  let slug = base;
  let compteur = 1;
  while (await Produit.exists({ slug })) {
    slug = `${base}-${compteur++}`;
  }
  return slug;
};

/* ── Helper vendeur depuis userId ───────────────────────────────────────── */
/**
 * Retourne l'_id Mongoose du vendeur si approuvé.
 * En cas d'erreur retourne { erreur: string }.
 */
const getVendeurId = async (userId) => {
  const v = await Vendeur.findOne({ utilisateur: userId }).select('_id statut');
  if (!v) return { erreur: 'Aucune boutique trouvée pour ce compte.' };
  if (v.statut !== 'approuve') return { erreur: `Boutique non approuvée (statut : ${v.statut}).` };
  return v._id;
};

/** Vérifie si le résultat de getVendeurId est une erreur */
const estErreurVendeur = (val) => val && typeof val === 'object' && 'erreur' in val;

/**
 * GET /api/vendeur/produits
 * Liste des produits du vendeur connecté avec pagination.
 */
export const getMesProduits = async (req, res) => {
  try {
    const vendeurId = await getVendeurId(req.user._id);
    if (estErreurVendeur(vendeurId)) {
      return res.status(403).json({ success: false, message: vendeurId.erreur });
    }

    const { statut } = req.query;
    const { page, limite, saut } = lirePagination(req.query, { defaut: 20 });
    const filtre = { vendeur: vendeurId };
    if (['en_stock', 'faible', 'en_rupture'].includes(statut)) filtre.statut = statut;
    /* Texte échappé : pas d'expression régulière arbitraire (ReDoS) */
    const regex = motifRecherche(req.query.recherche, 80);
    if (regex) filtre.$or = [{ nom: regex }, { reference: regex }, { 'combinaisons.reference': regex }];
    const [produits, total] = await Promise.all([
      Produit.find(filtre)
        .populate('categorie', 'nom slug')
        .sort({ createdAt: -1 })
        .skip(saut)
        .limit(Number(limite))
        .lean(),
      Produit.countDocuments(filtre),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        produits,
        pagination: {
          total, page: Number(page), limite: Number(limite),
          totalPages: Math.ceil(total / Number(limite)),
        },
      },
    });
  } catch (erreur) {
    console.error('Erreur getMesProduits:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * GET /api/vendeur/produits/statistiques
 * Compteurs rapides pour le tableau de bord.
 */
export const getStatistiquesProduits = async (req, res) => {
  try {
    const vendeurId = await getVendeurId(req.user._id);
    if (estErreurVendeur(vendeurId)) {
      return res.status(403).json({ success: false, message: vendeurId.erreur });
    }

    const [enStock, enRupture, faible, total] = await Promise.all([
      Produit.countDocuments({ vendeur: vendeurId, statut: 'en_stock' }),
      Produit.countDocuments({ vendeur: vendeurId, statut: 'en_rupture' }),
      Produit.countDocuments({ vendeur: vendeurId, statut: 'faible' }),
      Produit.countDocuments({ vendeur: vendeurId }),
    ]);

    return res.status(200).json({
      success: true,
      data: { statistiques: { enStock, enRupture, faible, total } },
    });
  } catch (erreur) {
    console.error('Erreur getStatistiquesProduits:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * POST /api/vendeur/produits
 * Crée un nouveau produit pour la boutique du vendeur.
 * La référence est générée automatiquement : AAAA-MM-JJ-NNNN
 */
export const creerProduit = async (req, res) => {
  try {
    const vendeurId = await getVendeurId(req.user._id);
    if (estErreurVendeur(vendeurId)) {
      return res.status(403).json({ success: false, message: vendeurId.erreur });
    }

    const {
      nom, description, categorie,
      prix, prixPromotionnel, quantiteDisponible,
      photoCouverture, variantesPhotos, video,
      variantes, attributs, statut,
    } = req.body;

    if (!(await categorieUtilisable(categorie))) {
      return res.status(422).json(REPONSE_CATEGORIE_INVALIDE);
    }

    /* Quota de la formule d'abonnement (sans effet si le module est désactivé) */
    try {
      await verifierPeutPublier(vendeurId);
    } catch (erreur) {
      if (estErreurAbonnement(erreur)) {
        return res.status(erreur.statusCode ?? 403).json({ success: false, message: erreur.message, code: erreur.code });
      }
      throw erreur;
    }

    const slug      = await genererSlugUnique(nom);
    const reference = await genererReference();

    /* Les prix sont dans la devise du pays de la boutique */
    const boutique = await Vendeur.findById(vendeurId).select('adresse.codePays').lean();
    const devise   = deviseDuPays(boutique?.adresse?.codePays);

    /* Auto-génère l'icône de la catégorie si elle n'en a pas encore */
    try {
      const cat = await Categorie.findById(categorie).select('nom icone').lean();
      if (cat && !cat.icone) {
        await Categorie.findByIdAndUpdate(categorie, {
          icone: genererIconeCategorie(cat.nom),
        });
      }
    } catch (_) { /* Non bloquant */ }

    const optionsNettoyees      = normaliserVariantes(variantes) ?? [];
    const combinaisonsNettoyees = normaliserCombinaisons(req.body.combinaisons) ?? [];

    /* Calcul automatique du statut selon la quantité
       (avec des combinaisons, le modèle recalcule le stock à partir de celles-ci) */
    const qte = combinaisonsNettoyees.length ? 0 : Number(quantiteDisponible);
    const statutCalcule = statutStock(qte);

    const produit = await Produit.create({
      nom: nom.trim(),
      slug,
      description: description.trim(),
      reference,
      categorie,
      vendeur: vendeurId,
      prix: Number(prix),
      devise,
      prixPromotionnel: prixPromotionnel ? Number(prixPromotionnel) : null,
      quantiteDisponible: qte,
      enStock: qte > 0,
      photoCouverture: photoCouverture || null,
      variantesPhotos: variantesPhotos || [],
      video: video || null,
      variantes: optionsNettoyees,
      combinaisons: combinaisonsNettoyees,
      attributs: attributs || [],
      statut: statutCalcule,
    });

    annoncerNouveauProduit(produit); // en arrière-plan

    return res.status(201).json({
      success: true,
      message: 'Produit créé avec succès.',
      data: { produit },
    });
  } catch (erreur) {
    if (erreur instanceof ErreurDonnees) return res.status(422).json({ success: false, message: erreur.message });
    if (erreur instanceof mongoose.Error.ValidationError) return repondreErreurValidation(res, erreur);
    console.error('Erreur creerProduit vendeur:', erreur);
    if (erreur.code === 11000) {
      return res.status(409).json({ success: false, message: 'Un produit avec cette référence existe déjà.' });
    }
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * GET /api/vendeur/produits/:id
 * Détail d'un produit appartenant au vendeur.
 */
export const getProduitParId = async (req, res) => {
  try {
    const vendeurId = await getVendeurId(req.user._id);
    if (estErreurVendeur(vendeurId)) {
      return res.status(403).json({ success: false, message: vendeurId.erreur });
    }

    const produit = await Produit.findOne({ _id: req.params.id, vendeur: vendeurId })
      .populate('categorie', 'nom slug attributs')
      .lean();

    if (!produit) {
      return res.status(404).json({ success: false, message: 'Produit introuvable.' });
    }

    return res.status(200).json({ success: true, data: { produit } });
  } catch (erreur) {
    console.error('Erreur getProduitParId vendeur:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * PUT /api/vendeur/produits/:id
 * Modifie un produit appartenant au vendeur.
 * La référence ne peut pas être modifiée (générée à la création).
 */
export const modifierProduit = async (req, res) => {
  try {
    const vendeurId = await getVendeurId(req.user._id);
    if (estErreurVendeur(vendeurId)) {
      return res.status(403).json({ success: false, message: vendeurId.erreur });
    }

    const produit = await Produit.findOne({ _id: req.params.id, vendeur: vendeurId });
    if (!produit) {
      return res.status(404).json({ success: false, message: 'Produit introuvable.' });
    }
    const avant = instantaneAlerte(produit);

    /* Changement de catégorie : la nouvelle doit être active. Garder la catégorie
       actuelle reste permis même si elle a été désactivée depuis. */
    if (req.body.categorie !== undefined
        && String(req.body.categorie) !== String(produit.categorie)
        && !(await categorieUtilisable(req.body.categorie))) {
      return res.status(422).json(REPONSE_CATEGORIE_INVALIDE);
    }

    const champs = [
      'nom', 'description', 'categorie', 'prix', 'prixPromotionnel',
      'quantiteDisponible', 'photoCouverture', 'variantesPhotos',
      'video', 'attributs', 'statut',
    ];

    for (const champ of champs) {
      if (req.body[champ] !== undefined) {
        produit[champ] = req.body[champ];
      }
    }

    /* Options et combinaisons : nettoyées ; les _id existants sont conservés
       pour que les paniers qui y font référence restent valides */
    const options = normaliserVariantes(req.body.variantes);
    if (options !== undefined) produit.variantes = options;
    const combinaisons = normaliserCombinaisons(req.body.combinaisons);
    if (combinaisons !== undefined) produit.combinaisons = combinaisons;

    /* Avec des combinaisons, le stock et le statut sont recalculés par le modèle */
    if (req.body.quantiteDisponible !== undefined && !produit.combinaisons.length) {
      const qteModif = Number(req.body.quantiteDisponible);
      produit.enStock = qteModif > 0;
      /* Recalcul automatique du statut si la quantité change,
         sauf si le vendeur a explicitement fourni un statut dans la même requête */
      if (req.body.statut === undefined) {
        produit.statut = statutStock(qteModif);
      }
    }

    // Regénérer le slug si le nom a changé
    if (req.body.nom && req.body.nom.trim() !== produit.nom) {
      produit.slug = await genererSlugUnique(req.body.nom.trim());
    }

    await produit.save();
    declencherAlertesProduit(avant, produit); // promo / retour en stock, en arrière-plan

    return res.status(200).json({
      success: true,
      message: 'Produit mis à jour.',
      data: { produit },
    });
  } catch (erreur) {
    if (erreur instanceof ErreurDonnees) return res.status(422).json({ success: false, message: erreur.message });
    if (erreur instanceof mongoose.Error.ValidationError) return repondreErreurValidation(res, erreur);
    console.error('Erreur modifierProduit vendeur:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * DELETE /api/vendeur/produits/:id
 * Supprime un produit appartenant au vendeur.
 */
export const supprimerProduit = async (req, res) => {
  try {
    const vendeurId = await getVendeurId(req.user._id);
    if (estErreurVendeur(vendeurId)) {
      return res.status(403).json({ success: false, message: vendeurId.erreur });
    }

    const produit = await Produit.findOneAndDelete({ _id: req.params.id, vendeur: vendeurId });
    if (!produit) {
      return res.status(404).json({ success: false, message: 'Produit introuvable.' });
    }

    return res.status(200).json({ success: true, message: 'Produit supprimé.' });
  } catch (erreur) {
    console.error('Erreur supprimerProduit vendeur:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * PATCH /api/vendeur/produits/:id/statut
 * Le vendeur peut marquer son produit en stock, faible ou en rupture.
 */
export const modifierStatutProduit = async (req, res) => {
  try {
    const vendeurId = await getVendeurId(req.user._id);
    if (estErreurVendeur(vendeurId)) {
      return res.status(403).json({ success: false, message: vendeurId.erreur });
    }

    const { statut } = req.body;
    const STATUTS_VALIDES = ['en_stock', 'faible', 'en_rupture'];
    if (!STATUTS_VALIDES.includes(statut)) {
      return res.status(422).json({
        success: false,
        message: `Statut invalide. Valeurs acceptées : ${STATUTS_VALIDES.join(', ')}.`,
      });
    }

    const filtreProduit = { _id: req.params.id, vendeur: vendeurId };
    const precedent = await Produit.findOne(filtreProduit).select('prix prixPromotionnel combinaisons statut quantiteDisponible moderation masque').lean();
    if (!precedent) {
      return res.status(404).json({ success: false, message: 'Produit introuvable.' });
    }

    const produit = await Produit.findOneAndUpdate(
      filtreProduit,
      { statut, enStock: statut !== 'en_rupture' },
      { returnDocument: 'after', runValidators: true }
    ).populate('categorie', 'nom slug').lean();

    if (!produit) {
      return res.status(404).json({ success: false, message: 'Produit introuvable.' });
    }
    declencherAlertesProduit(instantaneAlerte(precedent), produit);

    return res.status(200).json({
      success: true,
      message: `Statut mis à jour : ${statut}.`,
      data: { produit },
    });
  } catch (erreur) {
    console.error('Erreur modifierStatutProduit vendeur:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * PATCH /api/vendeur/produits/:id/stock
 * Met à jour uniquement le stock d'un produit.
 */
export const mettreAJourStock = async (req, res) => {
  try {
    const vendeurId = await getVendeurId(req.user._id);
    if (estErreurVendeur(vendeurId)) {
      return res.status(403).json({ success: false, message: vendeurId.erreur });
    }

    const { quantiteDisponible, combinaisonId } = req.body ?? {};
    if (quantiteDisponible === undefined || !Number.isInteger(Number(quantiteDisponible)) || Number(quantiteDisponible) < 0) {
      return res.status(422).json({ success: false, message: 'Quantité invalide (entier ≥ 0).' });
    }
    const qte = Number(quantiteDisponible);

    const doc = await Produit.findOne({ _id: req.params.id, vendeur: vendeurId });
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Produit introuvable.' });
    }
    const avant = instantaneAlerte(doc);

    if (doc.combinaisons.length) {
      /* Produit à combinaisons : le stock se règle combinaison par combinaison */
      const combinaison = mongoose.isObjectIdOrHexString(combinaisonId) ? doc.combinaisons.id(combinaisonId) : null;
      if (!combinaison) {
        return res.status(422).json({
          success: false,
          message: 'Ce produit a des combinaisons : modifiez le stock de chaque combinaison.',
        });
      }
      combinaison.stock = qte;
    } else {
      doc.quantiteDisponible = qte;
      doc.enStock = qte > 0;
      doc.statut = statutStock(qte);
    }
    await doc.save(); // le modèle recalcule le stock global des combinaisons
    declencherAlertesProduit(avant, doc);
    const produit = doc.toObject();

    return res.status(200).json({
      success: true,
      message: 'Stock mis à jour.',
      data: { produit },
    });
  } catch (erreur) {
    if (erreur instanceof mongoose.Error.ValidationError) return repondreErreurValidation(res, erreur);
    console.error('Erreur mettreAJourStock:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};
