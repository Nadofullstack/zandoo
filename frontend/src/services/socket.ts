import { io, type Socket } from 'socket.io-client';
import type { EvenementsServeur } from '../types/messagerie';

/**
 * Connexion temps réel unique pour toute l'application.
 * Authentifiée par le cookie httpOnly de session (withCredentials) : aucun
 * jeton n'est manipulé en JavaScript.
 */

type ClientSocket = Socket<EvenementsServeur, { 'conversation:ecrit': (d: { conversationId: string; ecrit: boolean }) => void }>;

/** L'API est servie sous /api ; le temps réel écoute à la racine du même serveur.
 *  VITE_API_URL peut être relative (« /api ») : l'API passe alors par le proxy de
 *  l'hébergeur du front (rewrites Vercel), sur la même origine que la page. */
const URL_API = import.meta.env.VITE_API_URL as string;
const API_VIA_PROXY = URL_API.startsWith('/');
const URL_SERVEUR = new URL(URL_API, window.location.origin).origin;

let socket: ClientSocket | null = null;

export function obtenirSocket(): ClientSocket {
  if (!socket) {
    socket = io(URL_SERVEUR, {
      withCredentials: true,
      autoConnect: false,
      /* Les rewrites Vercel ne relaient pas les WebSockets : long polling HTTP seulement */
      transports: API_VIA_PROXY ? ['polling'] : ['websocket', 'polling'],
      reconnectionDelayMax: 10000,
    });
  }
  return socket;
}

export function deconnecterSocket() {
  socket?.disconnect();
}
