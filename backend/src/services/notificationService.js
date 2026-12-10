import Notification, { categorieDuType, preferencesEffectives } from '../models/Notification.js';
import User from '../models/User.js';
import { emettreA, estEnLigne } from '../realtime/socket.js';
import { envoyerEmailNotification } from './emailService.js';
import { formatMontant } from '../config/referentiel.js';

/**
 * Crée une notification et la pousse en temps réel au destinataire.
 *
 * Best-effort : ne lève jamais d'erreur — une notification manquée ne doit pas
 * faire échouer l'action métier qui l'a déclenchée (commande, avis…).
 *
 * @param {object} n
 * @param {string} n.destinataire - Identifiant User
 * @param {string} n.type         - Voir TYPES_NOTIFICATION
 * @param {string} n.titre
 * @param {string} [n.contenu]
 * @param {string} [n.lien]       - Chemin interne à ouvrir au clic
 * @param {string} [n.cle]        - Clé anti-doublon (voir les deux options suivantes)
 * @param {boolean} [n.siAucuneNonLue] - Ne rien créer si une notification non lue a déjà cette clé
 * @param {number} [n.delaiMs]    - Ne rien créer si une notification de même clé date de moins de delaiMs
 * @param {boolean|'si_hors_ligne'} [n.email] - Événement éligible à une copie par e-mail
 *        (envoyée seulement si la préférence e-mail de la catégorie est active ;
 *        'si_hors_ligne' : uniquement si l'utilisateur n'a aucun onglet ZANDOO ouvert)
 *
 * Les préférences de l'utilisateur (canal « application ») sont respectées pour
 * les catégories réglables ; commandes et compte sont toujours notifiés.
 */
export async function notifier({
  destinataire, type, titre, contenu = '', lien = '', cle = '',
  siAucuneNonLue = false, delaiMs = 0, email = false,
}) {
  try {
    if (!destinataire) return null;
    if (cle && (siAucuneNonLue || delaiMs)) {
      const filtre = { destinataire, cle };
      if (siAucuneNonLue) filtre.luAt = null;
      if (delaiMs) filtre.createdAt = { $gte: new Date(Date.now() - delaiMs) };
      if (await Notification.exists(filtre)) return null;
    }

    const categorie = categorieDuType(type);
    let parApp = true;
    let parEmail = false;
    let utilisateur = null;

    if (categorie || email) {
      utilisateur = await User.findById(destinataire).select('email fullName preferencesNotifications').lean();
      if (!utilisateur) return null;
      const prefs = categorie ? preferencesEffectives(utilisateur.preferencesNotifications)[categorie] : null;
      parApp   = !prefs || prefs.app !== false;
      parEmail = !!email && !!utilisateur.email
        && (!prefs || prefs.email === true)
        && (email !== 'si_hors_ligne' || !estEnLigne(destinataire));
    }

    const propre = { titre: String(titre).slice(0, 120), contenu: String(contenu).slice(0, 300) };

    if (parEmail) {
      envoyerEmailNotification({ email: utilisateur.email, nom: utilisateur.fullName, lien, ...propre })
        .catch((e) => console.error('E-mail de notification non envoyé:', e.message));
    }
    if (!parApp) return null;

    const notification = await Notification.create({ destinataire, type, lien, cle, ...propre });
    emettreA(destinataire, 'notification:nouvelle', notification.toObject());
    return notification;
  } catch (erreur) {
    console.error('Notification non créée:', erreur.message);
    return null;
  }
}

/** Taille des lots d'insertion et plafond d'une diffusion (protège la base et le temps réel) */
const TAILLE_LOT = 500;
const MAX_DESTINATAIRES = 20000;

/**
 * Même notification pour plusieurs destinataires (alertes favoris…), par lots.
 * Les destinataires ayant déjà reçu la même clé depuis moins de `delaiMs` sont ignorés.
 * Best-effort : ne lève jamais d'erreur. Renvoie le nombre de notifications créées.
 */
