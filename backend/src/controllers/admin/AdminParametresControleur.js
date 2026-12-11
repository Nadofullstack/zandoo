import mongoose from 'mongoose';
import Vendeur from '../../models/Vendeur.js';
import Commande from '../../models/Commande.js';
import { DEVISES, PAYS, TAUX_COMMISSION_MAX } from '../../config/referentiel.js';
import env from '../../config/env.js';
import { fedapayConfigure } from '../../services/fedapayService.js';
import PaiementAbonnement from '../../models/PaiementAbonnement.js';
import { DUREES_ABONNEMENT, FORMULES_DEFAUT, QUOTA_HORS_LIGNE_DEFAUT, QUOTA_HORS_LIGNE_MAX } from '../../models/ParametresPlateforme.js';
import { attribuerAbonnement, estErreurAbonnement } from '../../services/abonnementVendeurService.js';
import {
  ErreurParametres,
  getConfigHorsLigne,
  getParametres,
  getParametresPublics,
  modifierParametres,
} from '../../services/parametresService.js';

/**
 * Paramètres de la plateforme (préparation V2 : pays, devises, commission).
 *   GET   /api/admin/parametres               — paramètres + référentiel + statistiques
 *   PUT   /api/admin/parametres               — modification partielle
 *   PATCH /api/admin/vendeurs/:id/commission  — taux propre à une boutique (null = défaut)
 *   PUT   /api/admin/vendeurs/:id/abonnement  — attribuer une formule d'abonnement
 *   GET   /api/parametres                     — vue publique (devise, pays actifs)
 *   GET   /api/parametres/hors-ligne          — quota hors ligne + date du jour serveur (PWA)
 */

const erreurServeur = (res, contexte, erreur) => {
  console.error(`Erreur ${contexte}:`, erreur);
  return res.status(500).json({ success: false, message: 'Erreur serveur.' });
};

/** Vue admin : sans l'identifiant interne, historique avec le nom de l'auteur */
const versVueAdmin = async (p) => {
  const historique = await mongoose.model('User')
    .find({ _id: { $in: (p.historique ?? []).map((h) => h.modifiePar).filter(Boolean) } })
    .select('fullName')
    .lean();
  const noms = new Map(historique.map((u) => [String(u._id), u.fullName]));
  return {
    devisePrincipale: p.devisePrincipale,
    paysActifs:       p.paysActifs,
    modules:          p.modules,
    commission:       p.commission,
    abonnement: {
      formules:        p.abonnement?.formules?.length ? p.abonnement.formules : FORMULES_DEFAUT,
      delaiGraceJours: p.abonnement?.delaiGraceJours ?? 3,
    },
    horsLigne: {
      quotaMinutesParJour: p.horsLigne?.quotaMinutesParJour ?? QUOTA_HORS_LIGNE_DEFAUT,
      quotaMax:            QUOTA_HORS_LIGNE_MAX,
    },
    historique:       [...(p.historique ?? [])].reverse().slice(0, 15).map((h) => ({
      resume: h.resume, modifieAt: h.modifieAt, auteur: noms.get(String(h.modifiePar)) ?? 'Administrateur',
    })),
    updatedAt:        p.updatedAt,
  };
};

export const getParametresAdmin = async (_req, res) => {
  try {
    const p = await getParametres();
    const maintenant = new Date();
    const [boutiquesParPays, [commissions], abonnesParFormule, [revenusAbonnements]] = await Promise.all([
      Vendeur.aggregate([
        { $match: { statut: 'approuve' } },
        { $group: { _id: { $ifNull: ['$adresse.codePays', 'BJ'] }, nombre: { $sum: 1 } } },
      ]),
      /* Commissions enregistrées (hors annulations) : 0 tant que le module est désactivé */
      Commande.aggregate([
        { $match: { 'commission.active': true, statut: { $nin: ['annulee', 'remboursee'] } } },
        { $group: { _id: null, total: { $sum: '$commission.montant' }, commandes: { $sum: 1 } } },
      ]),
      /* Boutiques approuvées par formule en cours (échéance non dépassée) */
      Vendeur.aggregate([
        { $match: { statut: 'approuve', 'abonnement.formule': { $nin: [null, 'gratuit'] }, 'abonnement.expireAt': { $gt: maintenant } } },
        { $group: { _id: '$abonnement.formule', nombre: { $sum: 1 } } },
      ]),
      PaiementAbonnement.aggregate([
        { $match: { traite: true } },
        { $group: { _id: null, total: { $sum: '$montant' }, paiements: { $sum: 1 } } },
      ]),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        parametres: await versVueAdmin(p),
        referentiel: {
          devises: Object.values(DEVISES),
          pays: Object.values(PAYS),
          tauxCommissionMax: TAUX_COMMISSION_MAX,
          dureesAbonnement: DUREES_ABONNEMENT,
        },
        /* État de la passerelle (jamais la clé elle-même) */
        passerelles: {
          fedapay: { configuree: fedapayConfigure(), environnement: env.fedapay.environnement },
        },
        statistiques: {
          boutiquesParPays: Object.fromEntries(boutiquesParPays.map((b) => [b._id, b.nombre])),
          commissions: { total: commissions?.total ?? 0, commandes: commissions?.commandes ?? 0 },
          abonnements: {
            parFormule: Object.fromEntries(abonnesParFormule.map((a) => [a._id, a.nombre])),
            revenus: revenusAbonnements?.total ?? 0,
            paiements: revenusAbonnements?.paiements ?? 0,
          },
        },
      },
    });
  } catch (erreur) {
    return erreurServeur(res, 'getParametresAdmin', erreur);
  }
};

