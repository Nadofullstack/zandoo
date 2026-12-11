import env from '../config/env.js';
import Vendeur from '../models/Vendeur.js';
import Produit from '../models/Produit.js';
import PaiementAbonnement from '../models/PaiementAbonnement.js';
import User from '../models/User.js';
import {
  DUREES_ABONNEMENT, FORMULES_DEFAUT, FORMULE_GRATUITE,
} from '../models/ParametresPlateforme.js';
import { formatMontant } from '../config/referentiel.js';
import { getParametres } from './parametresService.js';
import {
  creerTransaction, lireTransaction, fedapayConfigure, ErreurFedapay,
} from './fedapayService.js';
import { notifier } from './notificationService.js';

/**
 * Abonnement vendeur (module « abonnementVendeur »).
 *
 * Règles :
 *  - Seul avantage d'une formule : le nombre de produits en ligne (null = illimité).
 *  - Module désactivé → aucune limite (fonctionnement V1).
 *  - Paiement FedaPay pour 1, 3, 6 ou 12 mois. Renouveler la même formule prolonge
 *    l'échéance ; changer de formule démarre tout de suite, le temps restant étant
 *    converti au prorata des prix (aucun jour payé n'est perdu).
 *  - Échéance : rappels à J-7 et J-1, puis délai de grâce (formule maintenue),
 *    puis retour à la formule gratuite. Les produits au-delà de la limite sont
 *    masqués (jamais supprimés) et réaffichés au renouvellement.
 *  - Activer le module ne masque rien : les boutiques au-delà de la limite gardent
 *    leurs produits, mais ne peuvent plus en publier de nouveaux.
 */

export class ErreurAbonnement extends Error {
  constructor(message, statusCode = 422, code = undefined) {
    super(message);
    this.name = 'ErreurAbonnement';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export const estErreurAbonnement = (e) => e instanceof ErreurAbonnement || e instanceof ErreurFedapay;

const JOUR_MS = 24 * 3600 * 1000;
const STATUTS_PAYES  = ['approved', 'transferred'];
const LIEN_ABONNEMENT = '/vendeur/abonnement';

/* ── Formules ──────────────────────────────────────────────────────────────── */

export const formulesDe = (p) => (p?.abonnement?.formules?.length ? p.abonnement.formules : FORMULES_DEFAUT);
export const trouverFormule = (p, code) => formulesDe(p).find((f) => f.code === code) ?? null;
const formuleGratuite = (p) => trouverFormule(p, FORMULE_GRATUITE) ?? FORMULES_DEFAUT[0];
const delaiGrace = (p) => p?.abonnement?.delaiGraceJours ?? 3;

/** Ajoute des mois calendaires (31 janvier + 1 mois → 28/29 février) */
export function ajouterMois(date, mois) {
  const d = new Date(date);
  const jour = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + mois);
  const dernierJour = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(jour, dernierJour));
  return d;
}

/**
 * État d'abonnement d'une boutique.
 * @returns {{ moduleActif: boolean, etat: 'inactif'|'gratuit'|'actif'|'grace'|'expire',
 *             formule: object, formuleSouscrite: string, expireAt: Date|null, finGraceAt: Date|null,
 *             limiteProduits: number|null }}
 *   `formule` est celle qui s'applique réellement (gratuite une fois la grâce passée).
 */
export function etatAbonnement(p, vendeur, maintenant = new Date()) {
  const moduleActif = !!p?.modules?.abonnementVendeur;
  const ab = vendeur?.abonnement ?? {};
  const code = ab.formule || FORMULE_GRATUITE;
  const souscrite = trouverFormule(p, code);
  const gratuite = formuleGratuite(p);

  let etat = 'gratuit';
  let formule = gratuite;
  let finGraceAt = null;
  const expireAt = ab.expireAt ? new Date(ab.expireAt) : null;

  if (code !== FORMULE_GRATUITE && souscrite && expireAt) {
    finGraceAt = new Date(expireAt.getTime() + delaiGrace(p) * JOUR_MS);
    if (maintenant < expireAt)        { etat = 'actif'; formule = souscrite; }
    else if (maintenant < finGraceAt) { etat = 'grace'; formule = souscrite; }
    else                              { etat = 'expire'; }
  }

  return {
    moduleActif,
    etat: moduleActif ? etat : 'inactif',
    formule,
    formuleSouscrite: code,
    expireAt: code === FORMULE_GRATUITE ? null : expireAt,
    finGraceAt,
    /* Module désactivé : aucune limite */
    limiteProduits: moduleActif ? (formule.limiteProduits ?? null) : null,
  };
}

