import { randomUUID } from 'crypto';
import { notifierNouvelleCommande } from './notificationService.js';
import mongoose from 'mongoose';
import Panier from '../models/Panier.js';
import Produit, { statutStock } from '../models/Produit.js';
import { analyserLigne } from './vendeursActifsService.js';
import Commande from '../models/Commande.js';
import Vendeur from '../models/Vendeur.js';
import User from '../models/User.js';
import {
  envoyerConfirmationCommande,
  envoyerNouvelleCommandeVendeur,
} from './emailService.js';
import { calculerOptionsLivraison, resoudreLivraison, ErreurLivraison } from './livraisonService.js';
import { getParametres, calculerCommission } from './parametresService.js';
import { DEVISE_DEFAUT, PAYS, codePaysDepuis, deviseDuPays } from '../config/referentiel.js';

/**
 * Service Checkout — logique métier du passage en caisse.
 *
 * Responsabilités :
 *  1. Valider les produits (existence, stock, vendeur approuvé).
 *  2. Regrouper les lignes par vendeur (une commande = une boutique).
 *  3. Calculer les frais de livraison de chaque boutique (tarifs du vendeur).
 *  4. Créer une commande distincte par vendeur (session Mongo).
 *  5. Décrémenter les stocks atomiquement.
 *  6. Vider le panier de l'acheteur.
 */

/**
 * Charge le panier de l'acheteur, valide les produits et regroupe les lignes par boutique.
 *
 * @returns {Promise<{ panier, produitMap: Map, groupes: Map<string, { vendeur, lignes, sousTotal }> }>}
 */
async function chargerPanierParBoutique(acheteurId) {
  const panier = await Panier.findOne({ acheteur: acheteurId }).lean();
  if (!panier || panier.lignes.length === 0) {
    throw new ErreurCheckout('Votre panier est vide.', 400);
  }

  const produitIds = [...new Set(panier.lignes.map((l) => l.produit.toString()))];
  const produits   = await Produit.find({ _id: { $in: produitIds } })
    .populate('vendeur', '_id nomEntreprise statut livraison adresse.codePays commission')
    .lean();

  const produitMap = new Map(produits.map((p) => [p._id.toString(), p]));

  /* Quantités cumulées par stock réel (combinaison, ou produit sans combinaison) :
     deux lignes qui puisent dans le même stock sont contrôlées ensemble */
  const cleStock = (ligne) => `${ligne.produit}:${ligne.combinaison ?? ''}`;
  const quantitesParStock = new Map();
  for (const ligne of panier.lignes) {
    quantitesParStock.set(cleStock(ligne), (quantitesParStock.get(cleStock(ligne)) ?? 0) + ligne.quantite);
  }

  const erreursStock = [];
  const analyses = new Map(); // ligne._id → analyse
  for (const ligne of panier.lignes) {
    const produit = produitMap.get(ligne.produit.toString());
    if (!produit) {
      erreursStock.push("Un produit de votre panier n'existe plus. Retirez-le pour continuer.");
      continue;
    }

    const analyse = analyserLigne(produit, ligne.combinaison, quantitesParStock.get(cleStock(ligne)));
    if (analyse.raison) {
      const nom = analyse.libelle ? `${produit.nom} (${analyse.libelle})` : produit.nom;
      erreursStock.push(`« ${nom} » : ${analyse.raison}`);
      continue;
    }
    analyses.set(String(ligne._id), analyse);
  }
  if (erreursStock.length > 0) {
    throw new ErreurCheckout([...new Set(erreursStock)].join(' | '), 422);
  }

  const groupes = new Map(); // vendeurId → { vendeur, lignes[], sousTotal }
  for (const ligne of panier.lignes) {
    const produit   = produitMap.get(ligne.produit.toString());
    const analyse   = analyses.get(String(ligne._id));
    const vendeurId = produit.vendeur._id.toString();
    const prix      = analyse.prix; // prix de la combinaison ou du produit, promo valide incluse

    if (!groupes.has(vendeurId)) groupes.set(vendeurId, { vendeur: produit.vendeur, lignes: [], sousTotal: 0 });
    const groupe = groupes.get(vendeurId);

    groupe.lignes.push({
      produit:      produit._id,
      combinaison:  analyse.combinaison?._id ?? null,
      nomProduit:   produit.nom,
      photoProduit: analyse.combinaison?.photo ?? produit.photoCouverture ?? null,
      reference:    analyse.combinaison?.reference || produit.reference || '',
      variante:     analyse.libelle || ligne.variante || '',
      quantite:     ligne.quantite,
      prixUnitaire: prix,
      sousTotal:    prix * ligne.quantite,
    });
    groupe.sousTotal += prix * ligne.quantite;
  }

  return { panier, produitMap, groupes };
}

/**
 * Options de livraison de chaque boutique du panier, pour une ville donnée.
 * Utilisé par le tunnel de commande pour afficher les choix et les frais.
 *
 * @returns {Promise<Array<{ vendeur, sousTotal, nombreArticles, options }>>}
 */
