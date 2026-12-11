import Produit from '../../models/Produit.js';
import { filtreProduitsPublics } from '../../services/vendeursActifsService.js';

/** Champs d'une carte produit (aCombinaisons : l'acheteur doit choisir une option) */
const CHAMPS_CARTE =
  'nom slug photoCouverture variantesPhotos prix prixPromotionnel categorie vendeur enStock statut noteMoyenne nombreAvis aCombinaisons';
import Categorie from '../../models/Categorie.js';
import Commande from '../../models/Commande.js';
import mongoose from 'mongoose';

const NB_PRODUITS_ACCUEIL = 20;

/* Classement des ventes : calcul en base coûteux, mis en cache 10 minutes */
const DUREE_CACHE_VENTES_MS = 10 * 60 * 1000;
let cacheVentes = { ids: null, expire: 0 };

/** Produits les plus vendus (commandes payées à livrées des 90 derniers jours) */
async function classementVentes() {
  if (cacheVentes.ids && cacheVentes.expire > Date.now()) return cacheVentes.ids;
  const depuis = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const lignes = await Commande.aggregate([
    { $match: { createdAt: { $gte: depuis }, statut: { $in: ['payee', 'en_preparation', 'expediee', 'livree'] } } },
    { $unwind: '$lignes' },
    { $group: { _id: '$lignes.produit', vendus: { $sum: '$lignes.quantite' } } },
    { $sort: { vendus: -1, _id: 1 } },
    { $limit: 100 },
  ]);
  const ids = lignes.map((l) => l._id);
  cacheVentes = { ids, expire: Date.now() + DUREE_CACHE_VENTES_MS };
  return ids;
}

/**
 * Meilleures ventes encore disponibles, dans l'ordre des ventes. Complétées par les
 * produits les mieux notés tant que la boutique a peu d'historique de commandes.
 */
async function getMeilleuresVentes(filtrePublic) {
  const ids = await classementVentes();
  const vendus = ids.length
    ? await Produit.find({ ...filtrePublic, _id: { $in: ids } })
      .select(CHAMPS_CARTE).populate('categorie', 'nom slug').populate('vendeur', 'nomEntreprise').lean()
    : [];
  const rang = new Map(ids.map((id, i) => [String(id), i]));
  const ordonnes = vendus
    .sort((a, b) => rang.get(String(a._id)) - rang.get(String(b._id)))
    .slice(0, NB_PRODUITS_ACCUEIL);

  if (ordonnes.length >= NB_PRODUITS_ACCUEIL) return ordonnes;

  const complement = await Produit.find({ ...filtrePublic, _id: { $nin: ordonnes.map((p) => p._id) } })
    .select(CHAMPS_CARTE).populate('categorie', 'nom slug').populate('vendeur', 'nomEntreprise')
    .sort({ noteMoyenne: -1, nombreAvis: -1, createdAt: -1 })
    .limit(NB_PRODUITS_ACCUEIL - ordonnes.length)
    .lean();
  return [...ordonnes, ...complement];
}
import { getMeilleuresPromotions, getPromotionsPaginees, getPublicitesAccueil } from '../../services/vitrineService.js';

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/acheteur/accueil
   Retourne les données de la page d'accueil :
   - catégories racines actives
   - produits vedettes (best sellers / nouveautés approuvés)
   - campagnes publicitaires actives (haut et milieu de page)
   - meilleures promotions en cours (triées par remise)
───────────────────────────────────────────────────────────────────────────── */
export const getAccueil = async (_req, res) => {
  try {
    /* Produits publics de boutiques approuvées uniquement */
    const filtrePublic = await filtreProduitsPublics();

    const [categories, nouveautes, bestSellers, publicites, promotions] = await Promise.all([
      /* Catégories racines actives, triées par ordre */
      Categorie.find({ parent: null, active: true })
        .select('nom slug icone image')
        .sort({ ordre: 1, nom: 1 })
        .limit(50)
        .lean(),

      /* Nouveautés : les plus récents (20 = 4 rangées ; la suite est dans le catalogue) */
      Produit.find(filtrePublic)
        .select(CHAMPS_CARTE)
        .populate('categorie', 'nom slug')
        .populate('vendeur', 'nomEntreprise')
        .sort({ createdAt: -1 })
        .limit(NB_PRODUITS_ACCUEIL)
        .lean(),

      /* Meilleures ventes réelles (quantités vendues sur 90 jours) */
      getMeilleuresVentes(filtrePublic),

      getPublicitesAccueil(),
      getMeilleuresPromotions(12),
    ]);

    return res.status(200).json({
      success: true,
      data: { categories, nouveautes, bestSellers, publicites, promotions },
    });
  } catch (erreur) {
    console.error('Erreur getAccueil:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/acheteur/produits/promotions?page=1&tri=remise&categorie=<id>
   Tous les produits en promotion (page « Promotions »).
   tri : remise (défaut) | prix_asc | prix_desc | recent
───────────────────────────────────────────────────────────────────────────── */
export const getPromotions = async (req, res) => {
  try {
    const page      = Math.max(1, Number(req.query.page) || 1);
    const limite    = Math.min(48, Math.max(1, Number(req.query.limite) || 24));
    const categorie = mongoose.isValidObjectId(req.query.categorie)
      ? new mongoose.Types.ObjectId(String(req.query.categorie))
      : undefined;

    const data = await getPromotionsPaginees({ page, limite, tri: req.query.tri, categorie });
    return res.status(200).json({ success: true, data });
  } catch (erreur) {
    console.error('Erreur getPromotions:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};