/* ── Limite de produits ────────────────────────────────────────────────────── */

/** Produits qui occupent une place : tous ceux qui ne sont pas masqués */
export const compterProduitsEnLigne = (vendeurId) =>
  Produit.countDocuments({ vendeur: vendeurId, masque: { $ne: true } });

async function chargerVendeur(vendeurId) {
  const vendeur = await Vendeur.findById(vendeurId).select('utilisateur nomEntreprise abonnement').lean();
  if (!vendeur) throw new ErreurAbonnement('Boutique introuvable.', 404);
  return vendeur;
}

/**
 * Refuse la mise en ligne de `nombre` produit(s) supplémentaire(s) si la formule est pleine.
 * À appeler avant de créer un produit ou d'en réafficher un.
 */
export async function verifierPeutPublier(vendeurId, nombre = 1) {
  const p = await getParametres();
  if (!p.modules?.abonnementVendeur) return;
  const vendeur = await chargerVendeur(vendeurId);
  const { limiteProduits, formule } = etatAbonnement(p, vendeur);
  if (limiteProduits === null) return;

  const enLigne = await compterProduitsEnLigne(vendeurId);
  if (enLigne + nombre > limiteProduits) {
    throw new ErreurAbonnement(
      `Votre formule ${formule.nom} permet ${limiteProduits} produit(s) en ligne (vous en avez ${enLigne}). `
      + 'Passez à une formule supérieure ou mettez un produit hors ligne.',
      403,
      'LIMITE_PRODUITS',
    );
  }
}

/**
 * Masque les produits au-delà de la limite (les moins récemment modifiés d'abord).
 * @returns {Promise<number>} nombre de produits masqués
 */
export async function appliquerLimite(vendeurId, limite) {
  if (limite === null || limite === undefined) return 0;
  const visibles = await Produit.find({ vendeur: vendeurId, masque: { $ne: true } })
    .sort({ updatedAt: -1 }).select('_id').lean();
  const enTrop = visibles.slice(limite).map((x) => x._id);
  if (!enTrop.length) return 0;
  /* timestamps: false — masquer ne doit pas changer l'ordre « plus récemment modifiés » */
  await Produit.updateMany(
    { _id: { $in: enTrop } },
    { $set: { masque: true, masqueRaison: 'abonnement' } },
    { timestamps: false },
  );
  return enTrop.length;
}

/**
 * Réaffiche les produits masqués par l'abonnement, dans la limite des places libres
 * (les plus récemment modifiés d'abord). Les produits mis hors ligne par le vendeur restent masqués.
 * @returns {Promise<number>} nombre de produits réaffichés
 */
export async function reafficherProduits(vendeurId, limite) {
  let places = Infinity;
  if (limite !== null && limite !== undefined) {
    places = Math.max(0, limite - await compterProduitsEnLigne(vendeurId));
  }
  if (places === 0) return 0;
  const requete = Produit.find({ vendeur: vendeurId, masque: true, masqueRaison: 'abonnement' })
    .sort({ updatedAt: -1 }).select('_id').lean();
  const masques = await (Number.isFinite(places) ? requete.limit(places) : requete);
  if (!masques.length) return 0;
  await Produit.updateMany(
    { _id: { $in: masques.map((x) => x._id) } },
    { $set: { masque: false, masqueRaison: null } },
    { timestamps: false },
  );
  return masques.length;
}

/* ── Changement de formule ─────────────────────────────────────────────────── */

/** Prix mensuel réellement payé pour la formule en cours (dernier paiement validé), sinon le tarif actuel */
async function prixMensuelEnCours(p, vendeur) {
  const dernier = await PaiementAbonnement.findOne({
    vendeur: vendeur._id, traite: true, 'formule.code': vendeur.abonnement?.formule,
  }).sort({ approuveAt: -1 }).select('formule.prixMensuel').lean();
  return dernier?.formule?.prixMensuel ?? trouverFormule(p, vendeur.abonnement?.formule)?.prixMensuel ?? 0;
}

/**
 * Nouvelle période pour `mois` mois de la formule `formule` (instantané : code, prixMensuel).
 * Même formule encore en cours : prolongation depuis l'échéance.
 * Autre formule encore en cours : démarrage immédiat + temps restant converti au prorata des prix.
 */
