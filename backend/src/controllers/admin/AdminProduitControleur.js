import Produit from '../../models/Produit.js';
import { notifierModerationProduit } from '../../services/notificationService.js';
import { motifRecherche } from '../../utils/recherche.js';
import { lirePagination } from '../../utils/pagination.js';

/* ─────────────────────────────────────────────────────────────────────────────
   Helpers
───────────────────────────────────────────────────────────────────────────── */

const STATUTS_VALIDES = ['en_stock', 'en_rupture', 'faible'];

/** Projection légère pour la liste */
const PROJECTION_LISTE = {
  description: 0,
  attributs: 0,
  historiqueStatut: 0,
  notesAdmin: 0,
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/admin/produits/statistiques
   Vue globale : tous les produits de tous les vendeurs.
───────────────────────────────────────────────────────────────────────────── */
export const getStatistiquesProduits = async (_req, res) => {
  try {
    const [enStock, enRupture, faible, total, suspendus] = await Promise.all([
      Produit.countDocuments({ statut: 'en_stock' }),
      Produit.countDocuments({ statut: 'en_rupture' }),
      Produit.countDocuments({ statut: 'faible' }),
      Produit.countDocuments(),
      Produit.countDocuments({ 'moderation.statut': 'suspendu' }),
    ]);

    return res.status(200).json({
      success: true,
      data: { statistiques: { enStock, enRupture, faible, total, suspendus } },
    });
  } catch (erreur) {
    console.error('Erreur getStatistiquesProduits:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/admin/produits
   Liste paginée de TOUS les produits (tous vendeurs confondus).
   Filtres : statut, catégorie, vendeur, recherche texte.
───────────────────────────────────────────────────────────────────────────── */
export const getProduits = async (req, res) => {
  try {
    const {
      statut,
      categorie,
      vendeur,
    } = req.query;
    const { page, limite, saut } = lirePagination(req.query, { defaut: 10 });

    const filtre = {};

    if (statut && STATUTS_VALIDES.includes(statut))  filtre.statut    = statut;
    if (req.query.moderation === 'suspendu')          filtre['moderation.statut'] = 'suspendu';
    if (req.query.moderation === 'actif')             filtre['moderation.statut'] = { $ne: 'suspendu' };
    if (categorie)                                    filtre.categorie = categorie;
    if (vendeur)                                      filtre.vendeur   = vendeur;

    /* Recherche partielle (« chaus » trouve « Chaussures ») ; texte échappé, longueur bornée */
    const motif = motifRecherche(req.query.recherche);
    if (motif) filtre.$or = [{ nom: motif }, { reference: motif }];

    const [produits, total] = await Promise.all([
      Produit.find(filtre, PROJECTION_LISTE)
        .populate('categorie', 'nom slug')
        .populate('vendeur',   'nomEntreprise')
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
          total,
          page:       Number(page),
          limite:     Number(limite),
          totalPages: Math.ceil(total / Number(limite)),
        },
      },
    });
  } catch (erreur) {
    console.error('Erreur getProduits:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/admin/produits/:id
───────────────────────────────────────────────────────────────────────────── */
export const getProduitParId = async (req, res) => {
  try {
    const produit = await Produit.findById(req.params.id)
      .populate('categorie', 'nom slug attributs')
      .populate('vendeur',   'nomEntreprise emailContact')
      .populate('historiqueStatut.modifiePar', 'fullName email')
      .lean();

    if (!produit) {
      return res.status(404).json({ success: false, message: 'Produit introuvable.' });
    }

    return res.status(200).json({ success: true, data: { produit } });
  } catch (erreur) {
    console.error('Erreur getProduitParId:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   PATCH /api/admin/produits/:id/statut
   Modération : l'admin peut changer le statut d'un produit (vendeur).
───────────────────────────────────────────────────────────────────────────── */
export const modifierStatutProduit = async (req, res) => {
  try {
    const { statut, raison = '' } = req.body;

    if (!STATUTS_VALIDES.includes(statut)) {
      return res.status(422).json({
        success: false,
        message: `Statut invalide. Valeurs : ${STATUTS_VALIDES.join(', ')}.`,
      });
    }

    const produit = await Produit.findById(req.params.id);
    if (!produit) {
      return res.status(404).json({ success: false, message: 'Produit introuvable.' });
    }

    produit.statut  = statut;
    /* Synchronise le booléen enStock avec le statut */
    produit.enStock = statut !== 'en_rupture';

    produit.historiqueStatut.push({
      statut,
      modifiePar: req.user._id,
      raison:     raison.trim().slice(0, 500),
      modifieAt:  new Date(),
    });

    await produit.save();

    const miseAJour = await Produit.findById(produit._id)
      .populate('categorie', 'nom slug')
      .populate('vendeur', 'nomEntreprise')
      .lean();

    return res.status(200).json({
      success: true,
      message: `Produit ${statut}.`,
      data: { produit: miseAJour },
    });
  } catch (erreur) {
    console.error('Erreur modifierStatutProduit:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   PATCH /api/admin/produits/:id/moderation   { statut: 'suspendu' | 'actif', motif }
   Suspend (masque partout, bloque l'achat) ou réactive un produit.
   Le motif est obligatoire pour une suspension et transmis au vendeur.
───────────────────────────────────────────────────────────────────────────── */
export const modererProduit = async (req, res) => {
  try {
    const { statut } = req.body ?? {};
    const motif = String(req.body?.motif ?? '').trim().slice(0, 500);

    if (!['suspendu', 'actif'].includes(statut)) {
      return res.status(422).json({ success: false, message: 'Statut de modération invalide (suspendu ou actif).' });
    }
    if (statut === 'suspendu' && motif.length < 5) {
      return res.status(422).json({ success: false, message: 'Indiquez le motif de la suspension (il sera communiqué au vendeur).' });
    }

    const produit = await Produit.findByIdAndUpdate(
      req.params.id,
      { $set: { moderation: { statut, motif: statut === 'suspendu' ? motif : '', par: req.user._id, modifieAt: new Date() } } },
      { returnDocument: 'after', runValidators: true },
    )
      .populate('categorie', 'nom slug')
      .populate('vendeur', 'nomEntreprise utilisateur')
      .lean();

    if (!produit) return res.status(404).json({ success: false, message: 'Produit introuvable.' });

    notifierModerationProduit({
      vendeurUtilisateur: produit.vendeur?.utilisateur,
      nomProduit: produit.nom,
      suspendu: statut === 'suspendu',
      motif,
    });

    return res.status(200).json({
      success: true,
      message: statut === 'suspendu' ? 'Produit suspendu : il n’est plus visible ni achetable.' : 'Produit réactivé.',
      data: { produit },
    });
  } catch (erreur) {
    console.error('Erreur modererProduit:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   DELETE /api/admin/produits/:id
   Modération : l'admin peut supprimer un produit frauduleux ou non conforme.
───────────────────────────────────────────────────────────────────────────── */
export const supprimerProduit = async (req, res) => {
  try {
    const produit = await Produit.findByIdAndDelete(req.params.id);
    if (!produit) {
      return res.status(404).json({ success: false, message: 'Produit introuvable.' });
    }

    return res.status(200).json({
      success: true,
      message: 'Produit supprimé avec succès.',
    });
  } catch (erreur) {
    console.error('Erreur supprimerProduit:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};
