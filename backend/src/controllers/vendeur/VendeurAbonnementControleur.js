import mongoose from 'mongoose';
import Vendeur from '../../models/Vendeur.js';
import Produit from '../../models/Produit.js';
import PaiementAbonnement from '../../models/PaiementAbonnement.js';
import { DUREES_ABONNEMENT, FORMULE_GRATUITE } from '../../models/ParametresPlateforme.js';
import { getParametres } from '../../services/parametresService.js';
import { fedapayConfigure } from '../../services/fedapayService.js';
import {
  compterProduitsEnLigne,
  demarrerPaiementAbonnement,
  estErreurAbonnement,
  etatAbonnement,
  formulesDe,
  synchroniserPaiementAbonnement,
  verifierPeutPublier,
} from '../../services/abonnementVendeurService.js';

/**
 * Abonnement de la boutique connectée.
 *   GET   /api/vendeur/abonnement                                  — formule, échéance, quota, formules proposées
 *   POST  /api/vendeur/abonnement/paiement                         — { formule, mois } → lien de paiement FedaPay
 *   POST  /api/vendeur/abonnement/paiement/:transactionId/verifier — retour de FedaPay : relit le statut
 *   PATCH /api/vendeur/produits/:id/visibilite                     — { visible } : mettre en ligne / hors ligne
 */

const erreurServeur = (res, contexte, erreur) => {
  console.error(`Erreur ${contexte}:`, erreur);
  return res.status(500).json({ success: false, message: 'Erreur serveur.' });
};

const repondreErreur = (res, contexte, erreur) => {
  if (estErreurAbonnement(erreur)) {
    return res.status(erreur.statusCode ?? 422).json({ success: false, message: erreur.message, ...(erreur.code ? { code: erreur.code } : {}) });
  }
  return erreurServeur(res, contexte, erreur);
};

/** Boutique approuvée du compte connecté, ou réponse d'erreur déjà envoyée */
async function boutiqueConnectee(req, res) {
  const vendeur = await Vendeur.findOne({ utilisateur: req.user._id }).select('_id statut abonnement').lean();
  if (!vendeur) { res.status(403).json({ success: false, message: 'Aucune boutique trouvée pour ce compte.' }); return null; }
  if (vendeur.statut !== 'approuve') { res.status(403).json({ success: false, message: `Boutique non approuvée (statut : ${vendeur.statut}).` }); return null; }
  return vendeur;
}

const versPaiementPublic = (pa) => ({
  _id: pa._id,
  formule: { code: pa.formule.code, nom: pa.formule.nom },
  mois: pa.mois,
  montant: pa.montant,
  devise: pa.devise,
  passerelle: pa.passerelle,
  statut: pa.statut,
  paye: pa.traite,
  periode: pa.periode,
  transactionId: pa.transactionId ?? null,
  createdAt: pa.createdAt,
});

export const getMonAbonnement = async (req, res) => {
  try {
    const vendeur = await boutiqueConnectee(req, res);
    if (!vendeur) return;

    const p = await getParametres();
    const etat = etatAbonnement(p, vendeur);
    const [enLigne, masques, paiements] = await Promise.all([
      compterProduitsEnLigne(vendeur._id),
      Produit.aggregate([
        { $match: { vendeur: vendeur._id, masque: true } },
        { $group: { _id: '$masqueRaison', nombre: { $sum: 1 } } },
      ]),
      PaiementAbonnement.find({ vendeur: vendeur._id }).sort({ createdAt: -1 }).limit(10).lean(),
    ]);
    const nbMasques = Object.fromEntries(masques.map((m) => [m._id ?? 'vendeur', m.nombre]));

    /* Formules proposées : les actives, plus celle en cours même si elle n'est plus vendue */
    const formules = formulesDe(p)
      .filter((f) => f.actif !== false || f.code === etat.formuleSouscrite)
      .map((f) => ({
        code: f.code, nom: f.nom, description: f.description ?? '',
        prixMensuel: f.prixMensuel, limiteProduits: f.limiteProduits ?? null,
        enVente: f.actif !== false && (f.code === FORMULE_GRATUITE || f.prixMensuel > 0),
      }));

    return res.status(200).json({
      success: true,
      data: {
        moduleActif: etat.moduleActif,
        paiementDisponible: fedapayConfigure(),
        etat: etat.etat,
        formuleCourante: { code: etat.formule.code, nom: etat.formule.nom, limiteProduits: etat.formule.limiteProduits ?? null },
        formuleSouscrite: etat.formuleSouscrite,
        expireAt: etat.expireAt,
        finGraceAt: etat.finGraceAt,
        delaiGraceJours: p.abonnement?.delaiGraceJours ?? 3,
        devise: p.devisePrincipale,
        produits: {
          enLigne,
          limite: etat.limiteProduits,
          masquesAbonnement: nbMasques.abonnement ?? 0,
          masquesVendeur: nbMasques.vendeur ?? 0,
        },
        formules,
        durees: DUREES_ABONNEMENT,
        paiements: paiements.map(versPaiementPublic),
      },
    });
  } catch (erreur) {
    return repondreErreur(res, 'getMonAbonnement', erreur);
  }
};

export const demarrerPaiement = async (req, res) => {
  try {
    const vendeur = await boutiqueConnectee(req, res);
    if (!vendeur) return;
    const { formule, mois } = req.body ?? {};
    const { urlPaiement } = await demarrerPaiementAbonnement({
      vendeurId: vendeur._id, utilisateurId: req.user._id, code: formule, mois,
    });
    return res.status(200).json({ success: true, data: { urlPaiement } });
  } catch (erreur) {
    return repondreErreur(res, 'demarrerPaiementAbonnement', erreur);
  }
};

export const verifierPaiement = async (req, res) => {
  try {
    const vendeur = await boutiqueConnectee(req, res);
    if (!vendeur) return;
    const { statut, paye, paiement } = await synchroniserPaiementAbonnement(req.params.transactionId, { vendeurId: vendeur._id });
    return res.status(200).json({ success: true, data: { statut, paye, paiement: versPaiementPublic(paiement) } });
  } catch (erreur) {
    return repondreErreur(res, 'verifierPaiementAbonnement', erreur);
  }
};

export const modifierVisibiliteProduit = async (req, res) => {
  try {
    const vendeur = await boutiqueConnectee(req, res);
    if (!vendeur) return;
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Produit introuvable.' });
    }
    const { visible } = req.body ?? {};
    if (typeof visible !== 'boolean') return res.status(422).json({ success: false, message: 'Valeur « visible » attendue (true ou false).' });

    const filtre = { _id: req.params.id, vendeur: vendeur._id };
    const produit = await Produit.findOne(filtre).select('masque').lean();
    if (!produit) return res.status(404).json({ success: false, message: 'Produit introuvable.' });
    if (visible === !produit.masque) {
      return res.status(200).json({ success: true, message: visible ? 'Produit déjà en ligne.' : 'Produit déjà hors ligne.', data: { masque: !visible } });
    }

    if (visible) await verifierPeutPublier(vendeur._id);
    await Produit.updateOne(filtre, { $set: visible
      ? { masque: false, masqueRaison: null }
      : { masque: true, masqueRaison: 'vendeur' } });

    return res.status(200).json({
      success: true,
      message: visible ? 'Produit remis en ligne.' : 'Produit mis hors ligne : il n\'est plus visible sur le site.',
      data: { masque: !visible, masqueRaison: visible ? null : 'vendeur' },
    });
  } catch (erreur) {
    return repondreErreur(res, 'modifierVisibiliteProduit', erreur);
  }
};