export async function notifierEnMasse({ destinataires, type, titre, contenu = '', lien = '', cle = '', delaiMs = 0 }) {
  try {
    const ids = [...new Set((destinataires ?? []).filter(Boolean).map(String))].slice(0, MAX_DESTINATAIRES);
    let crees = 0;

    const categorie = categorieDuType(type);

    for (let i = 0; i < ids.length; i += TAILLE_LOT) {
      let lot = ids.slice(i, i + TAILLE_LOT);

      /* Comptes actifs n'ayant pas désactivé cette catégorie (champ absent = activé) */
      const filtreUtilisateurs = { _id: { $in: lot }, isActive: { $ne: false } };
      if (categorie) filtreUtilisateurs[`preferencesNotifications.${categorie}.app`] = { $ne: false };
      lot = (await User.distinct('_id', filtreUtilisateurs)).map(String);
      if (!lot.length) continue;

      if (cle && delaiMs) {
        const deja = await Notification.distinct('destinataire', {
          cle,
          destinataire: { $in: lot },
          createdAt: { $gte: new Date(Date.now() - delaiMs) },
        });
        const exclus = new Set(deja.map(String));
        lot = lot.filter((id) => !exclus.has(id));
      }
      if (!lot.length) continue;

      const documents = await Notification.insertMany(
        lot.map((destinataire) => ({
          destinataire, type, lien, cle,
          titre:   String(titre).slice(0, 120),
          contenu: String(contenu).slice(0, 300),
        })),
        { ordered: false },
      );
      for (const n of documents) emettreA(n.destinataire, 'notification:nouvelle', n.toObject());
      crees += documents.length;
    }
    return crees;
  } catch (erreur) {
    console.error('Notifications en masse non créées:', erreur.message);
    return 0;
  }
}

/** Marque comme lues les notifications d'une clé (ex. conversation ouverte). Best-effort. */
export async function marquerLuesParCle(destinataire, cle) {
  try {
    if (!destinataire || !cle) return;
    await Notification.updateMany({ destinataire, cle, luAt: null }, { $set: { luAt: new Date() } });
  } catch (erreur) {
    console.error('Notifications non marquées lues:', erreur.message);
  }
}

/* ── Notifications métier (libellés centralisés) ─────────────────────────── */

const LIBELLES_STATUT = {
  payee:          'confirmée',
  en_preparation: 'en préparation',
  expediee:       'expédiée',
  livree:         'livrée',
  annulee:        'annulée',
  remboursee:     'remboursée',
};

/** Vendeur : une nouvelle commande vient d'être passée dans sa boutique. */
export const notifierNouvelleCommande = ({ vendeurUtilisateur, numero, total, devise }) =>
  notifier({
    destinataire: vendeurUtilisateur,
    type:   'commande_nouvelle',
    titre:  `Nouvelle commande ${numero}`,
    contenu: `Montant : ${formatMontant(total, devise)}. Préparez-la dès que possible.`,
    lien:   '/vendeur/commandes',
  });

/** Acheteur : le statut de sa commande a changé. */
export const notifierStatutCommande = ({ acheteur, commandeId, numero, statut, nomBoutique }) => {
  const libelle = LIBELLES_STATUT[statut];
  if (!libelle) return Promise.resolve(null);
  return notifier({
    destinataire: acheteur,
    type:   statut === 'annulee' ? 'commande_annulee' : 'commande_statut',
    titre:  `Commande ${numero} ${libelle}`,
    contenu: nomBoutique ? `Boutique : ${nomBoutique}` : '',
    lien:   `/mes-commandes/${commandeId}`,
  });
};

/** Vendeur : un de ses produits a été suspendu ou réactivé par l'administration. */
export const notifierModerationProduit = ({ vendeurUtilisateur, nomProduit, suspendu, motif }) =>
  notifier({
    destinataire: vendeurUtilisateur,
    type:   'moderation',
    titre:  suspendu ? `Produit suspendu : ${nomProduit}` : `Produit réactivé : ${nomProduit}`,
    contenu: suspendu
      ? `Motif : ${motif}. Le produit n'est plus visible. Corrigez-le puis contactez l'équipe ZANDOO.`
      : 'Votre produit est de nouveau visible et peut être commandé.',
    lien:   '/vendeur/produits',
  });

