import mongoose from 'mongoose';
import Panier from '../../models/Panier.js';
import Produit from '../../models/Produit.js';
import { analyserLigne } from '../../services/vendeursActifsService.js';

/** Quantité maximum par ligne de panier */
const QUANTITE_MAX = 99;

/** Champs produit nécessaires à l'affichage ET au contrôle de disponibilité */
const CHAMPS_PRODUIT_PANIER =
  'nom slug photoCouverture prix prixPromotionnel quantiteDisponible enStock statut moderation masque categorie vendeur combinaisons';

/** Entier strictement positif ≤ QUANTITE_MAX, sinon null (refuse 1.5, -1, "abc"…) */
const lireQuantite = (valeur) => {
  const n = typeof valeur === 'string' && /^\d+$/.test(valeur) ? Number(valeur) : valeur;
  return Number.isInteger(n) && n >= 1 && n <= QUANTITE_MAX ? n : null;
};

const reponseErreur = (res, statut, message) => res.status(statut).json({ success: false, message });

/**
 * Charge le panier avec le détail des produits et indique, ligne par ligne,
 * si l'article peut encore être acheté (produit ou boutique suspendu, option
 * supprimée, rupture…). Les articles indisponibles restent visibles pour que
 * l'acheteur comprenne ce qui s'est passé, mais ne comptent pas dans le total.
 *
 * Chaque ligne porte son prix unitaire et son stock réels (ceux de la
 * combinaison choisie le cas échéant) : le client n'a rien à recalculer.
 */
async function chargerPanierDetaille(filtre) {
  const panier = await Panier.findOne(filtre)
    .populate({
      path: 'lignes.produit',
      select: CHAMPS_PRODUIT_PANIER,
      populate: [
        { path: 'categorie', select: 'nom slug' },
        { path: 'vendeur', select: 'statut' },
      ],
    })
    .populate({ path: 'lignes.vendeur', select: 'nomEntreprise logo' })
    .lean();

  if (!panier) return null;

  const lignes = panier.lignes
    /* Produit supprimé entre-temps : la ligne n'a plus de sens */
    .filter((l) => l.produit && l.vendeur)
    .map((l) => {
      const analyse = analyserLigne(l.produit, l.combinaison, l.quantite);

      /* Champs internes retirés de la réponse */
      const { moderation: _m, vendeur: _v, statut: _s, combinaisons: _c, ...produit } = l.produit;
      if (analyse.combinaison?.photo) produit.photoCouverture = analyse.combinaison.photo;

      return {
        ...l,
        produit,
        variante:           analyse.libelle || l.variante,
        prixUnitaire:       analyse.prix || produit.prixPromotionnel || produit.prix,
        stockDisponible:    analyse.stock,
        disponible:         analyse.raison === null,
        raisonIndisponible: analyse.raison,
      };
    });

  const achetables = lignes.filter((l) => l.disponible);
  return {
    _id: panier._id,
    lignes,
    total: achetables.reduce((t, l) => t + l.prixUnitaire * l.quantite, 0),
    nombreArticles: lignes.reduce((t, l) => t + l.quantite, 0),
    nombreIndisponibles: lignes.length - achetables.length,
  };
}

/** Produit + boutique + combinaisons, pour vérifier qu'il peut être ajouté / modifié */
const chargerProduitAchetable = (produitId) =>
  Produit.findById(produitId)
    .select('nom prix prixPromotionnel quantiteDisponible enStock statut moderation masque vendeur variantes combinaisons')
    .populate('vendeur', 'statut')
    .lean();

/**
 * GET /api/acheteur/panier
 * Récupère le panier de l'acheteur connecté avec les détails des produits.
 */
export const getPanier = async (req, res) => {
  try {
    let panier = await chargerPanierDetaille({ acheteur: req.user._id });

    /* Si aucun panier n'existe, on en crée un vide */
    if (!panier) {
      const cree = await Panier.create({ acheteur: req.user._id, lignes: [] });
      panier = { _id: cree._id, lignes: [], total: 0, nombreArticles: 0, nombreIndisponibles: 0 };
    }

    return res.json({ success: true, data: { panier } });
  } catch (erreur) {
    console.error('Erreur getPanier:', erreur);
    return reponseErreur(res, 500, 'Erreur lors de la récupération du panier.');
  }
};

/**
 * POST /api/acheteur/panier   { produitId, quantite?, combinaisonId?, variante? }
 * Ajoute un produit (et la combinaison choisie) au panier ou cumule la quantité.
 */
