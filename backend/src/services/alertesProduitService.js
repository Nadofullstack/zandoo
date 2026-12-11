import Favori from '../models/Favori.js';
import Abonnement from '../models/Abonnement.js';
import Vendeur from '../models/Vendeur.js';
import Commande from '../models/Commande.js';
import Produit, { prixPaye, estRetireDuPublic } from '../models/Produit.js';
import {
  notifierBaissePrix,
  notifierRetourStock,
  notifierNouveauteBoutique,
} from './notificationService.js';

/**
 * Alertes acheteurs déclenchées par les actions du vendeur sur ses produits :
 *   - baisse de prix / promotion  → clients ayant le produit en favori ;
 *   - retour en stock              → clients ayant le produit en favori ;
 *   - nouveau produit              → abonnés de la boutique, clients ayant des
 *                                    favoris dans la boutique ou y ayant été livrés.
 * Chaque utilisateur peut couper ces alertes (préférences de notification).
 *
 * Tout est exécuté APRÈS la réponse HTTP (setImmediate) : le vendeur n'attend
 * jamais l'envoi, et une erreur d'envoi n'annule jamais sa modification.
 * L'anti-doublon (délai par clé) est géré par notificationService.
 */

/** Baisse minimale (en %) pour prévenir les clients : évite les alertes pour 5 FCFA */
const BAISSE_MIN = 0.03;

/** Prix le plus bas réellement payable (combinaisons actives comprises) */
export const prixPlancher = (produit) => {
  const actives = (produit.combinaisons ?? []).filter((c) => c.actif !== false);
  return actives.length
    ? Math.min(...actives.map((c) => prixPaye(produit, c)))
    : prixPaye(produit);
};

/** Le produit peut-il être acheté (hors statut de la boutique) ? */
const estAchetable = (produit) =>
  !estRetireDuPublic(produit) && produit.statut !== 'en_rupture' && Number(produit.quantiteDisponible) > 0;

/** État du produit avant modification, à comparer après l'enregistrement */
export const instantaneAlerte = (produit) => ({
  prix:      prixPlancher(produit),
  achetable: estAchetable(produit),
});

/** Utilisateur propriétaire de la boutique si elle est approuvée, sinon null */
const proprietaireBoutiqueApprouvee = async (vendeurId) =>
  Vendeur.findOne({ _id: vendeurId, statut: 'approuve' }).select('utilisateur nomEntreprise').lean();

const sansVendeur = (ids, vendeur) => ids.filter((id) => String(id) !== String(vendeur.utilisateur));

const enArrierePlan = (contexte, tache) =>
  setImmediate(() => tache().catch((erreur) => console.error(`Alerte ${contexte} non envoyée:`, erreur.message)));

/**
 * Compare l'état avant/après d'un produit modifié et prévient les clients
 * concernés (retour en stock prioritaire sur la baisse de prix).
 */
export function declencherAlertesProduit(avant, produit) {
  if (!avant || !produit) return;
  const apres = instantaneAlerte(produit);
  if (!apres.achetable) return; // ni promo ni retour à annoncer sur un produit indisponible

  const retour = !avant.achetable;
  const baisse = avant.prix > 0 && apres.prix <= avant.prix * (1 - BAISSE_MIN);
  if (!retour && !baisse) return;

  enArrierePlan('produit', async () => {
    const vendeur = await proprietaireBoutiqueApprouvee(produit.vendeur);
    if (!vendeur) return;

    const destinataires = sansVendeur(await Favori.distinct('utilisateur', { produit: produit._id }), vendeur);
    if (!destinataires.length) return;

    if (retour) await notifierRetourStock({ destinataires, produit });
    else await notifierBaissePrix({ destinataires, produit, ancienPrix: avant.prix, nouveauPrix: apres.prix });
  });
}

/** Nouveau produit publié : prévient les clients déjà intéressés par la boutique. */
export function annoncerNouveauProduit(produit) {
  if (!produit || !estAchetable(produit)) return;

  enArrierePlan('nouveauté', async () => {
    const vendeur = await proprietaireBoutiqueApprouvee(produit.vendeur);
    if (!vendeur) return;

    /* Index utilisés : produits.vendeur, favoris.produit, commandes.vendeur */
    const idsProduits = await Produit.distinct('_id', { vendeur: produit.vendeur, _id: { $ne: produit._id } });
    const [abonnes, favoris, clients] = await Promise.all([
      Abonnement.distinct('utilisateur', { vendeur: produit.vendeur }),
      idsProduits.length ? Favori.distinct('utilisateur', { produit: { $in: idsProduits } }) : [],
      Commande.distinct('acheteur', { vendeur: produit.vendeur, statut: 'livree' }),
    ]);

    const destinataires = sansVendeur([...abonnes, ...favoris, ...clients], vendeur);
    if (!destinataires.length) return;

    await notifierNouveauteBoutique({
      destinataires,
      produit: { _id: produit._id, nom: produit.nom, slug: produit.slug, prix: prixPlancher(produit), vendeur: produit.vendeur },
      nomBoutique: vendeur.nomEntreprise,
    });
  });
}
