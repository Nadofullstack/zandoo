import User from '../../models/User.js';
import PaiementEnLigne from '../../models/PaiementEnLigne.js';
import Commande from '../../models/Commande.js';
import {
  validerPanier,
  calculerOptionsCheckout,
  envoyerEmailsCheckout,
  ErreurCheckout,
} from '../../services/checkoutService.js';
import { getParametres } from '../../services/parametresService.js';
import { fedapayConfigure } from '../../services/fedapayService.js';
import {
  demarrerPaiement,
  synchroniserTransaction,
  estErreurPaiement,
} from '../../services/paiementService.js';
import { synchroniserPaiementAbonnement } from '../../services/abonnementVendeurService.js';
import { compterGroupesImpayes } from '../../services/expirationCommandesService.js';

/** Paniers payables en ligne qu'un acheteur peut laisser impayés en même temps */
const MAX_GROUPES_IMPAYES = 3;

/** Champs d'adresse recopiés dans la commande (snapshot) */
const CHAMPS_ADRESSE = ['nomComplet', 'telephone', 'quartier', 'rue', 'ville', 'pays', 'instructions'];

/**
 * Détermine l'adresse de livraison : adresse enregistrée (`adresseId`)
 * ou adresse saisie dans le formulaire (`adresseLivraison`).
 * L'adresse enregistrée est relue en base : le client ne peut pas la falsifier.
 */
async function resoudreAdresse(userId, { adresseId, adresseLivraison }) {
  let source = adresseLivraison;

  if (adresseId) {
    const user = await User.findById(userId).select('adresses').lean();
    source = user?.adresses?.find((a) => String(a._id) === String(adresseId));
    if (!source) throw new ErreurCheckout('Adresse de livraison introuvable.', 404);
  }

  if (!source?.nomComplet || !source?.ville) {
    throw new ErreurCheckout("L'adresse de livraison est incomplète (nom et ville requis).", 422);
  }

  return Object.fromEntries(CHAMPS_ADRESSE.map((c) => [c, String(source[c] ?? '').trim()]).filter(([, v]) => v));
}

const gererErreur = (res, erreur, contexte) => {
  if (erreur instanceof ErreurCheckout) {
    return res.status(erreur.statusCode).json({ success: false, message: erreur.message });
  }
  console.error(`Erreur ${contexte}:`, erreur);
  return res.status(500).json({ success: false, message: 'Erreur serveur.' });
};

