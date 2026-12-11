import mongoose from 'mongoose';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import Produit from '../models/Produit.js';
import Vendeur from '../models/Vendeur.js';
import { emettreA } from '../realtime/socket.js';
import { nomPublic } from './avisService.js';
import { notifierNouveauMessage, marquerLuesParCle } from './notificationService.js';
import {
  MAX_PIECES_PAR_MESSAGE,
  LIBELLE_FORMATS,
  identifierPiece,
  enregistrerPiece,
  supprimerPieces,
  versPieceClient,
} from './piecesJointesService.js';
import { STICKERS, estStickerValide } from '../utils/stickers.js';

/**
 * Logique métier de la messagerie acheteur ⇄ boutique.
 * Les contrôleurs valident l'entrée HTTP ; ce service garantit les règles :
 * participants autorisés, produit cohérent avec la boutique, compteurs de non-lus.
 */

export class ErreurMessagerie extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}

export const LONGUEUR_MAX_MESSAGE = 2000;

const CHAMPS_PRODUIT = 'nom slug photoCouverture variantesPhotos prix prixPromotionnel vendeur statut moderation';

/** Instantané d'un produit pour une carte dans un message */
const instantaneProduit = (p) => ({
  _id:              p._id,
  nom:              p.nom,
  slug:             p.slug,
  photo:            p.photoCouverture ?? p.variantesPhotos?.[0]?.photos?.[0] ?? null,
  prix:             p.prix,
  prixPromotionnel: p.prixPromotionnel ?? null,
});

/**
 * Forme renvoyée au client pour un message : les pièces jointes reçoivent des URL
 * signées (jamais l'identifiant de stockage). À utiliser pour TOUT message sortant.
 */
export function versMessageClient(m) {
  const brut = typeof m.toObject === 'function' ? m.toObject() : m;
  return {
    _id:          brut._id,
    conversation: brut.conversation,
    auteur:       brut.auteur,
    roleAuteur:   brut.roleAuteur,
    texte:        brut.texte ?? '',
    produit:      brut.produit ?? null,
    pieces:       (brut.pieces ?? []).map(versPieceClient),
    sticker:      brut.sticker ?? null,
    luAt:         brut.luAt ?? null,
    createdAt:    brut.createdAt,
  };
}

/** Aperçu court d'un message (liste des conversations, notifications) */
function apercuMessage({ texte, pieces, sticker }) {
  if (sticker) return `Sticker « ${STICKERS[sticker]} »`;
  if (!pieces.length) return texte;
  const photos = pieces.filter((p) => p.genre === 'image').length;
  const documents = pieces.length - photos;
  const libelle = documents === 0
    ? (photos > 1 ? `📷 ${photos} photos` : '📷 Photo')
    : photos === 0
      ? (documents > 1 ? `📎 ${documents} documents` : `📎 ${pieces[0].nom}`)
      : `📎 ${pieces.length} fichiers`;
  return texte ? `${libelle.split(' ')[0]} ${texte}` : libelle;
}

/**
 * Forme renvoyée au client pour une conversation, du point de vue de `userId`.
 * L'interlocuteur est la boutique (vue acheteur) ou le client (vue vendeur).
 */
export function versConversationClient(c, userId) {
  const role = c.acheteur?._id
    ? (String(c.acheteur._id) === String(userId) ? 'acheteur' : 'vendeur')
    : (String(c.acheteur) === String(userId) ? 'acheteur' : 'vendeur');

  const interlocuteur = role === 'acheteur'
    ? { nom: c.vendeur?.nomEntreprise ?? 'Boutique', image: c.vendeur?.logo ?? null, slug: c.vendeur?.slug ?? null, type: 'boutique' }
    : { nom: nomPublic(c.acheteur?.fullName), image: c.acheteur?.avatar ?? null, slug: null, type: 'client' };

  return {
    _id:            c._id,
    monRole:        role,
    interlocuteur,
    produit:        c.produit && typeof c.produit === 'object' && c.produit.nom ? instantaneProduit(c.produit) : null,
    dernierMessage: c.dernierMessage?.envoyeAt ? {
      texte:    c.dernierMessage.texte,
      aProduit: c.dernierMessage.aProduit,
      deMoi:    String(c.dernierMessage.auteur) === String(userId),
      envoyeAt: c.dernierMessage.envoyeAt,
    } : null,
    nonLus:    role === 'acheteur' ? c.nonLusAcheteur : c.nonLusVendeur,
    updatedAt: c.updatedAt,
  };
}

/** Recharge une conversation avec ce qu'il faut pour l'affichage */
export const chargerConversation = (id) =>
  Conversation.findById(id)
    .populate('vendeur', 'nomEntreprise logo slug')
    .populate('acheteur', 'fullName avatar')
    .populate('produit', CHAMPS_PRODUIT)
    .lean();

