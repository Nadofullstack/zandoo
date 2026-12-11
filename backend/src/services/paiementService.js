import env from '../config/env.js';
import Commande from '../models/Commande.js';
import PaiementEnLigne from '../models/PaiementEnLigne.js';
import User from '../models/User.js';
import { creerTransaction, lireTransaction, ErreurFedapay } from './fedapayService.js';
import { envoyerEmailsCheckout } from './checkoutService.js';

/**
 * Paiement en ligne d'un passage en caisse (FedaPay).
 *
 * Parcours :
 *  1. Checkout « en_ligne » → commandes créées en attente de paiement, puis
 *     demarrerPaiement() → lien FedaPay renvoyé au site, qui y redirige l'acheteur.
 *  2. FedaPay renvoie l'acheteur sur /paiement/retour/:groupe?id=…&status=…
 *     et/ou appelle notre webhook → synchroniserTransaction(id) relit le statut
 *     AUPRÈS DE FEDAPAY (jamais celui de l'URL ou du webhook).
 *  3. Paiement approuvé → commandes « payée », vendeurs et acheteur prévenus,
 *     une seule fois (drapeau `traite` posé de façon atomique).
 */

export class ErreurPaiement extends Error {
  constructor(message, statusCode = 422) {
    super(message);
    this.name = 'ErreurPaiement';
    this.statusCode = statusCode;
  }
}

/** Délai laissé à l'acheteur pour payer, à compter du passage en caisse.
    Au-delà, la commande est annulée et le stock libéré (expirationCommandesService). */
export const DELAI_PAIEMENT_MS = 24 * 3600 * 1000;

/** Plus aucun lien de paiement n'est délivré quand il reste moins que cette marge
    (évite un paiement qui aboutirait juste après l'annulation automatique). */
export const MARGE_FIN_PAIEMENT_MS = 60 * 60 * 1000;

const STATUTS_PAYES   = ['approved', 'transferred'];
const STATUTS_ECHECS  = ['declined', 'canceled', 'expired'];

/** URL de retour après paiement (FedaPay y ajoute ?id=…&status=…) */
const urlRetour = (groupeCommandeId) =>
  `${(env.server.clientUrl || 'http://localhost:5173').replace(/\/$/, '')}/paiement/retour/${groupeCommandeId}`;

/** Commandes encore à payer d'un groupe appartenant à l'acheteur */
async function commandesAPayer(groupeCommandeId, acheteurId) {
  const commandes = await Commande.find({ groupeCommandeId, acheteur: acheteurId }).lean();
  if (!commandes.length) throw new ErreurPaiement('Commande introuvable.', 404);
  if (commandes.some((c) => c.paiement?.methode !== 'en_ligne')) {
    throw new ErreurPaiement('Cette commande se règle à la livraison.', 409);
  }
  const actives = commandes.filter((c) => c.statut !== 'annulee');
  if (!actives.length) throw new ErreurPaiement('Cette commande a été annulée.', 409);
  if (actives.every((c) => c.paiement?.statut === 'paye')) throw new ErreurPaiement('Cette commande est déjà payée.', 409);

  /* Délai de paiement (presque) écoulé : la commande va être annulée et son stock libéré */
  const premiere = Math.min(...actives.map((c) => new Date(c.createdAt).getTime()));
  if (Date.now() > premiere + DELAI_PAIEMENT_MS - MARGE_FIN_PAIEMENT_MS) {
    throw new ErreurPaiement('Le délai de paiement de cette commande est dépassé. Elle va être annulée : repassez commande si vous souhaitez toujours ces articles.', 409);
  }
  return actives;
}

/**
 * Crée (ou recrée, en cas de nouvel essai) la transaction FedaPay d'un groupe.
 * @returns {Promise<{ urlPaiement: string }>}
 */
export async function demarrerPaiement({ groupeCommandeId, acheteurId }) {
  /* Un essai précédent a peut-être abouti entre-temps : on vérifie avant d'en créer un autre */
  const existant = await PaiementEnLigne.findOne({ groupeCommandeId, acheteur: acheteurId });
  if (existant && !existant.traite) {
    try { await synchroniserTransaction(existant.transactionId); } catch { /* best-effort */ }
  }

  const commandes = await commandesAPayer(groupeCommandeId, acheteurId);
  if (commandes.some((c) => (c.devise ?? 'XOF') !== 'XOF')) {
    throw new ErreurPaiement('Le paiement en ligne est disponible uniquement en FCFA (XOF).', 409);
  }
  const montant = commandes.reduce((s, c) => s + c.total, 0);
  if (montant <= 0) throw new ErreurPaiement('Montant à payer invalide.', 409);

  /* Transaction encore en cours pour le même montant : on la réutilise plutôt que d'en
     créer une seconde (sinon l'acheteur pourrait payer deux fois). FedaPay l'expire après 24 h. */
  const actualise = existant && await PaiementEnLigne.findById(existant._id);
  const age = actualise ? Date.now() - new Date(actualise.updatedAt).getTime() : Infinity;
  if (actualise && actualise.statut === 'pending' && actualise.urlPaiement && actualise.montant === montant && age < 23 * 3600 * 1000) {
    return { urlPaiement: actualise.urlPaiement };
  }

  const acheteur = await User.findById(acheteurId).select('email fullName').lean();
  const [prenom, ...reste] = String(acheteur?.fullName ?? '').trim().split(/\s+/);

  /* 1er essai = 1 ; ensuite : essais précédents archivés + celui en cours + le nouveau */
  const numeroEssai = actualise ? actualise.essais.length + 2 : 1;
  const referenceMarchand = `${groupeCommandeId}-${numeroEssai}`;
  const numeros = commandes.map((c) => c.numero).join(', ');

  const { transaction, urlPaiement } = await creerTransaction({
    montant,
    description: `ZANDOO — commande${commandes.length > 1 ? 's' : ''} ${numeros}`,
    urlRetour:   urlRetour(groupeCommandeId),
    referenceMarchand,
    client:      { email: acheteur?.email, prenom, nom: reste.join(' ') },
    metadonnees: { groupeCommandeId },
  });

  if (actualise) {
    actualise.essais.push({ transactionId: actualise.transactionId, statut: actualise.statut });
    Object.assign(actualise, {
      transactionId: transaction.id, referenceMarchand, montant, statut: transaction.statut, urlPaiement,
    });
    await actualise.save();
  } else {
    await PaiementEnLigne.create({
      groupeCommandeId, acheteur: acheteurId, transactionId: transaction.id,
      referenceMarchand, montant, devise: 'XOF', statut: transaction.statut, urlPaiement,
    });
  }

  await Commande.updateMany(
    { groupeCommandeId, acheteur: acheteurId, 'paiement.statut': { $ne: 'paye' } },
    { $set: { 'paiement.reference': transaction.id, 'paiement.passerelle': 'fedapay', 'paiement.statut': 'en_attente' } },
  );

  return { urlPaiement };
}

