import ParametresPlateforme, {
  FORMULE_GRATUITE, QUOTA_HORS_LIGNE_DEFAUT, QUOTA_HORS_LIGNE_MAX,
} from '../models/ParametresPlateforme.js';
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

/** Fuseau de référence pour « aujourd'hui » (Bénin, UTC+1) */
const FUSEAU_PLATEFORME = 'Africa/Porto-Novo';

/** Date du jour côté serveur, AAAA-MM-JJ dans le fuseau de la plateforme */
export function jourPlateforme(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSEAU_PLATEFORME, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/**
 * Configuration du mode hors ligne de l'application installée.
 * `jour` vient du serveur : c'est lui qui déclenche la recharge quotidienne du quota
 * (l'horloge du téléphone, modifiable, n'est jamais prise comme référence).
 */
export async function getConfigHorsLigne() {
  const p = await getParametres();
  return {
    quotaMinutes: p.horsLigne?.quotaMinutesParJour ?? QUOTA_HORS_LIGNE_DEFAUT,
    jour: jourPlateforme(),
  };
}

export class ErreurParametres extends Error {}

/**
 * Valide la liste complète des formules d'abonnement envoyée par l'administration.
 * La formule gratuite est obligatoire ; une formule ayant des abonnés en cours ne peut pas
 * être supprimée (seulement retirée de la vente avec `actif: false`).
 */
async function validerFormules(brut, anciennes) {
  if (!Array.isArray(brut) || !brut.length || brut.length > 10) throw new ErreurParametres('Entre 1 et 10 formules.');
  const codes = new Set();
  const formules = brut.map((f, i) => {
    const code = String(f?.code ?? '').trim().toLowerCase();
    if (!/^[a-z0-9-]{2,30}$/.test(code)) throw new ErreurParametres(`Formule n°${i + 1} : code invalide (lettres minuscules, chiffres, tirets).`);
    if (codes.has(code)) throw new ErreurParametres(`Code de formule en double : ${code}.`);
    codes.add(code);

    const nom = String(f?.nom ?? '').trim();
    if (!nom || nom.length > 40) throw new ErreurParametres(`Formule « ${code} » : nom requis (40 caractères maximum).`);
    const prix = Number(f?.prixMensuel);
    if (!Number.isInteger(prix) || prix < 0 || prix > 10_000_000) throw new ErreurParametres(`Formule « ${nom} » : prix mensuel invalide (nombre entier).`);
    let limite = null;
    if (f?.limiteProduits !== null && f?.limiteProduits !== undefined && f?.limiteProduits !== '') {
      limite = Number(f.limiteProduits);
      if (!Number.isInteger(limite) || limite < 1 || limite > 100_000) throw new ErreurParametres(`Formule « ${nom} » : limite de produits invalide (vide = illimité).`);
    }
    const gratuite = code === FORMULE_GRATUITE;
    if (gratuite && prix !== 0) throw new ErreurParametres('La formule gratuite doit rester à 0.');
    if (!gratuite && prix === 0) throw new ErreurParametres(`Formule « ${nom} » : une formule payante doit avoir un prix.`);
    return {
      code, nom,
      description: String(f?.description ?? '').trim().slice(0, 200),
      prixMensuel: prix,
      limiteProduits: limite,
      actif: gratuite ? true : f?.actif !== false,
    };
  });
  if (!codes.has(FORMULE_GRATUITE)) throw new ErreurParametres('La formule gratuite ne peut pas être supprimée.');

  const supprimees = (anciennes ?? []).map((f) => f.code).filter((c) => !codes.has(c));
  if (supprimees.length) {
    const nb = await Vendeur.countDocuments({ 'abonnement.formule': { $in: supprimees } });
    if (nb > 0) throw new ErreurParametres(`${nb} boutique(s) ont encore cette formule : désactivez-la plutôt que de la supprimer.`);
  }
  return formules;
}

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
        if (!fedapayConfigure()) {
          throw new ErreurParametres('Abonnement vendeur : renseignez d\'abord FEDAPAY_SECRET_KEY (les formules se paient en ligne).');
        }
        const formules = saisie.abonnement?.formules ?? doc.abonnement?.formules ?? [];
        if (!formules.some((f) => f.code !== FORMULE_GRATUITE && f.actif !== false && Number(f.prixMensuel) > 0)) {
          throw new ErreurParametres('Abonnement vendeur : proposez au moins une formule payante active.');
        }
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

  if (saisie.abonnement !== undefined) {
    if (typeof saisie.abonnement !== 'object' || saisie.abonnement === null) throw new ErreurParametres('Abonnement invalide.');
    const { formules, delaiGraceJours } = saisie.abonnement;
    if (formules !== undefined) {
      doc.abonnement.formules = await validerFormules(formules, doc.abonnement?.formules);
      resume.push(`formules : ${doc.abonnement.formules.map((f) => `${f.nom} ${f.prixMensuel}`).join(', ')}`);
    }
    if (delaiGraceJours !== undefined) {
      const j = Number(delaiGraceJours);
      if (!Number.isInteger(j) || j < 0 || j > 30) throw new ErreurParametres('Délai de grâce invalide (0 à 30 jours).');
      doc.abonnement.delaiGraceJours = j;
      resume.push(`grâce ${j} j`);
    }
  }

  if (saisie.horsLigne !== undefined) {
    const q = Number(saisie.horsLigne?.quotaMinutesParJour);
    if (!Number.isInteger(q) || q < 0 || q > QUOTA_HORS_LIGNE_MAX) {
      throw new ErreurParametres(`Quota hors ligne invalide (0 à ${QUOTA_HORS_LIGNE_MAX} minutes, nombre entier).`);
    }
    if (!doc.horsLigne) doc.horsLigne = {};
    doc.horsLigne.quotaMinutesParJour = q;
    resume.push(`hors ligne ${q} min/jour`);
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