/**
 * Ouvre (ou retrouve) la conversation entre l'acheteur et la boutique d'un produit,
 * ou directement d'une boutique.
 */
export async function ouvrirConversation(acheteurId, { produitId, vendeurId }) {
  let produit = null;
  let vendeur;

  if (produitId) {
    if (!mongoose.isValidObjectId(produitId)) throw new ErreurMessagerie('Produit invalide.');
    produit = await Produit.findById(produitId).select(CHAMPS_PRODUIT).lean();
    if (!produit || produit.moderation?.statut === 'suspendu') throw new ErreurMessagerie('Produit introuvable.', 404);
    vendeurId = produit.vendeur;
  }

  if (!vendeurId || !mongoose.isValidObjectId(vendeurId)) throw new ErreurMessagerie('Boutique invalide.');
  vendeur = await Vendeur.findOne({ _id: vendeurId, statut: 'approuve' }).select('utilisateur').lean();
  if (!vendeur) throw new ErreurMessagerie('Cette boutique ne peut pas être contactée pour le moment.', 404);

  if (String(vendeur.utilisateur) === String(acheteurId)) {
    throw new ErreurMessagerie('Vous ne pouvez pas écrire à votre propre boutique.', 403);
  }

  /* Création atomique : deux clics simultanés ne créent pas deux conversations */
  const conversation = await Conversation.findOneAndUpdate(
    { acheteur: acheteurId, vendeur: vendeur._id },
    {
      $setOnInsert: { acheteur: acheteurId, vendeur: vendeur._id, vendeurUtilisateur: vendeur.utilisateur },
      ...(produit ? { $set: { produit: produit._id } } : {}),
    },
    { upsert: true, returnDocument: 'after' },
  );

  return { conversation, produit };
}

/** Vérifie que l'utilisateur participe à la conversation ; renvoie conversation + rôle. */
export async function verifierParticipant(conversationId, userId) {
  if (!mongoose.isValidObjectId(conversationId)) throw new ErreurMessagerie('Conversation introuvable.', 404);
  const conversation = await Conversation.findById(conversationId);
  const role = conversation?.roleDe(userId);
  if (!role) throw new ErreurMessagerie('Conversation introuvable.', 404);
  return { conversation, role };
}

/**
 * Envoie un message : enregistrement, mise à jour de la conversation,
 * diffusion en temps réel aux deux participants (multi-onglets compris).
 */
