import mongoose from 'mongoose';
import Categorie from '../../models/Categorie.js';
import Produit from '../../models/Produit.js';
import { estUrlMediaAutorisee } from '../../utils/urlsMedias.js';

/**
 * Catégories — espace admin.
 * Les vendeurs créent les catégories ; l'admin les consulte et les modère :
 * correction (nom, description, icône, image, ordre, parent), activation /
 * désactivation, suppression d'une catégorie vide.
 */

const reponseErreur = (res, status, message) => res.status(status).json({ success: false, message });

/** Nombre de produits par catégorie (tous statuts confondus) */
async function compterProduitsParCategorie() {
  const lignes = await Produit.aggregate([{ $group: { _id: '$categorie', total: { $sum: 1 } } }]);
  return new Map(lignes.map((l) => [String(l._id), l.total]));
}

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/admin/categories
   Arbre complet (racines + sous-catégories), avec le nombre de produits.
───────────────────────────────────────────────────────────────────────────── */
export const getCategories = async (_req, res) => {
  try {
    const [toutes, produits] = await Promise.all([
      Categorie.find().sort({ ordre: 1, nom: 1 }).lean(),
      compterProduitsParCategorie(),
    ]);

    const avecCompte = toutes.map((c) => ({ ...c, nbProduits: produits.get(String(c._id)) ?? 0 }));
    const racines = avecCompte.filter((c) => !c.parent);
    const sous = avecCompte.filter((c) => c.parent);
    const idsRacines = new Set(racines.map((r) => String(r._id)));

    const arbre = racines.map((racine) => {
      const enfants = sous.filter((sc) => String(sc.parent) === String(racine._id));
      return {
        ...racine,
        sousCategories: enfants,
        nbProduitsTotal: racine.nbProduits + enfants.reduce((s, e) => s + e.nbProduits, 0),
      };
    });

    /* Sous-catégories dont le parent n'existe plus : affichées comme racines pour rester gérables */
    const orphelines = sous
      .filter((sc) => !idsRacines.has(String(sc.parent)))
      .map((sc) => ({ ...sc, sousCategories: [], nbProduitsTotal: sc.nbProduits, orpheline: true }));

    return res.status(200).json({ success: true, data: { categories: [...arbre, ...orphelines] } });
  } catch (erreur) {
    console.error('Erreur getCategories:', erreur);
    return reponseErreur(res, 500, 'Erreur serveur.');
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/admin/categories/liste-plate
   Liste plate (sans imbrication) — pour les selects dans les vues admin.
───────────────────────────────────────────────────────────────────────────── */
export const getCategoriesPlates = async (_req, res) => {
  try {
    const categories = await Categorie.find({ active: true })
      .select('nom slug parent attributs')
      .sort({ nom: 1 })
      .lean();

    return res.status(200).json({ success: true, data: { categories } });
  } catch (erreur) {
    console.error('Erreur getCategoriesPlates:', erreur);
    return reponseErreur(res, 500, 'Erreur serveur.');
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/admin/categories/:id
───────────────────────────────────────────────────────────────────────────── */
export const getCategorieParId = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return reponseErreur(res, 404, 'Catégorie introuvable.');
    const categorie = await Categorie.findById(req.params.id).populate('parent', 'nom slug').lean();
    if (!categorie) return reponseErreur(res, 404, 'Catégorie introuvable.');
    return res.status(200).json({ success: true, data: { categorie } });
  } catch (erreur) {
    console.error('Erreur getCategorieParId:', erreur);
    return reponseErreur(res, 500, 'Erreur serveur.');
  }
};

/* ─── Validation des champs modifiables ───────────────────────────────────── */

/** Un émoji (éventuellement composé : drapeaux, teintes, ZWJ), 16 caractères au plus */
const MOTIF_EMOJI = /^(?=.*\p{Extended_Pictographic}|.*\p{Regional_Indicator})[\p{Extended_Pictographic}\p{Emoji_Component}\p{Regional_Indicator}‍️]{1,16}$/u;

/**
 * Construit la mise à jour à partir du corps de la requête (seuls les champs
 * autorisés, typés). Renvoie { miseAJour } ou { erreur }.
 */
function lireMiseAJour(corps) {
  const miseAJour = {};

  if (corps.nom !== undefined) {
    if (typeof corps.nom !== 'string' || !corps.nom.trim() || corps.nom.trim().length > 100) {
      return { erreur: 'Le nom est requis (100 caractères maximum).' };
    }
    miseAJour.nom = corps.nom.trim();
  }

  if (corps.description !== undefined) {
    if (corps.description !== null && (typeof corps.description !== 'string' || corps.description.length > 500)) {
      return { erreur: 'Description invalide (500 caractères maximum).' };
    }
    miseAJour.description = (corps.description ?? '').trim();
  }

  if (corps.icone !== undefined) {
    if (corps.icone === null || corps.icone === '') {
      miseAJour.icone = null;
    } else if (typeof corps.icone !== 'string' || !MOTIF_EMOJI.test(corps.icone)) {
      return { erreur: "L'icône doit être un émoji (ex. 📱)." };
    } else {
      miseAJour.icone = corps.icone;
    }
  }

  if (corps.image !== undefined) {
    if (!estUrlMediaAutorisee(corps.image)) return { erreur: "Image invalide : utilisez l'envoi de fichier de ZANDOO." };
    miseAJour.image = corps.image || null;
  }

  if (corps.ordre !== undefined) {
    const ordre = Number(corps.ordre);
    if (!Number.isInteger(ordre) || ordre < 0 || ordre > 9999) return { erreur: "L'ordre doit être un nombre entier entre 0 et 9999." };
    miseAJour.ordre = ordre;
  }

  if (corps.active !== undefined) {
    if (typeof corps.active !== 'boolean') return { erreur: 'Statut invalide.' };
    miseAJour.active = corps.active;
  }

  if (corps.parent !== undefined) {
    if (corps.parent !== null && corps.parent !== '' && !(typeof corps.parent === 'string' && mongoose.isValidObjectId(corps.parent))) {
      return { erreur: 'Catégorie parente invalide.' };
    }
    miseAJour.parent = corps.parent || null;
  }

  return { miseAJour };
}

/* ─────────────────────────────────────────────────────────────────────────────
   PATCH /api/admin/categories/:id
   Modification partielle : { nom?, description?, icone?, image?, ordre?, active?, parent? }
   Règles :
    - arborescence à deux niveaux : le parent doit être une racine, différente de
      la catégorie, et une catégorie qui a des sous-catégories reste racine ;
    - désactiver une racine désactive aussi ses sous-catégories (sinon elles
      resteraient visibles sans parent dans le catalogue) ;
    - une sous-catégorie ne peut pas être activée sous un parent désactivé.
───────────────────────────────────────────────────────────────────────────── */
export const modifierCategorie = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return reponseErreur(res, 404, 'Catégorie introuvable.');
    const { miseAJour, erreur } = lireMiseAJour(req.body ?? {});
    if (erreur) return reponseErreur(res, 422, erreur);
    if (!Object.keys(miseAJour).length) return reponseErreur(res, 422, 'Aucune modification.');

    const categorie = await Categorie.findById(req.params.id);
    if (!categorie) return reponseErreur(res, 404, 'Catégorie introuvable.');

    const parentFinal = miseAJour.parent !== undefined ? miseAJour.parent : categorie.parent;

    if (miseAJour.parent !== undefined && miseAJour.parent) {
      if (String(miseAJour.parent) === String(categorie._id)) return reponseErreur(res, 422, 'Une catégorie ne peut pas être son propre parent.');
      const [parent, aDesEnfants] = await Promise.all([
        Categorie.findOne({ _id: miseAJour.parent, parent: null }).select('_id').lean(),
        Categorie.exists({ parent: categorie._id }),
      ]);
      if (!parent) return reponseErreur(res, 422, 'Le parent doit être une catégorie principale.');
      if (aDesEnfants) return reponseErreur(res, 422, 'Cette catégorie a des sous-catégories : elle doit rester une catégorie principale.');
    }

    const activeFinale = miseAJour.active ?? categorie.active;
    if (activeFinale && parentFinal) {
      const parentActif = await Categorie.exists({ _id: parentFinal, active: true });
      if (!parentActif) return reponseErreur(res, 422, "Activez d'abord la catégorie principale.");
    }

    Object.assign(categorie, miseAJour);
    await categorie.save();

    let sousDesactivees = 0;
    if (miseAJour.active === false && !categorie.parent) {
      const resultat = await Categorie.updateMany({ parent: categorie._id, active: true }, { $set: { active: false } });
      sousDesactivees = resultat.modifiedCount ?? 0;
    }

    return res.status(200).json({
      success: true,
      message: sousDesactivees
        ? `Catégorie mise à jour. ${sousDesactivees} sous-catégorie(s) désactivée(s) avec elle.`
        : 'Catégorie mise à jour.',
      data: { categorie: categorie.toObject(), sousDesactivees },
    });
  } catch (erreur) {
    if (erreur?.name === 'ValidationError') return reponseErreur(res, 422, 'Données invalides.');
    console.error('Erreur modifierCategorie:', erreur);
    return reponseErreur(res, 500, 'Erreur serveur.');
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   DELETE /api/admin/categories/:id
   Uniquement une catégorie vide : aucun produit (tous statuts) et aucune
   sous-catégorie. Sinon, la désactiver.
───────────────────────────────────────────────────────────────────────────── */
export const supprimerCategorie = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return reponseErreur(res, 404, 'Catégorie introuvable.');
    const [categorie, nbProduits, aDesEnfants] = await Promise.all([
      Categorie.findById(req.params.id).select('_id nom').lean(),
      Produit.countDocuments({ categorie: req.params.id }),
      Categorie.exists({ parent: req.params.id }),
    ]);
    if (!categorie) return reponseErreur(res, 404, 'Catégorie introuvable.');
    if (aDesEnfants) return reponseErreur(res, 409, "Supprimez ou déplacez d'abord ses sous-catégories.");
    if (nbProduits > 0) {
      return reponseErreur(res, 409, `${nbProduits} produit(s) utilisent cette catégorie : désactivez-la plutôt que de la supprimer.`);
    }

    await Categorie.deleteOne({ _id: categorie._id });
    return res.status(200).json({ success: true, message: `Catégorie « ${categorie.nom} » supprimée.` });
  } catch (erreur) {
    console.error('Erreur supprimerCategorie:', erreur);
    return reponseErreur(res, 500, 'Erreur serveur.');
  }
};
