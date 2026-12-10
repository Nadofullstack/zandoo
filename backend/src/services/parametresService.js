import ParametresPlateforme from '../models/ParametresPlateforme.js';
import Vendeur from '../models/Vendeur.js';
import {
  DEVISES, PAYS, TAUX_COMMISSION_MAX, arrondirMontant,
} from '../config/referentiel.js';
import { fedapayConfigure } from './fedapayService.js';

/**
 * Accès aux paramètres de la plateforme (devise, pays, modules financiers).
 * Cache mémoire de 30 s, invalidé à chaque modification par l'administration.
 */

const DUREE_CACHE_MS = 30 * 1000;
let cache = { expire: 0, valeur: null };

/** Paramètres courants (créés avec les valeurs V1 au premier appel) */
/** Document unique, créé au besoin (deux créations simultanées : la 2e relit la 1re) */
async function documentGlobal({ lean = false } = {}) {
  const requete = () => {
    const q = ParametresPlateforme.findOneAndUpdate(
      { cle: 'global' },
      { $setOnInsert: { cle: 'global' } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    );
    return lean ? q.lean() : q;
  };
  try {
    return await requete();
  } catch (erreur) {
    if (erreur?.code === 11000) return requete();
    throw erreur;
  }
}

export async function getParametres() {
  if (cache.valeur && Date.now() < cache.expire) return cache.valeur;
  const doc = await documentGlobal({ lean: true });
  cache = { valeur: doc, expire: Date.now() + DUREE_CACHE_MS };
  return doc;
}

export const invaliderCacheParametres = () => { cache = { expire: 0, valeur: null }; };

/** Vue publique : ce dont le site a besoin pour afficher prix et formulaires */
export async function getParametresPublics() {
  const p = await getParametres();
  return {
    devise: DEVISES[p.devisePrincipale],
    pays: p.paysActifs.map((code) => PAYS[code]).filter(Boolean),
    paiementEnLigne: !!p.modules?.paiementEnLigne && fedapayConfigure(),
  };
}

export class ErreurParametres extends Error {}

/**
 * Applique une modification partielle validée par liste blanche.
 * @returns {Promise<object>} paramètres à jour
 */
export async function modifierParametres(saisie, auteurId) {
  const doc = await documentGlobal();
  const resume = [];

  if (saisie.paysActifs !== undefined) {
    if (!Array.isArray(saisie.paysActifs) || !saisie.paysActifs.length) throw new ErreurParametres('Au moins un pays doit rester actif.');
    const codes = [...new Set(saisie.paysActifs.map((c) => String(c).toUpperCase()))];
    const inconnu = codes.find((c) => !PAYS[c]);
    if (inconnu) throw new ErreurParametres(`Pays non pris en charge : ${inconnu}.`);
    /* Un pays dans une autre devise exige le multi-devises (conversion des prix) : V2 */
    const autreDevise = codes.find((c) => PAYS[c].devise !== doc.devisePrincipale && !doc.paysActifs.includes(c));
    if (autreDevise) {
      throw new ErreurParametres(`${PAYS[autreDevise].nom} utilise une autre devise (${PAYS[autreDevise].devise}) : ouverture possible avec le multi-devises (V2).`);
    }
    /* Désactiver un pays ne doit pas laisser des boutiques approuvées « hors zone » */
    const retires = doc.paysActifs.filter((c) => !codes.includes(c));
    if (retires.length) {
      const nb = await Vendeur.countDocuments({ statut: 'approuve', 'adresse.codePays': { $in: retires } });
      if (nb > 0) throw new ErreurParametres(`${nb} boutique(s) approuvée(s) sont situées dans ce pays : suspendez-les ou déplacez-les d'abord.`);
    }
    doc.paysActifs = codes;
    resume.push(`pays : ${codes.join(', ')}`);
  }

  if (saisie.devisePrincipale !== undefined) {
    const code = String(saisie.devisePrincipale).toUpperCase();
    if (!DEVISES[code]) throw new ErreurParametres('Devise non prise en charge.');
    if (code !== doc.devisePrincipale) {
      /* Changer de devise n'est pas une simple étiquette : tous les prix devraient
         être convertis. Bloqué tant que des produits existent (chantier V2). */
      throw new ErreurParametres("Le changement de devise principale nécessite la conversion des prix (prévu en V2).");
    }
  }

  if (saisie.modules !== undefined) {
    if (typeof saisie.modules !== 'object' || saisie.modules === null) throw new ErreurParametres('Modules invalides.');
    for (const module of ['commission', 'paiementEnLigne', 'abonnementVendeur']) {
      const v = saisie.modules[module];
      if (v === undefined) continue;
      if (typeof v !== 'boolean') throw new ErreurParametres(`Valeur invalide pour le module ${module}.`);
      if (v && module === 'paiementEnLigne' && !fedapayConfigure()) {
        throw new ErreurParametres('Paiement en ligne : renseignez d\'abord FEDAPAY_SECRET_KEY dans la configuration du serveur.');
      }
      if (v && module === 'abonnementVendeur') {
        throw new ErreurParametres('L\'abonnement vendeur n\'est pas encore disponible dans cette version.');
      }
      if (doc.modules[module] !== v) resume.push(`${module} ${v ? 'activé' : 'désactivé'}`);
      doc.modules[module] = v;
    }
  }

  if (saisie.commission !== undefined) {
    const { tauxDefaut, minimum } = saisie.commission ?? {};
    if (tauxDefaut !== undefined) {
      const t = Number(tauxDefaut);
      if (!Number.isFinite(t) || t < 0 || t > TAUX_COMMISSION_MAX) throw new ErreurParametres(`Taux invalide (0 à ${TAUX_COMMISSION_MAX} %).`);
      doc.commission.tauxDefaut = Math.round(t * 100) / 100;
      resume.push(`taux ${doc.commission.tauxDefaut} %`);
    }
    if (minimum !== undefined) {
      const m = Number(minimum);
      if (!Number.isFinite(m) || m < 0 || m > 1e7) throw new ErreurParametres('Minimum invalide.');
      doc.commission.minimum = arrondirMontant(m, doc.devisePrincipale);
      resume.push(`minimum ${doc.commission.minimum}`);
    }
  }

  if (!resume.length) throw new ErreurParametres('Aucune modification.');
  doc.historique.push({ modifiePar: auteurId, resume: resume.join(' · ').slice(0, 300), modifieAt: new Date() });
  await doc.save();
  invaliderCacheParametres();
  return doc.toObject();
}

/**
 * Commission d'une commande (instantané figé au checkout).
 * Module désactivé → tout à 0, mais l'information « active: false » est conservée.
 *
 * @param {object} p           paramètres (getParametres)
 * @param {object} vendeur     { commission: { taux } } — taux propre éventuel (null = défaut)
 * @param {number} sousTotal   sous-total produits, hors livraison
 * @param {string} [devise]    devise de la commande (= pays de la boutique) ; défaut : devise principale.
 *        Le minimum de commission est exprimé dans la devise principale : il ne s'applique
 *        qu'aux commandes dans cette devise (pas de conversion, option A).
 */
export function calculerCommission(p, vendeur, sousTotal, devise = p.devisePrincipale) {
  if (!p.modules?.commission) {
    return { active: false, taux: 0, montant: 0, montantNetVendeur: arrondirMontant(sousTotal, devise) };
  }
  const tauxPropre = vendeur?.commission?.taux;
  const taux = typeof tauxPropre === 'number' ? tauxPropre : (p.commission?.tauxDefaut ?? 0);
  let montant = arrondirMontant((sousTotal * taux) / 100, devise);
  if (taux > 0 && devise === p.devisePrincipale) montant = Math.max(montant, p.commission?.minimum ?? 0);
  montant = Math.min(montant, sousTotal); // jamais plus que la vente
  return { active: true, taux, montant, montantNetVendeur: arrondirMontant(sousTotal - montant, devise) };
}