export const ajouterAuPanier = async (req, res) => {
  try {
    /* Express 5 : req.body est undefined quand la requête n'a pas de corps JSON */
    const corps = req.body ?? {};
    const { produitId } = corps;
    const quantite = lireQuantite(corps.quantite ?? 1);
    const combinaisonId = corps.combinaisonId ?? null;

    if (!produitId || !mongoose.isObjectIdOrHexString(produitId)) {
      return reponseErreur(res, 422, "L'identifiant du produit est invalide.");
    }
    if (combinaisonId !== null && !mongoose.isObjectIdOrHexString(combinaisonId)) {
      return reponseErreur(res, 422, "L'option choisie est invalide.");
    }
    if (quantite === null) {
      return reponseErreur(res, 422, `La quantité doit être un nombre entier entre 1 et ${QUANTITE_MAX}.`);
    }

    /* Produit achetable (boutique approuvée), combinaison valide et en stock */
    const produit = await chargerProduitAchetable(produitId);
    if (!produit) return reponseErreur(res, 404, 'Produit introuvable.');

    const analyse = analyserLigne(produit, combinaisonId, quantite);
    if (analyse.raison) return reponseErreur(res, 400, analyse.raison);

    /* Libellé : celui de la combinaison ; sinon (anciens produits sans combinaison)
       le texte choisi par l'acheteur, nettoyé */
    const variante = analyse.combinaison
      ? analyse.libelle
      : (typeof corps.variante === 'string' ? corps.variante.trim().slice(0, 200) : '');

    /* Récupérer ou créer le panier */
    const panier = (await Panier.findOne({ acheteur: req.user._id }))
      ?? (await Panier.create({ acheteur: req.user._id, lignes: [] }));

    /* Même produit + même combinaison (ou même variante texte) → on cumule */
    const ligne = panier.lignes.find((l) =>
      l.produit.toString() === String(produitId)
      && (analyse.combinaison
        ? String(l.combinaison) === String(analyse.combinaison._id)
        : !l.combinaison && l.variante === variante));

    if (ligne) {
      const nouvelleQuantite = ligne.quantite + quantite;
      if (nouvelleQuantite > analyse.stock) {
        return reponseErreur(res, 400, `Stock insuffisant. Quantité disponible : ${analyse.stock}.`);
      }
      if (nouvelleQuantite > QUANTITE_MAX) {
        return reponseErreur(res, 400, `La quantité maximum par article est de ${QUANTITE_MAX}.`);
      }
      ligne.quantite = nouvelleQuantite;
    } else {
      panier.lignes.push({
        produit:     produitId,
        vendeur:     produit.vendeur._id,
        combinaison: analyse.combinaison?._id ?? null,
        quantite,
        variante,
      });
    }

    await panier.save();

    return res.status(201).json({
      success: true,
      message: 'Produit ajouté au panier avec succès.',
      data: { panier: await chargerPanierDetaille({ _id: panier._id }) },
    });
  } catch (erreur) {
    console.error('Erreur ajouterAuPanier:', erreur);
    return reponseErreur(res, 500, "Erreur lors de l'ajout au panier.");
  }
};

/**
 * PUT /api/acheteur/panier/:ligneId
 * Met à jour la quantité d'une ligne du panier.
 */
export const modifierQuantite = async (req, res) => {
  try {
    const { ligneId } = req.params;
    const quantite = lireQuantite(req.body?.quantite);

    if (!mongoose.isObjectIdOrHexString(ligneId)) {
      return reponseErreur(res, 404, 'Article introuvable dans le panier.');
    }
    if (quantite === null) {
      return reponseErreur(res, 422, `La quantité doit être un nombre entier entre 1 et ${QUANTITE_MAX}.`);
    }

    const panier = await Panier.findOne({ acheteur: req.user._id });
    if (!panier) return reponseErreur(res, 404, 'Panier introuvable.');

    const ligne = panier.lignes.id(ligneId);
    if (!ligne) return reponseErreur(res, 404, 'Article introuvable dans le panier.');

    /* Disponibilité (produit, boutique, combinaison) et stock */
    const produit = await chargerProduitAchetable(ligne.produit);
    if (!produit) return reponseErreur(res, 400, "Ce produit n'existe plus.");

    const analyse = analyserLigne(produit, ligne.combinaison, quantite);
    if (analyse.raison) return reponseErreur(res, 400, analyse.raison);

    ligne.quantite = quantite;
    await panier.save();

    return res.json({
      success: true,
      message: 'Quantité mise à jour avec succès.',
      data: { panier: await chargerPanierDetaille({ _id: panier._id }) },
    });
  } catch (erreur) {
    console.error('Erreur modifierQuantite:', erreur);
    return reponseErreur(res, 500, 'Erreur lors de la modification de la quantité.');
  }
};

/**
 * DELETE /api/acheteur/panier/:ligneId
 * Supprime une ligne du panier (toujours possible, même si l'article est indisponible).
 */
export const retirerDuPanier = async (req, res) => {
  try {
    const { ligneId } = req.params;
    if (!mongoose.isObjectIdOrHexString(ligneId)) {
      return reponseErreur(res, 404, 'Article introuvable dans le panier.');
    }

    const panier = await Panier.findOne({ acheteur: req.user._id });
    if (!panier) return reponseErreur(res, 404, 'Panier introuvable.');

    const ligne = panier.lignes.id(ligneId);
    if (!ligne) return reponseErreur(res, 404, 'Article introuvable dans le panier.');

    ligne.deleteOne();
    await panier.save();

    return res.json({
      success: true,
      message: 'Article retiré du panier avec succès.',
      data: { panier: await chargerPanierDetaille({ _id: panier._id }) },
    });
  } catch (erreur) {
    console.error('Erreur retirerDuPanier:', erreur);
    return reponseErreur(res, 500, "Erreur lors de la suppression de l'article.");
  }
};

/**
 * DELETE /api/acheteur/panier
 * Vide complètement le panier.
 */
export const viderPanier = async (req, res) => {
  try {
    const panier = await Panier.findOne({ acheteur: req.user._id });
    if (!panier) return reponseErreur(res, 404, 'Panier introuvable.');

    panier.lignes = [];
    await panier.save();

    return res.json({
      success: true,
      message: 'Panier vidé avec succès.',
      data: { panier: { _id: panier._id, lignes: [], total: 0, nombreArticles: 0, nombreIndisponibles: 0 } },
    });
  } catch (erreur) {
    console.error('Erreur viderPanier:', erreur);
    return reponseErreur(res, 500, 'Erreur lors de la suppression du panier.');
  }
};
