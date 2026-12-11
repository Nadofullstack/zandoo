import Commande from '../models/Commande.js';
import PaiementEnLigne from '../models/PaiementEnLigne.js';
import { annulerCommande, ErreurCommande } from './commandeService.js';
import { synchroniserTransaction, DELAI_PAIEMENT_MS } from './paiementService.js';
import { fedapayConfigure } from './fedapayService.js';
import { notifierStatutCommande } from './notificationService.js';

/**
 * Expiration des commandes payables en ligne restées impayées.
 *
 * Le stock est réservé dès le passage en caisse. Sans expiration, un acheteur
 * (ou un attaquant) pourrait bloquer tout le stock d'un produit en commandant
 * « en ligne » sans jamais payer. Passé le délai, la commande est annulée et
 * les quantités reviennent en stock (service d'annulation commun, atomique).
 *
 * Avant toute annulation, chaque transaction du groupe est relue auprès de
 * FedaPay : un paiement arrivé sans que le webhook ait été reçu est validé
 * au lieu d'être annulé.
 */

const RAISON = 'Annulation automatique : paiement en ligne non reçu dans les 24 heures.';

/** Filtre des commandes en ligne non payées et encore en attente */
export const FILTRE_EN_LIGNE_IMPAYEE = {
  'paiement.methode': 'en_ligne',
  'paiement.statut':  { $ne: 'paye' },
  statut:             'en_attente',
};

/**
 * Relit toutes les transactions connues d'un groupe.
 * @returns {Promise<'payee'|'impayee'|'indetermine'>}
 */
async function verifierPaiementGroupe(groupeCommandeId) {
  const paiement = await PaiementEnLigne.findOne({ groupeCommandeId }).select('transactionId essais').lean();
  if (!paiement) return 'impayee'; // aucun lien n'a jamais été obtenu : rien n'a pu être payé

  /* Passerelle retirée de la configuration : plus aucun paiement ne peut être confirmé */
  if (!fedapayConfigure()) return 'impayee';

  const ids = [...new Set([paiement.transactionId, ...(paiement.essais ?? []).map((e) => e.transactionId)].filter(Boolean))];
  let indetermine = false;

  for (const id of ids) {
    try {
      const { payee } = await synchroniserTransaction(id);
      if (payee) return 'payee';
    } catch (erreur) {
      /* FedaPay injoignable : on ne prend aucun risque, nouvel essai au prochain passage */
      if (erreur?.statusCode !== 404) indetermine = true;
    }
  }
  return indetermine ? 'indetermine' : 'impayee';
}

/**
 * Annule les commandes en ligne impayées dont le délai est dépassé.
 * @returns {Promise<{ annulees: number, reportees: number }>}
 */
export async function expirerCommandesImpayees({ maintenant = new Date() } = {}) {
  const limite = new Date(maintenant.getTime() - DELAI_PAIEMENT_MS);
  const groupes = await Commande.distinct('groupeCommandeId', { ...FILTRE_EN_LIGNE_IMPAYEE, createdAt: { $lt: limite } });

  const bilan = { annulees: 0, reportees: 0 };

  for (const groupeCommandeId of groupes) {
    const etat = await verifierPaiementGroupe(groupeCommandeId);
    if (etat !== 'impayee') {
      if (etat === 'indetermine') bilan.reportees += 1;
      continue;
    }

    const commandes = await Commande.find({ groupeCommandeId, ...FILTRE_EN_LIGNE_IMPAYEE, createdAt: { $lt: limite } })
      .select('_id acheteur numero')
      .lean();

    for (const commande of commandes) {
      try {
        /* Filtre répété dans la transaction : une commande payée entre-temps n'est jamais annulée */
        await annulerCommande({
          filtre:           { _id: commande._id, ...FILTRE_EN_LIGNE_IMPAYEE },
          statutsAutorises: ['en_attente'],
          auteurId:         null,
          raison:           RAISON,
        });
        bilan.annulees += 1;
        Promise.resolve(notifierStatutCommande({
          acheteur: commande.acheteur, commandeId: commande._id, numero: commande.numero, statut: 'annulee',
        })).catch(() => {});
      } catch (erreur) {
        /* 404/409 : payée ou annulée entre-temps — normal */
        if (!(erreur instanceof ErreurCommande)) {
          console.error(`Expiration commande ${commande.numero} :`, erreur.message);
        }
      }
    }
  }

  return bilan;
}

/**
 * Nombre de groupes de commandes en ligne encore impayés d'un acheteur
 * (sert à limiter les réservations de stock simultanées).
 */
export async function compterGroupesImpayes(acheteurId) {
  const groupes = await Commande.distinct('groupeCommandeId', { acheteur: acheteurId, ...FILTRE_EN_LIGNE_IMPAYEE });
  return groupes.length;
}

let minuterie = null;
let enCours = false;

/** Lance l'expiration au démarrage (après 2 min) puis toutes les 15 minutes */
export function demarrerTacheExpirationCommandes({ intervalleMs = 15 * 60 * 1000 } = {}) {
  if (minuterie) return;
  const executer = async () => {
    if (enCours) return;
    enCours = true;
    try {
      const { annulees, reportees } = await expirerCommandesImpayees();
      if (annulees || reportees) {
        console.log(`⏱️  Commandes impayées : ${annulees} annulée(s), ${reportees} groupe(s) reporté(s) (FedaPay injoignable)`);
      }
    } catch (erreur) {
      console.error('Tâche expiration commandes :', erreur.message);
    } finally {
      enCours = false;
    }
  };
  setTimeout(executer, 2 * 60 * 1000).unref();
  minuterie = setInterval(executer, intervalleMs);
  minuterie.unref();
}