async function calculerPeriode(p, vendeur, formule, mois, maintenant = new Date()) {
  const ab = vendeur.abonnement ?? {};
  const expireAt = ab.expireAt ? new Date(ab.expireAt) : null;
  const enCours = ab.formule && ab.formule !== FORMULE_GRATUITE && expireAt && expireAt > maintenant;

  if (enCours && ab.formule === formule.code) {
    return { debut: expireAt, fin: ajouterMois(expireAt, mois) };
  }
  let depart = maintenant;
  if (enCours && formule.prixMensuel > 0) {
    const restantMs = expireAt.getTime() - maintenant.getTime();
    const ancienPrix = await prixMensuelEnCours(p, vendeur);
    depart = new Date(maintenant.getTime() + Math.round((restantMs * ancienPrix) / formule.prixMensuel));
  }
  return { debut: maintenant, fin: ajouterMois(depart, mois) };
}

/**
 * Applique une nouvelle formule à une boutique (après paiement ou attribution admin),
 * puis ajuste la visibilité des produits. Mise à jour conditionnelle : deux validations
 * simultanées ne peuvent pas partir du même état.
 * @returns {Promise<{ periode: object, reaffiches: number, masques: number }>}
 */
async function appliquerFormule(vendeurId, formule, mois, { offertPar = null } = {}) {
  const p = await getParametres();
  for (let essai = 0; essai < 5; essai += 1) {
    const vendeur = await chargerVendeur(vendeurId);
    const ab = vendeur.abonnement ?? {};
    const periode = formule.code === FORMULE_GRATUITE
      ? { debut: new Date(), fin: null }
      : await calculerPeriode(p, vendeur, formule, mois);

    const maj = await Vendeur.updateOne(
      /* `?? null` correspond aussi aux boutiques créées avant le champ (abonnement absent) */
      { _id: vendeurId, 'abonnement.formule': ab.formule ?? null, 'abonnement.expireAt': ab.expireAt ?? null },
      { $set: {
        'abonnement.formule':  formule.code,
        'abonnement.expireAt': periode.fin,
        'abonnement.rappels':  { j7: null, j1: null, expire: null },
        'abonnement.offertPar': offertPar,
      } },
    );
    if (maj.matchedCount === 1) {
      const limite = p.modules?.abonnementVendeur ? (formule.limiteProduits ?? null) : null;
      const reaffiches = await reafficherProduits(vendeurId, limite);
      const masques = await appliquerLimite(vendeurId, limite);
      return { periode, reaffiches, masques };
    }
  }
  throw new ErreurAbonnement('Abonnement modifié en même temps ailleurs : réessayez.', 409);
}

/* ── Paiement FedaPay ──────────────────────────────────────────────────────── */

const urlRetour = () =>
  `${(env.server.clientUrl || 'http://localhost:5173').replace(/\/$/, '')}${LIEN_ABONNEMENT}/retour`;

/**
 * Crée la transaction FedaPay d'un abonnement et renvoie le lien de paiement.
 * Une transaction identique encore en attente (moins de 23 h) est réutilisée.
 */