const extrait = (texte, max = 120) => {
  const t = String(texte ?? '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

/**
 * Destinataire d'un message : une seule notification par conversation tant
 * qu'elle n'est pas lue (pas d'avalanche si l'interlocuteur envoie 10 messages).
 */
export const notifierNouveauMessage = ({ destinataire, conversationId, role, nomExpediteur, texte, aProduit, premierNonLu = false }) =>
  notifier({
    destinataire,
    type:   'message_nouveau',
    titre:  `Nouveau message de ${extrait(nomExpediteur, 60)}`,
    contenu: texte ? extrait(texte) : aProduit ? 'Vous a envoyé un produit.' : '',
    lien:   role === 'vendeur' ? `/vendeur/messages/${conversationId}` : `/messages/${conversationId}`,
    cle:    `message:${conversationId}`,
    siAucuneNonLue: true,
    /* E-mail : seulement pour le premier message non lu, et si le destinataire n'est pas connecté */
    email:  premierNonLu ? 'si_hors_ligne' : false,
  });

/** Vendeur : un client a laissé un avis sur un produit. */
export const notifierNouvelAvis = ({ vendeurUtilisateur, nomProduit, note, commentaire }) =>
  notifier({
    destinataire: vendeurUtilisateur,
    type:   'avis_nouveau',
    titre:  `Nouvel avis ${'★'.repeat(note)}${'☆'.repeat(5 - note)} sur ${extrait(nomProduit, 60)}`,
    contenu: commentaire ? `« ${extrait(commentaire, 110)} »` : 'Un client a noté votre produit.',
    lien:   '/vendeur/avis',
    email:  true, // si le vendeur l'a activé dans ses préférences
  });

/** Acheteur : la boutique a répondu à son avis. */
export const notifierReponseAvis = ({ acheteur, nomBoutique, slugProduit, nomProduit, texte, avisId }) =>
  notifier({
    destinataire: acheteur,
    type:   'avis_reponse',
    titre:  `${extrait(nomBoutique || 'La boutique', 50)} a répondu à votre avis`,
    contenu: `${extrait(nomProduit, 60)} : « ${extrait(texte, 100)} »`,
    lien:   slugProduit ? `/produit/${slugProduit}` : '/mes-commandes',
    cle:    `avis_reponse:${avisId}`,
    delaiMs: 24 * 3600 * 1000, // une réponse modifiée plusieurs fois ne re-notifie pas dans la journée
    email:  true,
  });

/** Vendeur : changement de statut de la boutique par l'administration. */
export const notifierStatutBoutique = ({ vendeurUtilisateur, statut, raison }) => {
  const textes = {
    approuve:   ['Votre boutique est approuvée 🎉', 'Vos produits sont visibles sur ZANDOO. Ajoutez vos premiers articles !', '/vendeur/tableau-de-bord'],
    /* Sans accès vendeur dans ces deux cas : pas de lien vers l'espace vendeur */
    suspendu:   ['Votre boutique est suspendue', raison ? `Motif : ${raison}` : "Vos produits ne sont plus visibles. Contactez l'équipe ZANDOO.", ''],
    en_attente: ['Votre boutique est en cours de vérification', raison ? `Motif : ${raison}` : "L'équipe ZANDOO revoit votre dossier.", ''],
  };
  const [titre, contenu, lien] = textes[statut] ?? [];
  if (!titre) return Promise.resolve(null);
  /* Toujours doublé par e-mail : un vendeur suspendu ne peut plus se connecter pour le lire */
  return notifier({ destinataire: vendeurUtilisateur, type: 'boutique_statut', titre, contenu, lien, email: true });
};

const TROIS_JOURS = 3 * 24 * 3600 * 1000;

/** Acheteurs ayant le produit en favori : baisse de prix (au plus une alerte / 3 jours / produit). */
export const notifierBaissePrix = ({ destinataires, produit, ancienPrix, nouveauPrix }) =>
  notifierEnMasse({
    destinataires,
    type:   'promotion',
    titre:  `Baisse de prix : ${extrait(produit.nom, 70)}`,
    contenu: `${formatMontant(nouveauPrix, produit.devise)} au lieu de ${formatMontant(ancienPrix, produit.devise)} (−${Math.round((1 - nouveauPrix / ancienPrix) * 100)} %).`,
    lien:   `/produit/${produit.slug}`,
    cle:    `promo:${produit._id}`,
    delaiMs: TROIS_JOURS,
  });

/** Acheteurs ayant le produit en favori : il est de nouveau disponible. */
export const notifierRetourStock = ({ destinataires, produit }) =>
  notifierEnMasse({
    destinataires,
    type:   'retour_stock',
    titre:  `De retour en stock : ${extrait(produit.nom, 70)}`,
    contenu: 'Un produit de vos favoris est de nouveau disponible. Faites vite !',
    lien:   `/produit/${produit.slug}`,
    cle:    `stock:${produit._id}`,
    delaiMs: TROIS_JOURS,
  });

/** Clients intéressés par une boutique : nouveau produit (au plus une alerte / jour / boutique). */
export const notifierNouveauteBoutique = ({ destinataires, produit, nomBoutique }) =>
  notifierEnMasse({
    destinataires,
    type:   'nouveaute_boutique',
    titre:  `Nouveau chez ${extrait(nomBoutique, 60)}`,
    contenu: `${extrait(produit.nom, 80)} — ${formatMontant(produit.prix, produit.devise)}`,
    lien:   `/produit/${produit.slug}`,
    cle:    `nouveaute:${produit.vendeur}`,
    delaiMs: 24 * 3600 * 1000,
  });

/** Vendeur : une commande a été annulée par l'acheteur ou l'administration. */
export const notifierAnnulationVendeur = ({ vendeurUtilisateur, numero, auteur }) =>
  notifier({
    destinataire: vendeurUtilisateur,
    type:   'commande_annulee',
    titre:  `Commande ${numero} annulée`,
    contenu: auteur === 'admin' ? "Annulée par l'équipe ZANDOO. Le stock a été remis à jour." : "Annulée par l'acheteur. Le stock a été remis à jour.",
    lien:   '/vendeur/commandes',
  });
