import mongoose from 'mongoose';
import Vendeur from '../../models/Vendeur.js';
import Commande from '../../models/Commande.js';
import { DEVISES, PAYS, TAUX_COMMISSION_MAX } from '../../config/referentiel.js';
import env from '../../config/env.js';
import { fedapayConfigure } from '../../services/fedapayService.js';
import {
  ErreurParametres,
  getParametres,
  getParametresPublics,
  modifierParametres,
} from '../../services/parametresService.js';

/**
 * Paramètres de la plateforme (préparation V2 : pays, devises, commission).
 *   GET   /api/admin/parametres               — paramètres + référentiel + statistiques
 *   PUT   /api/admin/parametres               — modification partielle
 *   PATCH /api/admin/vendeurs/:id/commission  — taux propre à une boutique (null = défaut)
 *   GET   /api/parametres                     — vue publique (devise, pays actifs)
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
    historique:       [...(p.historique ?? [])].reverse().slice(0, 15).map((h) => ({
      resume: h.resume, modifieAt: h.modifieAt, auteur: noms.get(String(h.modifiePar)) ?? 'Administrateur',
    })),
    updatedAt:        p.updatedAt,
  };
};

export const getParametresAdmin = async (_req, res) => {
  try {
    const p = await getParametres();
    const [boutiquesParPays, [commissions]] = await Promise.all([
      Vendeur.aggregate([
        { $match: { statut: 'approuve' } },
        { $group: { _id: { $ifNull: ['$adresse.codePays', 'BJ'] }, nombre: { $sum: 1 } } },
      ]),
      /* Commissions enregistrées (hors annulations) : 0 tant que le module est désactivé */
      Commande.aggregate([
        { $match: { 'commission.active': true, statut: { $nin: ['annulee', 'remboursee'] } } },
        { $group: { _id: null, total: { $sum: '$commission.montant' }, commandes: { $sum: 1 } } },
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
        },
        /* État de la passerelle (jamais la clé elle-même) */
        passerelles: {
          fedapay: { configuree: fedapayConfigure(), environnement: env.fedapay.environnement },
        },
        statistiques: {
          boutiquesParPays: Object.fromEntries(boutiquesParPays.map((b) => [b._id, b.nombre])),
          commissions: { total: commissions?.total ?? 0, commandes: commissions?.commandes ?? 0 },
        },
      },
    });
  } catch (erreur) {
    return erreurServeur(res, 'getParametresAdmin', erreur);
  }
};

export const modifierParametresAdmin = async (req, res) => {
  try {
    const { paysActifs, devisePrincipale, modules, commission } = req.body ?? {};
    const p = await modifierParametres({ paysActifs, devisePrincipale, modules, commission }, req.user._id);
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

export const getParametresPublicsControleur = async (_req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=60');
    return res.status(200).json({ success: true, data: await getParametresPublics() });
  } catch (erreur) {
    return erreurServeur(res, 'getParametresPublics', erreur);
  }
};