export async function demarrerPaiementAbonnement({ vendeurId, utilisateurId, code, mois }) {
  const p = await getParametres();
  if (!p.modules?.abonnementVendeur) throw new ErreurAbonnement('Les abonnements ne sont pas encore ouverts.', 409);
  if (!fedapayConfigure()) throw new ErreurAbonnement('Le paiement en ligne est indisponible pour le moment.', 503);

  const formule = trouverFormule(p, String(code ?? '').toLowerCase());
  if (!formule || formule.code === FORMULE_GRATUITE) throw new ErreurAbonnement('Formule invalide.');
  if (!formule.actif) throw new ErreurAbonnement('Cette formule n\'est plus proposée.');
  if (!(formule.prixMensuel > 0)) throw new ErreurAbonnement('Cette formule n\'est pas payante.');
  const duree = Number(mois);
  if (!DUREES_ABONNEMENT.includes(duree)) throw new ErreurAbonnement(`Durée invalide (${DUREES_ABONNEMENT.join(', ')} mois).`);

  const montant = Math.round(formule.prixMensuel * duree);
  const vendeur = await chargerVendeur(vendeurId);

  /* Même demande déjà en attente : on relit son statut, puis on la réutilise si elle l'est toujours */
  const enAttente = await PaiementAbonnement.findOne({
    vendeur: vendeurId, passerelle: 'fedapay', statut: 'pending', traite: false,
    'formule.code': formule.code, mois: duree, montant,
    createdAt: { $gte: new Date(Date.now() - 23 * 3600 * 1000) },
  }).sort({ createdAt: -1 });
  if (enAttente) {
    try { await synchroniserPaiementAbonnement(enAttente.transactionId); } catch { /* best-effort */ }
    const relu = await PaiementAbonnement.findById(enAttente._id).lean();
    if (relu?.statut === 'pending' && relu.urlPaiement) return { urlPaiement: relu.urlPaiement };
  }

  const utilisateur = await User.findById(utilisateurId).select('email fullName').lean();
  const [prenom, ...reste] = String(utilisateur?.fullName ?? '').trim().split(/\s+/);
  const referenceMarchand = `abo-${vendeurId}-${Date.now()}`;

  const { transaction, urlPaiement } = await creerTransaction({
    montant,
    description: `ZANDOO — abonnement ${formule.nom} (${duree} mois) — ${vendeur.nomEntreprise}`,
    urlRetour:   urlRetour(),
    referenceMarchand,
    client:      { email: utilisateur?.email, prenom, nom: reste.join(' ') },
    metadonnees: { type: 'abonnement_vendeur', vendeurId: String(vendeurId) },
  });

  await PaiementAbonnement.create({
    vendeur: vendeurId,
    utilisateur: utilisateurId,
    formule: { code: formule.code, nom: formule.nom, prixMensuel: formule.prixMensuel, limiteProduits: formule.limiteProduits ?? null },
    mois: duree,
    montant,
    devise: 'XOF',
    passerelle: 'fedapay',
    transactionId: transaction.id,
    referenceMarchand,
    urlPaiement,
    statut: transaction.statut,
  });

  return { urlPaiement };
}

/**
 * Relit une transaction d'abonnement auprès de FedaPay (jamais le statut de l'URL ni du webhook)
 * et prolonge l'abonnement si elle est payée. Idempotent.
 * @param {string} transactionId
 * @param {object} [options] { vendeurId } — restreint la recherche à une boutique (appel par le vendeur)
 */
export async function synchroniserPaiementAbonnement(transactionId, { vendeurId } = {}) {
  const id = String(transactionId);
  const paiement = await PaiementAbonnement.findOne({ transactionId: id, ...(vendeurId ? { vendeur: vendeurId } : {}) });
  if (!paiement) throw new ErreurAbonnement('Paiement introuvable.', 404);

  if (!paiement.traite) {
    const transaction = await lireTransaction(id);
    if (paiement.statut !== transaction.statut) {
      paiement.statut = transaction.statut;
      await paiement.save();
    }
    if (STATUTS_PAYES.includes(transaction.statut)) {
      if (transaction.montant < paiement.montant) {
        console.error(`⚠️  Abonnement ${id} : montant ${transaction.montant} < attendu ${paiement.montant} (vendeur ${paiement.vendeur})`);
        return { statut: 'montant_incorrect', paye: false, paiement: paiement.toObject() };
      }
      await validerPaiementAbonnement(paiement, transaction);
    }
  }

  const relu = await PaiementAbonnement.findById(paiement._id).lean();
  return { statut: relu.statut, paye: relu.traite, paiement: relu };
}

/** Prolonge l'abonnement — une seule fois par paiement (drapeau `traite` posé de façon atomique) */
async function validerPaiementAbonnement(paiement, transaction) {
  const pris = await PaiementAbonnement.findOneAndUpdate(
    { _id: paiement._id, traite: false },
    { $set: { traite: true, statut: transaction.statut, approuveAt: transaction.approuveeAt ?? new Date() } },
    { returnDocument: 'after' },
  );
  if (!pris) return; // déjà traité (retour navigateur + webhook)

  try {
    const { periode, reaffiches } = await appliquerFormule(pris.vendeur, pris.formule, pris.mois);
    await PaiementAbonnement.updateOne({ _id: pris._id }, { $set: { periode } });

    const vendeur = await chargerVendeur(pris.vendeur);
    notifier({
      destinataire: vendeur.utilisateur,
      type: 'abonnement',
      titre: `Abonnement ${pris.formule.nom} confirmé`,
      contenu: `Paiement de ${formatMontant(pris.montant, pris.devise)} reçu. Votre formule est active jusqu'au ${dateFr(periode.fin)}.`
        + (reaffiches ? ` ${reaffiches} produit(s) sont de nouveau en ligne.` : ''),
      lien: LIEN_ABONNEMENT,
      email: true,
    });
  } catch (erreur) {
    /* Paiement encaissé mais abonnement non prolongé : on rend la main pour un nouvel essai */
    await PaiementAbonnement.updateOne({ _id: pris._id }, { $set: { traite: false } });
    throw erreur;
  }
}

