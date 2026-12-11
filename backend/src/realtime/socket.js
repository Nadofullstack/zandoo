import { Server } from 'socket.io';
import env from '../config/env.js';
import { verifierJetonSession, sessionAJour } from '../services/jetonService.js';
import User from '../models/User.js';
import Conversation from '../models/Conversation.js';

/**
 * Temps réel (Socket.IO).
 *
 *  - Authentification par le même cookie httpOnly que l'API (aucun jeton côté JS).
 *  - Chaque utilisateur rejoint la salle `user:<id>` : le serveur lui adresse
 *    messages, accusés de lecture et notifications via emettreA().
 *  - Événements client → serveur : `conversation:ecrit` (indicateur de saisie).
 *
 * Pour plusieurs instances, brancher l'adaptateur Redis (@socket.io/redis-adapter).
 */

let io = null;

const salleUtilisateur = (userId) => `user:${userId}`;

/** Extrait un cookie de l'en-tête brut (évite une dépendance pour un seul usage) */
const lireCookie = (entete = '', nom) => {
  const paire = entete.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${nom}=`));
  return paire ? decodeURIComponent(paire.slice(nom.length + 1)) : null;
};

export function initialiserTempsReel(serveurHttp) {
  io = new Server(serveurHttp, {
    cors: { origin: env.server.clientUrl || 'http://localhost:5173', credentials: true },
    /* Les clients mobiles en 3G basculent souvent : tolérance plus large que le défaut */
    pingInterval: 25000,
    pingTimeout: 30000,
  });

  /* Authentification à la connexion du socket */
  io.use(async (socket, next) => {
    try {
      const jeton = lireCookie(socket.handshake.headers.cookie, 'token');
      if (!jeton) return next(new Error('non_authentifie'));

      const payload = verifierJetonSession(jeton);
      const user = await User.findById(payload.id).select('_id isActive versionSession +mustChangePassword').lean();
      if (!user || !user.isActive || user.mustChangePassword || !sessionAJour(payload, user)) {
        return next(new Error('non_authentifie'));
      }

      socket.data.userId = String(user._id);
      return next();
    } catch {
      return next(new Error('non_authentifie'));
    }
  });

  io.on('connection', (socket) => {
    const { userId } = socket.data;
    socket.join(salleUtilisateur(userId));

    /* « En train d'écrire » : relayé à l'autre participant uniquement.
       - le destinataire est mémorisé 1 min par conversation (pas une lecture en base à chaque frappe) ;
       - au plus 20 événements par tranche de 10 s et par connexion (au-delà : ignorés). */
    const destinataires = new Map(); // conversationId → { autre, expire }
    let fenetre = { debut: Date.now(), nombre: 0 };

    socket.on('conversation:ecrit', async (donnees) => {
      try {
        const { conversationId, ecrit } = donnees ?? {};
        if (typeof conversationId !== 'string' || !/^[a-f0-9]{24}$/i.test(conversationId)) return;

        const maintenant = Date.now();
        if (maintenant - fenetre.debut > 10_000) fenetre = { debut: maintenant, nombre: 0 };
        if (++fenetre.nombre > 20) return;

        let cache = destinataires.get(conversationId);
        if (!cache || cache.expire < maintenant) {
          const conversation = await Conversation.findById(conversationId).select('acheteur vendeurUtilisateur');
          const role = conversation?.roleDe(userId);
          cache = {
            autre: role ? (role === 'acheteur' ? conversation.vendeurUtilisateur : conversation.acheteur) : null,
            expire: maintenant + 60_000,
          };
          if (destinataires.size >= 50) destinataires.clear();
          destinataires.set(conversationId, cache);
        }
        if (!cache.autre) return;
        io.to(salleUtilisateur(cache.autre)).emit('conversation:ecrit', { conversationId, ecrit: !!ecrit });
      } catch {
        /* identifiant invalide : ignoré */
      }
    });
  });

  return io;
}

/** Envoie un événement à toutes les connexions d'un utilisateur (no-op si le temps réel est inactif). */
export function emettreA(userId, evenement, donnees) {
  if (io && userId) io.to(salleUtilisateur(String(userId))).emit(evenement, donnees);
}

/**
 * L'utilisateur a-t-il au moins une connexion temps réel ouverte (onglet, appli) ?
 * Sert à n'envoyer un e-mail que s'il n'est pas déjà devant ZANDOO.
 * (Avec plusieurs instances + adaptateur Redis, utiliser io.in(salle).fetchSockets().)
 */
export function estEnLigne(userId) {
  if (!io || !userId) return false;
  return (io.sockets.adapter.rooms.get(salleUtilisateur(String(userId)))?.size ?? 0) > 0;
}

/**
 * Ferme toutes les connexions temps réel d'un utilisateur (après révocation de ses sessions).
 * Les clients se reconnectent automatiquement : seul celui qui détient le nouveau cookie est accepté.
 */
export function deconnecterSocketsUtilisateur(userId) {
  if (io && userId) io.in(salleUtilisateur(String(userId))).disconnectSockets(true);
}
