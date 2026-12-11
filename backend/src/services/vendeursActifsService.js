import Vendeur from '../models/Vendeur.js';
import {
  FILTRE_PRODUIT_PUBLIC, estRetireDuPublic, trouverCombinaison, prixPaye, libelleCombinaison,
} from '../models/Produit.js';

/**
 * Source unique de vérité pour la visibilité publique des produits :
 * un produit n'est public que s'il est en stock, non suspendu par
 * l'administration ET vendu par une boutique APPROUVÉE.
 *
 * Une boutique suspendue (ou en attente) disparaît ainsi partout :
 * catalogue, recherche, accueil, promotions, publicités, catégories,
 * produits similaires — et ses produits ne peuvent plus être ajoutés
 * au panier ni commandés.
 */

/* Cache court : la liste des boutiques approuvées est lue à chaque page publique */
const DUREE_CACHE_MS = 30 * 1000;
let cache = { expire: 0, ids: null };

/** Identifiants des boutiques approuvées (cache 30 s) */
export async function idsVendeursApprouves() {
  if (!cache.ids || Date.now() > cache.expire) {
    cache = {
      ids: await Vendeur.distinct('_id', { statut: 'approuve' }),
      expire: Date.now() + DUREE_CACHE_MS,
    };
  }
  return cache.ids;
}

/** À appeler quand le statut d'une boutique change : effet immédiat partout */
export function invaliderCacheVendeurs() {
  cache = { expire: 0, ids: null };
}

/**
 * Filtre MongoDB des produits publics (stock + modération + boutique approuvée).
 * À utiliser à la place de FILTRE_PRODUIT_PUBLIC sur toute page publique.
 */
export async function filtreProduitsPublics() {
  return { ...FILTRE_PRODUIT_PUBLIC, vendeur: { $in: await idsVendeursApprouves() } };
}

/**
 * Raison pour laquelle un produit ne peut pas être acheté, ou null s'il peut l'être.
 * Le vendeur doit être peuplé avec son `statut`.
 *
 * @param {object|null} produit
 * @returns {string|null}
 */
export function raisonIndisponibilite(produit) {
  if (!produit) return "Ce produit n'existe plus.";
  if (estRetireDuPublic(produit)) return "Ce produit n'est plus disponible à la vente.";
  if (!produit.vendeur || produit.vendeur.statut !== 'approuve') return "La boutique de ce produit n'est plus disponible.";
  if (!produit.enStock || produit.statut === 'en_rupture' || produit.quantiteDisponible <= 0) return 'Produit en rupture de stock.';
  return null;
}

/**
 * Analyse complète d'une ligne d'achat (panier, ajout, commande) :
 * produit, boutique, combinaison choisie, stock et prix.
 *
 * @param {object} produit       - produit avec `vendeur.statut` et `combinaisons`
 * @param {string|null} combinaisonId
 * @param {number} quantite
 * @returns {{ raison: string|null, combinaison: object|null, stock: number, prix: number, libelle: string }}
 */
export function analyserLigne(produit, combinaisonId, quantite) {
  const vide = { combinaison: null, stock: 0, prix: 0, libelle: '' };
  const raisonProduit = raisonIndisponibilite(produit);
  if (raisonProduit) return { ...vide, raison: raisonProduit };

  let combinaison = null;
  let stock;
  if (produit.combinaisons?.length) {
    if (!combinaisonId) return { ...vide, raison: 'Choisissez une option avant de commander.' };
    combinaison = trouverCombinaison(produit, combinaisonId);
    if (!combinaison) return { ...vide, raison: "L'option choisie n'existe plus. Retirez l'article et choisissez-en une autre." };
    if (combinaison.actif === false) return { ...vide, raison: "L'option choisie n'est plus proposée." };
    stock = combinaison.stock;
  } else {
    if (combinaisonId) return { ...vide, raison: "Les options de ce produit ont changé. Retirez l'article et ajoutez-le à nouveau." };
    stock = produit.quantiteDisponible;
  }

  const libelle = libelleCombinaison(combinaison);
  const base = { combinaison, stock, prix: prixPaye(produit, combinaison), libelle };

  if (stock <= 0) {
    return { ...base, raison: combinaison ? `« ${libelle} » est en rupture de stock.` : 'Produit en rupture de stock.' };
  }
  if (quantite > stock) return { ...base, raison: `Stock insuffisant (disponible : ${stock}).` };
  return { ...base, raison: null };
}