/* ── Attribution par l'administration (paiement hors ligne, geste commercial) ── */

/**
 * @param {object} a
 * @param {string} a.vendeurId
 * @param {string} a.code      formule ('gratuit' = retour immédiat à la formule gratuite)
 * @param {number} [a.mois]
 * @param {number} [a.montant] montant encaissé hors ligne (0 = offert)
 * @param {string} a.adminId
 */
export async function attribuerAbonnement({ vendeurId, code, mois, montant = 0, adminId }) {
  const p = await getParametres();
  const formule = trouverFormule(p, String(code ?? '').toLowerCase());
  if (!formule) throw new ErreurAbonnement('Formule invalide.');

  const vendeur = await chargerVendeur(vendeurId);
  if (formule.code === FORMULE_GRATUITE) {
    const { masques } = await appliquerFormule(vendeurId, formule, 0, { offertPar: adminId });
    notifier({
      destinataire: vendeur.utilisateur, type: 'abonnement', titre: 'Votre boutique est passée à la formule gratuite',
      contenu: masques ? `${masques} produit(s) au-delà de la limite ont été mis hors ligne (non supprimés).` : '',
      lien: LIEN_ABONNEMENT, email: true,
    });
    return { formule: formule.code, expireAt: null, masques };
  }

  const duree = Number(mois);
  if (!Number.isInteger(duree) || duree < 1 || duree > 12) throw new ErreurAbonnement('Durée invalide (1 à 12 mois).');
  const encaisse = Number(montant) || 0;
  if (encaisse < 0 || encaisse > 1e8) throw new ErreurAbonnement('Montant invalide.');

  const { periode } = await appliquerFormule(vendeurId, formule, duree, { offertPar: adminId });
  await PaiementAbonnement.create({
    vendeur: vendeurId, utilisateur: adminId,
    formule: { code: formule.code, nom: formule.nom, prixMensuel: formule.prixMensuel, limiteProduits: formule.limiteProduits ?? null },
    mois: duree, montant: Math.round(encaisse), devise: 'XOF',
    passerelle: 'admin', statut: 'approved', traite: true, approuveAt: new Date(), periode,
  });

  notifier({
    destinataire: vendeur.utilisateur, type: 'abonnement',
    titre: `Formule ${formule.nom} activée`,
    contenu: `L'équipe ZANDOO a activé votre formule jusqu'au ${dateFr(periode.fin)}.`,
    lien: LIEN_ABONNEMENT, email: true,
  });
  return { formule: formule.code, expireAt: periode.fin };
}

/* ── Échéances (tâche périodique) ──────────────────────────────────────────── */

const dateFr = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const TAILLE_LOT = 200;

/** Pose un rappel de façon atomique : renvoie true si c'est cet appel qui l'a posé */
async function poserRappel(vendeur, rappel) {
  const r = await Vendeur.updateOne(
    { _id: vendeur._id, 'abonnement.expireAt': vendeur.abonnement.expireAt, [`abonnement.rappels.${rappel}`]: null },
    { $set: { [`abonnement.rappels.${rappel}`]: new Date() } },
  );
  return r.modifiedCount === 1;
}

/**
 * Rappels J-7 / J-1, avis d'échéance, puis retour à la formule gratuite après la grâce.
 * Idempotent (rappels posés de façon atomique) : peut tourner sur plusieurs instances.
 */