export async function calculerOptionsCheckout({ acheteurId, ville }) {
  const { groupes } = await chargerPanierParBoutique(acheteurId);

  return [...groupes.values()].map(({ vendeur, lignes, sousTotal }) => ({
    vendeur:        { _id: vendeur._id, nomEntreprise: vendeur.nomEntreprise },
    sousTotal,
    nombreArticles: lignes.reduce((n, l) => n + l.quantite, 0),
    options:        calculerOptionsLivraison(vendeur.livraison, { ville, sousTotal }),
  }));
}

/**
 * Passage en caisse : crée une commande par boutique.
 *
 * @param {object} params
 * @param {string} params.acheteurId
 * @param {object} params.adresseLivraison
 * @param {object} params.paiement
 * @param {Object<string, 'domicile'|'retrait'>} [params.livraisons] - Mode choisi par boutique (vendeurId → mode).
 *        Par défaut : domicile. Les frais sont toujours recalculés ici, jamais repris du client.
 * @param {string} [params.notesClient]
 * @returns {Promise<{ commandes: Commande[], groupeCommandeId: string }>}
 */
export async function validerPanier({
  acheteurId,
  adresseLivraison,
  paiement,
  livraisons = {},
  notesClient = '',
}) {
  /* ── 1-2. Panier validé et regroupé par boutique ──────────────────── */
  const { panier, produitMap, groupes } = await chargerPanierParBoutique(acheteurId);

  /* ── Pays et devise ───────────────────────────────────────────────── */
  const parametres = await getParametres();

  const codePaysLivraison = codePaysDepuis(adresseLivraison.pays || 'Bénin');
  if (!codePaysLivraison || !parametres.paysActifs.includes(codePaysLivraison)) {
    throw new ErreurCheckout(`La livraison n'est pas encore disponible vers ce pays (${adresseLivraison.pays || 'inconnu'}).`, 422);
  }
  /* Option A : chaque commande (= une boutique) est dans la devise du pays de la boutique,
     sans conversion. Un produit dont la devise ne correspond pas (boutique qui a changé
     de pays) est refusé plutôt que vendu au mauvais prix. */
  const deviseParVendeur = new Map();
  for (const [vendeurId, { vendeur }] of groupes) {
    deviseParVendeur.set(vendeurId, deviseDuPays(vendeur.adresse?.codePays));
  }
  const incoherent = [...produitMap.values()].find(
    (p) => (p.devise ?? DEVISE_DEFAUT) !== deviseParVendeur.get(p.vendeur._id.toString()),
  );
  if (incoherent) {
    throw new ErreurCheckout(`« ${incoherent.nom} » n'est momentanément pas disponible à la vente : retirez-le pour continuer.`, 422);
  }
  /* FedaPay : paiement en FCFA (XOF) uniquement */
  if (paiement.methode === 'en_ligne' && [...deviseParVendeur.values()].some((d) => d !== 'XOF')) {
    throw new ErreurCheckout('Le paiement en ligne est disponible uniquement pour les boutiques en FCFA. Choisissez le paiement à la livraison.', 422);
  }
  const adresseNormalisee = { ...adresseLivraison, codePays: codePaysLivraison, pays: PAYS[codePaysLivraison].nom };

  /* ── 3. Frais de livraison par boutique (avant toute écriture) ────── */
  const livraisonParVendeur = new Map();
  try {
    for (const [vendeurId, { vendeur, sousTotal }] of groupes) {
      livraisonParVendeur.set(vendeurId, resoudreLivraison(vendeur.livraison, {
        ville:       adresseLivraison.ville,
        sousTotal,
        mode:        livraisons[vendeurId] ?? 'domicile',
        nomBoutique: vendeur.nomEntreprise,
      }));
    }
  } catch (erreur) {
    if (erreur instanceof ErreurLivraison) throw new ErreurCheckout(erreur.message, 422);
    throw erreur;
  }

  /* ── 4. Créer les commandes dans une session Mongo (atomique) ─────── */
  const session          = await mongoose.startSession();
  const groupeCommandeId = randomUUID();
  const commandesCrees   = [];

  try {
    await session.withTransaction(async () => {
      for (const [vendeurId, { vendeur, lignes, sousTotal }] of groupes) {
        const { fraisLivraison, livraison } = livraisonParVendeur.get(vendeurId);
        const total = sousTotal + fraisLivraison;
        const devise = deviseParVendeur.get(vendeurId);
        /* Commission figée au moment de la commande (0 tant que le module est désactivé) */
        const { active, taux, montant, montantNetVendeur } = calculerCommission(parametres, vendeur, sousTotal, devise);

        const [commande] = await Commande.create(
          [
            {
              groupeCommandeId,
              acheteur:          acheteurId,
              vendeur:           vendeurId,
              lignes,
              sousTotal,
              fraisLivraison,
              remise:            0,
              total,
              devise,
              paysVendeur:       vendeur.adresse?.codePays ?? null,
              commission:        { active, taux, montant },
              montantNetVendeur,
              adresseLivraison:  adresseNormalisee,
              livraison,
              /* Seule la méthode vient du client : statut, référence et date de
                 paiement sont décidés par le serveur (jamais « payé » à la création) */
              paiement: {
                methode:    paiement.methode,
                passerelle: paiement.methode === 'en_ligne' ? 'fedapay' : null,
                statut:     'en_attente',
                montant:    total,
                devise,
              },
              notesClient:       notesClient.trim().slice(0, 500),
              statut:            'en_attente',
              historiqueStatut: [
                {
                  statut:    'en_attente',
                  raison:    'Commande créée lors du passage en caisse.',
                  modifieAt: new Date(),
                },
              ],
            },
          ],
          { session }
        );

        commandesCrees.push(commande);
      }

      /* ── 5. Décrémenter les stocks atomiquement ─────────────────── */
      /* Chaque opération ne réussit que si le stock suffit ENCORE au moment
         de l'écriture (protection contre deux achats simultanés). Pour une
         combinaison, son stock ET le stock global du produit sont décrémentés
         ensemble, ce qui garde la somme cohérente. */
      const operations = panier.lignes.map((ligne) => ({
        updateOne: ligne.combinaison
          ? {
            filter: {
              _id: ligne.produit,
              combinaisons: { $elemMatch: { _id: ligne.combinaison, actif: true, stock: { $gte: ligne.quantite } } },
            },
            update: { $inc: { 'combinaisons.$.stock': -ligne.quantite, quantiteDisponible: -ligne.quantite } },
          }
          : {
            filter: { _id: ligne.produit, quantiteDisponible: { $gte: ligne.quantite } },
            update: { $inc: { quantiteDisponible: -ligne.quantite } },
          },
      }));

      const resultat = await Produit.bulkWrite(operations, { session, ordered: true });

      /* Vérifier que tous les stocks ont bien été mis à jour */
      if (resultat.modifiedCount !== panier.lignes.length) {
        throw new ErreurCheckout(
          'Stock insuffisant pour un ou plusieurs produits (achat simultané). Veuillez rafraîchir votre panier.',
          409
        );
      }

      /* Statuts de stock recalculés à partir des quantités RÉELLES après décrément */
      const apres = await Produit.find({ _id: { $in: [...produitMap.keys()] } })
        .select('quantiteDisponible')
        .session(session)
        .lean();
      for (const p of apres) {
        await Produit.updateOne(
          { _id: p._id },
          { statut: statutStock(p.quantiteDisponible), enStock: p.quantiteDisponible > 0 },
          { session }
        );
      }

      /* ── 6. Vider le panier ──────────────────────────────────────── */
      await Panier.updateOne(
        { acheteur: acheteurId },
        { $set: { lignes: [], derniereActivite: new Date() } },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  return { commandes: commandesCrees, groupeCommandeId };
}

/**
 * Envoie les notifications email post-checkout (hors transaction, best-effort).
 * Appelé après que la transaction Mongo ait réussi.
 */
export async function envoyerEmailsCheckout({ acheteurId, commandesCrees, groupeCommandeId, adresseLivraison }) {
  try {
    const acheteur = await User.findById(acheteurId).select('email fullName').lean();
    if (!acheteur) return;

    /* Enrichir les commandes avec les infos vendeur pour les emails */
    const commandesAvecVendeur = await Promise.all(
      commandesCrees.map(async (cmd) => {
        const vendeur = await Vendeur.findById(cmd.vendeur).select('nomEntreprise emailContact utilisateur').lean();
        notifierNouvelleCommande({ vendeurUtilisateur: vendeur?.utilisateur, numero: cmd.numero, total: cmd.total, devise: cmd.devise });
        return {
          _id:        cmd._id,
          numero:     cmd.numero,
          total:      cmd.total,
          devise:     cmd.devise,
          lignes:     cmd.lignes,
          vendeurNom: vendeur?.nomEntreprise ?? 'Boutique',
          vendeurEmail: vendeur?.emailContact ?? null,
        };
      })
    );

    /* Email de confirmation à l'acheteur */
    envoyerConfirmationCommande({
      emailAcheteur:   acheteur.email,
      acheteurNom:     acheteur.fullName,
      commandes:       commandesAvecVendeur,
      groupeCommandeId,
      adresseLivraison,
    }).catch((err) => console.error('Email confirmation acheteur:', err.message));

    /* Email à chaque vendeur */
    for (const cmd of commandesAvecVendeur) {
      if (cmd.vendeurEmail) {
        envoyerNouvelleCommandeVendeur({
          emailVendeur: cmd.vendeurEmail,
          vendeurNom:   cmd.vendeurNom,
          commande:     { numero: cmd.numero, total: cmd.total, devise: cmd.devise, lignes: cmd.lignes },
        }).catch((err) => console.error(`Email vendeur (${cmd.vendeurNom}):`, err.message));
      }
    }
  } catch (err) {
    console.error('Erreur envoyerEmailsCheckout:', err.message);
  }
}

/* ── Erreur métier checkout ────────────────────────────────────────────── */
export class ErreurCheckout extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name       = 'ErreurCheckout';
    this.statusCode = statusCode;
  }
}