/* ─────────────────────────────────────────────────────────────────────────────
   POST /api/acheteur/checkout/options-livraison
   Body : { ville }
   Options et frais de livraison de chaque boutique du panier pour cette ville.
───────────────────────────────────────────────────────────────────────────── */
export const getOptionsLivraison = async (req, res) => {
  try {
    const boutiques = await calculerOptionsCheckout({ acheteurId: req.user._id, ville: req.body.ville });
    return res.status(200).json({ success: true, data: { boutiques } });
  } catch (erreur) {
    return gererErreur(res, erreur, 'getOptionsLivraison');
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   POST /api/acheteur/checkout
   Body : { adresseId | adresseLivraison, livraisons: { [vendeurId]: mode }, paiement, notesClient }
───────────────────────────────────────────────────────────────────────────── */
export const checkout = async (req, res) => {
  try {
    const { paiement, livraisons = {}, notesClient = '' } = req.body;

    if (!paiement || !paiement.methode) {
      return res.status(422).json({ success: false, message: 'La méthode de paiement est requise.' });
    }

    /* Paiement en ligne : module activé par l'administration ET passerelle configurée */
    const enLigne = paiement.methode === 'en_ligne';
    if (enLigne) {
      const { modules } = await getParametres();
      if (!modules?.paiementEnLigne || !fedapayConfigure()) {
        return res.status(422).json({ success: false, message: "Le paiement en ligne n'est pas disponible pour le moment. Choisissez le paiement à la livraison." });
      }

      /* Chaque commande en attente de paiement réserve du stock : nombre plafonné par acheteur */
      if (await compterGroupesImpayes(req.user._id) >= MAX_GROUPES_IMPAYES) {
        return res.status(409).json({
          success: false,
          code: 'TROP_DE_COMMANDES_IMPAYEES',
          message: `Vous avez déjà ${MAX_GROUPES_IMPAYES} commandes en attente de paiement. Payez-les ou annulez-les depuis « Mes commandes » avant d'en passer une nouvelle.`,
        });
      }
    }

    const adresseLivraison = await resoudreAdresse(req.user._id, req.body);

    const { commandes, groupeCommandeId } = await validerPanier({
      acheteurId: req.user._id,
      adresseLivraison,
      paiement: { methode: paiement.methode },
      livraisons,
      notesClient,
    });

    /* Paiement à la livraison : vendeurs prévenus tout de suite.
       Paiement en ligne : ils le seront une fois le paiement confirmé (paiementService). */
    let urlPaiement = null;
    if (enLigne) {
      try {
        ({ urlPaiement } = await demarrerPaiement({ groupeCommandeId, acheteurId: req.user._id }));
      } catch (erreur) {
        /* Commandes créées mais lien indisponible : l'acheteur pourra réessayer depuis « Mes commandes » */
        console.error('Démarrage paiement FedaPay:', erreur.message);
      }
    } else {
      envoyerEmailsCheckout({
        acheteurId:     req.user._id,
        commandesCrees: commandes,
        groupeCommandeId,
        adresseLivraison,
      });
    }

    return res.status(201).json({
      success: true,
      message: `${commandes.length} commande(s) créée(s) avec succès.`,
      data: {
        groupeCommandeId,
        urlPaiement,
        commandes: commandes.map((c) => ({
          _id:            c._id,
          numero:         c.numero,
          fraisLivraison: c.fraisLivraison,
          total:          c.total,
          statut:         c.statut,
        })),
      },
    });
  } catch (erreur) {
    return gererErreur(res, erreur, 'checkout');
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   Paiement en ligne (FedaPay)
───────────────────────────────────────────────────────────────────────────── */

const gererErreurPaiement = (res, erreur, contexte) => {
  if (estErreurPaiement(erreur)) {
    return res.status(erreur.statusCode).json({ success: false, message: erreur.message });
  }
  console.error(`Erreur ${contexte}:`, erreur);
  return res.status(500).json({ success: false, message: 'Erreur serveur.' });
};

/* POST /api/acheteur/paiements/:groupeCommandeId — (re)lance le paiement, renvoie le lien FedaPay */
export const relancerPaiement = async (req, res) => {
  try {
    const { urlPaiement } = await demarrerPaiement({
      groupeCommandeId: req.params.groupeCommandeId,
      acheteurId:       req.user._id,
    });
    return res.status(200).json({ success: true, data: { urlPaiement } });
  } catch (erreur) {
    return gererErreurPaiement(res, erreur, 'relancerPaiement');
  }
};

/* GET /api/acheteur/paiements/:groupeCommandeId/verifier?id=… — retour depuis la page FedaPay.
   Le statut est relu auprès de FedaPay ; celui de l'URL n'est jamais utilisé. */
export const verifierPaiement = async (req, res) => {
  try {
    const paiement = await PaiementEnLigne.findOne({
      groupeCommandeId: req.params.groupeCommandeId,
      acheteur:         req.user._id,
    }).lean();
    if (!paiement) {
      /* Commandes créées mais lien FedaPay jamais obtenu (service indisponible) : à relancer */
      const aPayer = await Commande.exists({
        groupeCommandeId: req.params.groupeCommandeId, acheteur: req.user._id, 'paiement.methode': 'en_ligne',
      });
      if (!aPayer) return res.status(404).json({ success: false, message: 'Paiement introuvable.' });
      return res.status(200).json({
        success: true,
        data: { groupeCommandeId: req.params.groupeCommandeId, statut: 'non_demarre', payee: false },
      });
    }

    /* L'id de l'URL n'est accepté que s'il appartient bien à ce paiement */
    const idUrl = String(req.query.id ?? '');
    const connus = [paiement.transactionId, ...paiement.essais.map((e) => e.transactionId)];
    const transactionId = connus.includes(idUrl) ? idUrl : paiement.transactionId;

    const resultat = await synchroniserTransaction(transactionId);
    return res.status(200).json({ success: true, data: resultat });
  } catch (erreur) {
    return gererErreurPaiement(res, erreur, 'verifierPaiement');
  }
};

/* POST /api/paiements/fedapay/webhook — appelé par FedaPay (public).
   Le corps sert seulement à savoir QUELLE transaction relire : son statut est
   ensuite demandé à l'API FedaPay avec notre clé secrète, donc un faux appel
   ne peut rien valider. Répond toujours 200 pour un événement compris (sinon
   FedaPay réessaie, puis désactive le webhook après 10 échecs). */
export const webhookFedapay = async (req, res) => {
  const evenement = req.body ?? {};
  const objet = evenement.entity ?? evenement.object ?? evenement.data ?? {};
  const id = objet?.id ?? objet?.['v1/transaction']?.id;

  if (!String(evenement.name ?? '').startsWith('transaction.') || id == null) {
    return res.status(200).json({ success: true, ignore: true });
  }

  try {
    try {
      await synchroniserTransaction(id);
    } catch (erreur) {
      /* Pas un paiement de commande : peut-être un abonnement vendeur */
      if (erreur?.statusCode !== 404) throw erreur;
      await synchroniserPaiementAbonnement(id);
    }
  } catch (erreur) {
    /* Transaction inconnue chez nous (autre site sur le même compte) : rien à faire */
    if (erreur?.statusCode === 404) return res.status(200).json({ success: true, ignore: true });
    console.error('Webhook FedaPay:', erreur.message);
    return res.status(500).json({ success: false }); // FedaPay réessaiera
  }
  return res.status(200).json({ success: true });
};