export async function traiterEcheances(maintenant = new Date()) {
  const p = await getParametres();
  const grace = delaiGrace(p);
  const payants = { 'abonnement.formule': { $ne: FORMULE_GRATUITE }, 'abonnement.expireAt': { $ne: null } };
  const champs = 'utilisateur nomEntreprise abonnement';
  const bilan = { rappels: 0, retoursGratuit: 0 };

  /* 1. Rappels avant l'échéance (J-7 seulement s'il reste plus d'un jour) */
  const etapes = [
    { rappel: 'j7', filtre: { $gt: new Date(maintenant.getTime() + JOUR_MS), $lte: new Date(maintenant.getTime() + 7 * JOUR_MS) } },
    { rappel: 'j1', filtre: { $gt: maintenant, $lte: new Date(maintenant.getTime() + JOUR_MS) } },
  ];
  for (const { rappel, filtre } of etapes) {
    const vendeurs = await Vendeur.find({ ...payants, 'abonnement.expireAt': filtre, [`abonnement.rappels.${rappel}`]: null })
      .select(champs).limit(TAILLE_LOT).lean();
    for (const v of vendeurs) {
      if (!await poserRappel(v, rappel)) continue;
      const formule = trouverFormule(p, v.abonnement.formule);
      notifier({
        destinataire: v.utilisateur, type: 'abonnement',
        titre: `Votre formule ${formule?.nom ?? ''} se termine ${rappel === 'j1' ? 'demain' : 'dans 7 jours'}`,
        contenu: `Échéance le ${dateFr(v.abonnement.expireAt)}. Renouvelez pour garder tous vos produits en ligne.`,
        lien: LIEN_ABONNEMENT, email: true,
      });
      bilan.rappels += 1;
    }
  }

  /* 2. Échéance atteinte : début du délai de grâce */
  const echus = await Vendeur.find({ ...payants, 'abonnement.expireAt': { $lte: maintenant }, 'abonnement.rappels.expire': null })
    .select(champs).limit(TAILLE_LOT).lean();
  for (const v of echus) {
    if (!await poserRappel(v, 'expire')) continue;
    const finGrace = new Date(new Date(v.abonnement.expireAt).getTime() + grace * JOUR_MS);
    if (finGrace <= maintenant) continue; // grâce déjà écoulée : l'étape 3 s'en charge
    notifier({
      destinataire: v.utilisateur, type: 'abonnement',
      titre: 'Votre abonnement est arrivé à échéance',
      contenu: `Vos avantages sont maintenus jusqu'au ${dateFr(finGrace)}. Ensuite, votre boutique repassera à la formule gratuite.`,
      lien: LIEN_ABONNEMENT, email: true,
    });
    bilan.rappels += 1;
  }

  /* 3. Fin de la grâce : retour à la formule gratuite, produits en trop masqués */
  const gratuite = formuleGratuite(p);
  const limite = p.modules?.abonnementVendeur ? (gratuite.limiteProduits ?? null) : null;
  const finis = await Vendeur.find({ ...payants, 'abonnement.expireAt': { $lte: new Date(maintenant.getTime() - grace * JOUR_MS) } })
    .select(champs).limit(TAILLE_LOT).lean();
  for (const v of finis) {
    const r = await Vendeur.updateOne(
      { _id: v._id, 'abonnement.formule': v.abonnement.formule, 'abonnement.expireAt': v.abonnement.expireAt },
      { $set: { 'abonnement.formule': FORMULE_GRATUITE, 'abonnement.expireAt': null, 'abonnement.rappels': { j7: null, j1: null, expire: null } } },
    );
    if (r.modifiedCount !== 1) continue; // renouvelé entre-temps
    const masques = await appliquerLimite(v._id, limite);
    notifier({
      destinataire: v.utilisateur, type: 'abonnement',
      titre: 'Votre boutique est repassée à la formule gratuite',
      contenu: masques
        ? `${masques} produit(s) au-delà de la limite (${limite}) ont été mis hors ligne, sans être supprimés. Ils reviendront en ligne dès votre renouvellement.`
        : 'Vos produits restent en ligne. Renouvelez à tout moment pour retrouver votre formule.',
      lien: LIEN_ABONNEMENT, email: true,
    });
    bilan.retoursGratuit += 1;
  }

  return bilan;
}

let minuterie = null;
let enCours = false;

/** Lance le traitement des échéances au démarrage (après 1 min) puis toutes les heures */
export function demarrerTacheAbonnements({ intervalleMs = 3600 * 1000 } = {}) {
  if (minuterie) return;
  const executer = async () => {
    if (enCours) return;
    enCours = true;
    try {
      const { rappels, retoursGratuit } = await traiterEcheances();
      if (rappels || retoursGratuit) console.log(`🔔 Abonnements : ${rappels} rappel(s), ${retoursGratuit} retour(s) à la formule gratuite`);
    } catch (erreur) {
      console.error('Tâche abonnements :', erreur.message);
    } finally {
      enCours = false;
    }
  };
  setTimeout(executer, 60 * 1000).unref();
  minuterie = setInterval(executer, intervalleMs);
  minuterie.unref();
}
