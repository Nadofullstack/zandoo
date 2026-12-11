import mongoose from 'mongoose';
import slugify from 'slugify';
import Categorie from '../../models/Categorie.js';
import { estUrlMediaAutorisee } from '../../utils/urlsMedias.js';

const TYPES_ATTRIBUT = ['texte', 'liste', 'nombre', 'booleen'];

/**
 * Attributs envoyés par le client : seuls les champs attendus sont gardés et typés.
 * @returns {Array|null} null si la donnée est inexploitable
 */
function nettoyerAttributs(brut) {
  if (brut === undefined || brut === null) return [];
  if (!Array.isArray(brut) || brut.length > 20) return null;
  return brut
    .map((a) => ({
      nom:     typeof a?.nom === 'string' ? a.nom.trim().slice(0, 50) : '',
      type:    TYPES_ATTRIBUT.includes(a?.type) ? a.type : 'texte',
      valeurs: Array.isArray(a?.valeurs)
        ? [...new Set(a.valeurs.filter((v) => typeof v === 'string').map((v) => v.trim().slice(0, 50)).filter(Boolean))].slice(0, 50)
        : [],
      requis:  a?.requis === true,
    }))
    .filter((a) => a.nom);
}

/* ─────────────────────────────────────────────────────────────────────────────
   Helper slug unique
───────────────────────────────────────────────────────────────────────────── */
async function genererSlugUnique(nom, idExclure = null) {
  /* Nom sans lettre ni chiffre (« !!! », émojis seuls) : slug par défaut plutôt qu'une erreur */
  const base = slugify(nom, { lower: true, strict: true, locale: 'fr' }).slice(0, 80) || 'categorie';
  let slug = base;
  let compteur = 1;
  while (true) {
    const filtre = { slug };
    if (idExclure) filtre._id = { $ne: idExclure };
    const existe = await Categorie.findOne(filtre).lean();
    if (!existe) break;
    slug = `${base}-${compteur++}`;
  }
  return slug;
}

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/vendeur/categories
   Liste plate des catégories actives — pour les selects dans le formulaire produit.
───────────────────────────────────────────────────────────────────────────── */
export const getCategoriesPlates = async (_req, res) => {
  try {
    const categories = await Categorie.find({ active: true })
      .select('nom slug parent attributs')
      .sort({ nom: 1 })
      .lean();

    return res.status(200).json({ success: true, data: { categories } });
  } catch (erreur) {
    console.error('Erreur getCategoriesPlates vendeur:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   POST /api/vendeur/categories
   Créer une nouvelle catégorie — accessible aux vendeurs approuvés.
───────────────────────────────────────────────────────────────────────────── */
export const creerCategorie = async (req, res) => {
  try {
    const { nom, description, parent, image, attributs } = req.body ?? {};

    /* Types stricts : un objet ou un tableau à la place d'un texte est refusé proprement */
    if (typeof nom !== 'string' || !nom.trim() || nom.trim().length > 100) {
      return res.status(422).json({ success: false, message: 'Le nom est requis (100 caractères maximum).' });
    }
    if (description !== undefined && description !== null && (typeof description !== 'string' || description.length > 500)) {
      return res.status(422).json({ success: false, message: 'Description invalide (500 caractères maximum).' });
    }
    /* Image affichée à tous les visiteurs : uniquement depuis notre Cloudinary */
    if (!estUrlMediaAutorisee(image)) {
      return res.status(422).json({ success: false, message: "Image invalide : utilisez l'envoi de fichier de ZANDOO." });
    }

    /* Parent : une catégorie racine active (arborescence à deux niveaux) */
    let parentId = null;
    if (parent) {
      const racine = typeof parent === 'string' && mongoose.isValidObjectId(parent)
        ? await Categorie.findOne({ _id: parent, parent: null, active: true }).select('_id').lean()
        : null;
      if (!racine) return res.status(422).json({ success: false, message: 'Catégorie parente invalide.' });
      parentId = racine._id;
    }

    const attributsNettoyes = nettoyerAttributs(attributs);
    if (attributsNettoyes === null) {
      return res.status(422).json({ success: false, message: 'Attributs invalides (20 maximum).' });
    }

    const slug = await genererSlugUnique(nom);

    /* L'ordre d'affichage et l'activation sont réservés à l'admin */
    const categorie = await Categorie.create({
      nom:         nom.trim(),
      slug,
      description: typeof description === 'string' ? description.trim() : '',
      parent:      parentId,
      image:       image || null,
      attributs:   attributsNettoyes,
    });

    return res.status(201).json({
      success: true,
      message: 'Catégorie créée avec succès.',
      data: { categorie },
    });
  } catch (erreur) {
    console.error('Erreur creerCategorie vendeur:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};