export async function envoyerMessage({ conversationId, auteurId, texte = '', produitId, sticker = null, fichiers = [], idClient = null }) {
  const { conversation, role } = await verifierParticipant(conversationId, auteurId);

  const contenu = String(texte).trim();
  if (contenu.length > LONGUEUR_MAX_MESSAGE) throw new ErreurMessagerie(`Message trop long (${LONGUEUR_MAX_MESSAGE} caractères maximum).`);

  /* Sticker : identifiant du catalogue uniquement, et toujours envoyé seul */
  if (sticker !== null && sticker !== undefined && sticker !== '') {
    if (!estStickerValide(sticker)) throw new ErreurMessagerie('Sticker inconnu.');
    if (contenu || produitId || fichiers.length) throw new ErreurMessagerie('Un sticker s\'envoie seul.');
  } else {
    sticker = null;
  }

  if (fichiers.length > MAX_PIECES_PAR_MESSAGE) throw new ErreurMessagerie(`${MAX_PIECES_PAR_MESSAGE} fichiers maximum par message.`);

  /* Contrôle du contenu réel de CHAQUE fichier avant tout envoi vers le stockage */
  const aEnvoyer = fichiers.map((fichier) => {
    const type = identifierPiece(fichier);
    const nomAffiche = String(fichier.originalname ?? 'fichier').slice(0, 60);
    if (!type) throw new ErreurMessagerie(`« ${nomAffiche} » n'est pas un fichier valide. Envoyez des ${LIBELLE_FORMATS}.`, 415);
    if (fichier.size > type.max) {
      throw new ErreurMessagerie(`« ${nomAffiche} » est trop volumineux (${Math.round(type.max / 1024 / 1024)} Mo maximum).`, 413);
    }
    return { fichier, type };
  });

  let produit = null;
  if (produitId) {
    if (!mongoose.isValidObjectId(produitId)) throw new ErreurMessagerie('Produit invalide.');
    const p = await Produit.findById(produitId).select(CHAMPS_PRODUIT).lean();
    /* Une carte produit ne peut concerner que la boutique de la conversation */
    if (!p || String(p.vendeur) !== String(conversation.vendeur)) throw new ErreurMessagerie('Ce produit ne fait pas partie de cette boutique.');
    produit = instantaneProduit(p);
  }

  if (!contenu && !produit && !sticker && !aEnvoyer.length) throw new ErreurMessagerie('Le message est vide.');

  /* Envoi des pièces ; en cas d'échec, rien ne reste stocké */
  const resultats = await Promise.allSettled(aEnvoyer.map(({ fichier, type }) => enregistrerPiece(fichier, type)));
  const pieces = resultats.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (pieces.length !== resultats.length) {
    await supprimerPieces(pieces);
    console.error('Envoi de pièce jointe:', resultats.find((r) => r.status === 'rejected')?.reason);
    throw new ErreurMessagerie("L'envoi des fichiers a échoué. Réessayez dans un instant.", 502);
  }

  let message;
  try {
    message = await Message.create({
      conversation: conversation._id,
      auteur:       auteurId,
      roleAuteur:   role,
      texte:        contenu,
      produit,
      pieces,
      sticker,
    });
  } catch (erreur) {
    await supprimerPieces(pieces);
    throw erreur;
  }

  const apercu = apercuMessage({ texte: contenu, pieces, sticker });
  const champNonLus = role === 'acheteur' ? 'nonLusVendeur' : 'nonLusAcheteur';
  await Conversation.updateOne(
    { _id: conversation._id },
    {
      $set: {
        dernierMessage: { texte: apercu.slice(0, 140), auteur: auteurId, aProduit: !!produit, envoyeAt: message.createdAt },
        ...(produit ? { produit: produit._id } : {}),
      },
      $inc: { [champNonLus]: 1 },
    },
  );

  /* Diffusion : chaque participant reçoit la conversation mise à jour de SON point de vue.
     `idClient` (auteur seulement) permet à ses onglets de remplacer l'aperçu optimiste. */
  const misAJour = await chargerConversation(conversation._id);
  const charge = versMessageClient(message);
  for (const participant of [conversation.acheteur, conversation.vendeurUtilisateur]) {
    const estAuteur = String(participant) === String(auteurId);
    emettreA(participant, 'message:nouveau', {
      message: estAuteur && idClient ? { ...charge, idClient } : charge,
      conversation: versConversationClient(misAJour, participant),
    });
  }

  /* Cloche du destinataire : une seule notification par conversation tant qu'elle n'est pas lue */
  const roleDestinataire = role === 'acheteur' ? 'vendeur' : 'acheteur';
  notifierNouveauMessage({
    destinataire:   roleDestinataire === 'vendeur' ? conversation.vendeurUtilisateur : conversation.acheteur,
    conversationId: String(conversation._id),
    role:           roleDestinataire,
    nomExpediteur:  role === 'acheteur' ? nomPublic(misAJour?.acheteur?.fullName) : (misAJour?.vendeur?.nomEntreprise ?? 'La boutique'),
    texte:          apercu,
    aProduit:       !!produit,
    /* Valeur lue AVANT l'incrément : 0 = c'est le premier message non lu */
    premierNonLu:   (conversation[champNonLus] ?? 0) === 0,
  });

  return { message: idClient ? { ...charge, idClient } : charge, conversation: versConversationClient(misAJour, auteurId) };
}

/** Marque comme lus les messages reçus par `userId` et prévient l'autre participant. */
export async function marquerConversationLue(conversationId, userId) {
  const { conversation, role } = await verifierParticipant(conversationId, userId);
  const roleAutre = role === 'acheteur' ? 'vendeur' : 'acheteur';
  const maintenant = new Date();

  await Promise.all([
    Message.updateMany({ conversation: conversation._id, roleAuteur: roleAutre, luAt: null }, { $set: { luAt: maintenant } }),
    Conversation.updateOne({ _id: conversation._id }, { $set: { [role === 'acheteur' ? 'nonLusAcheteur' : 'nonLusVendeur']: 0 } }),
    /* La notification « nouveau message » de cette conversation n'a plus lieu d'être */
    marquerLuesParCle(userId, `message:${conversation._id}`),
  ]);

  const autre = role === 'acheteur' ? conversation.vendeurUtilisateur : conversation.acheteur;
  emettreA(autre, 'conversation:lue', { conversationId: String(conversation._id), luAt: maintenant });
  emettreA(userId, 'conversation:lue_par_moi', { conversationId: String(conversation._id) });
}

/** Total des messages non lus d'un utilisateur (acheteur et/ou vendeur). */
export async function compterNonLus(userId) {
  const id = new mongoose.Types.ObjectId(String(userId));
  const [resultat] = await Conversation.aggregate([
    { $match: { $or: [{ acheteur: id }, { vendeurUtilisateur: id }] } },
    {
      $group: {
        _id: null,
        acheteur: { $sum: { $cond: [{ $eq: ['$acheteur', id] }, '$nonLusAcheteur', 0] } },
        vendeur:  { $sum: { $cond: [{ $eq: ['$vendeurUtilisateur', id] }, '$nonLusVendeur', 0] } },
      },
    },
  ]);
  return { acheteur: resultat?.acheteur ?? 0, vendeur: resultat?.vendeur ?? 0 };
}