/**
 * Relit une transaction auprès de FedaPay et met les commandes à jour.
 * Idempotent : peut être appelée plusieurs fois (retour navigateur + webhook).
 *
 * @returns {Promise<{ groupeCommandeId: string, statut: string, payee: boolean }>}
 */
export async function synchroniserTransaction(transactionId) {
  const id = String(transactionId);
  const paiement = await PaiementEnLigne.findOne({ $or: [{ transactionId: id }, { 'essais.transactionId': id }] });
  if (!paiement) throw new ErreurPaiement('Paiement introuvable.', 404);

  const transaction = await lireTransaction(id);
  const estCourante = paiement.transactionId === id;

  if (estCourante && paiement.statut !== transaction.statut) {
    paiement.statut = transaction.statut;
    await paiement.save();
  }

  if (STATUTS_PAYES.includes(transaction.statut)) {
    /* Montant payé inférieur à l'attendu : on ne valide pas (et on alerte) */
    if (transaction.montant < paiement.montant) {
      console.error(`⚠️  Paiement ${id} : montant ${transaction.montant} < attendu ${paiement.montant} (groupe ${paiement.groupeCommandeId})`);
      return { groupeCommandeId: paiement.groupeCommandeId, statut: 'montant_incorrect', payee: false };
    }
    await validerPaiement(paiement, transaction);
    return { groupeCommandeId: paiement.groupeCommandeId, statut: 'approved', payee: true };
  }

  if (estCourante && STATUTS_ECHECS.includes(transaction.statut) && !paiement.traite) {
    await Commande.updateMany(
      { groupeCommandeId: paiement.groupeCommandeId, 'paiement.statut': 'en_attente' },
      { $set: { 'paiement.statut': 'echoue' } },
    );
  }

  return { groupeCommandeId: paiement.groupeCommandeId, statut: transaction.statut, payee: paiement.traite };
}

/** Marque les commandes payées et prévient tout le monde — une seule fois */
async function validerPaiement(paiement, transaction) {
  const pris = await PaiementEnLigne.findOneAndUpdate(
    { _id: paiement._id, traite: false },
    { $set: { traite: true, transactionValidee: transaction.id, statut: transaction.statut, approuveAt: transaction.approuveeAt ?? new Date() } },
    { returnDocument: 'after' },
  );
  if (!pris) {
    /* Déjà traité (retour navigateur + webhook). Si c'est une AUTRE transaction qui a été
       payée, l'acheteur a payé deux fois : à rembourser. */
    const deja = await PaiementEnLigne.findById(paiement._id).select('transactionValidee').lean();
    if (deja?.transactionValidee && deja.transactionValidee !== transaction.id) {
      console.warn(`⚠️  Double paiement sur le groupe ${paiement.groupeCommandeId} : transaction ${transaction.id} à rembourser (déjà payé par ${deja.transactionValidee}).`);
    }
    return;
  }

  const maintenant = new Date();
  const commandes = await Commande.find({ groupeCommandeId: paiement.groupeCommandeId });
  const payees = [];

  for (const commande of commandes) {
    commande.paiement.statut    = 'paye';
    commande.paiement.payeAt    = maintenant;
    commande.paiement.reference = transaction.id;

    if (commande.statut === 'en_attente') {
      commande.statut  = 'payee';
      commande.payeeAt = maintenant;
      commande.historiqueStatut.push({ statut: 'payee', raison: 'Paiement en ligne confirmé (FedaPay).', modifieAt: maintenant });
      payees.push(commande);
    } else if (commande.statut === 'annulee') {
      /* Annulée pendant que l'acheteur payait : l'argent doit lui être rendu */
      console.warn(`⚠️  Commande ${commande.numero} payée après annulation : remboursement à effectuer (transaction ${transaction.id}).`);
    }
    await commande.save();
  }

  /* Vendeurs et acheteur prévenus maintenant seulement (pas avant paiement) */
  if (payees.length) {
    envoyerEmailsCheckout({
      acheteurId:       paiement.acheteur,
      commandesCrees:   payees,
      groupeCommandeId: paiement.groupeCommandeId,
      adresseLivraison: payees[0].adresseLivraison,
    });
  }
}

/** Erreurs connues → réponse HTTP propre */
export const estErreurPaiement = (e) => e instanceof ErreurPaiement || e instanceof ErreurFedapay;