export const modifierParametresAdmin = async (req, res) => {
  try {
    const { paysActifs, devisePrincipale, modules, commission, abonnement } = req.body ?? {};
    const p = await modifierParametres({ paysActifs, devisePrincipale, modules, commission, abonnement }, req.user._id);
    return res.status(200).json({ success: true, message: 'Paramètres enregistrés.', data: { parametres: await versVueAdmin(p) } });
  } catch (erreur) {
    if (erreur instanceof ErreurParametres) return res.status(422).json({ success: false, message: erreur.message });
    if (erreur instanceof mongoose.Error.ValidationError) {
      return res.status(422).json({ success: false, message: Object.values(erreur.errors)[0]?.message ?? 'Données invalides.' });
    }
    return erreurServeur(res, 'modifierParametresAdmin', erreur);
  }
};

export const modifierCommissionVendeur = async (req, res) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Vendeur introuvable.' });
    }
    const brut = req.body?.taux;
    let taux = null;
    if (brut !== null && brut !== undefined && brut !== '') {
      taux = Number(brut);
      if (!Number.isFinite(taux) || taux < 0 || taux > TAUX_COMMISSION_MAX) {
        return res.status(422).json({ success: false, message: `Taux invalide (0 à ${TAUX_COMMISSION_MAX} %, vide = taux par défaut).` });
      }
      taux = Math.round(taux * 100) / 100;
    }

    const vendeur = await Vendeur.findByIdAndUpdate(
      req.params.id,
      { $set: { 'commission.taux': taux } },
      { returnDocument: 'after', runValidators: true },
    ).select('nomEntreprise commission').lean();
    if (!vendeur) return res.status(404).json({ success: false, message: 'Vendeur introuvable.' });

    return res.status(200).json({
      success: true,
      message: taux === null ? 'Taux par défaut appliqué.' : `Taux de ${taux} % appliqué à cette boutique.`,
      data: { commission: vendeur.commission },
    });
  } catch (erreur) {
    return erreurServeur(res, 'modifierCommissionVendeur', erreur);
  }
};

export const attribuerAbonnementVendeur = async (req, res) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Vendeur introuvable.' });
    }
    const { formule, mois, montant } = req.body ?? {};
    const resultat = await attribuerAbonnement({
      vendeurId: req.params.id, code: formule, mois, montant, adminId: req.user._id,
    });
    return res.status(200).json({
      success: true,
      message: resultat.expireAt ? 'Formule attribuée.' : 'Boutique repassée à la formule gratuite.',
      data: { abonnement: resultat },
    });
  } catch (erreur) {
    if (estErreurAbonnement(erreur)) return res.status(erreur.statusCode ?? 422).json({ success: false, message: erreur.message });
    return erreurServeur(res, 'attribuerAbonnementVendeur', erreur);
  }
};

/** Jamais mis en cache : la date renvoyée sert à recharger le quota quotidien */
export const getConfigHorsLigneControleur = async (_req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    return res.status(200).json({ success: true, data: await getConfigHorsLigne() });
  } catch (erreur) {
    return erreurServeur(res, 'getConfigHorsLigne', erreur);
  }
};

export const getParametresPublicsControleur = async (_req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=60');
    return res.status(200).json({ success: true, data: await getParametresPublics() });
  } catch (erreur) {
    return erreurServeur(res, 'getParametresPublics', erreur);
  }
};
