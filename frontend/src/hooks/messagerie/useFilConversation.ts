import { useCallback, useEffect, useRef, useState } from 'react';
import * as service from '../../services/messagerieService';
import { useTempsReel } from '../../context/TempsReelContext';
import { lireSession } from '../../services/auth/authService';
import type { Conversation, Message, PieceLocale, ProduitMessage } from '../../types/messagerie';
import { libererApercus } from '../../components/messagerie/piecesJointes';

const DUREE_INDICATEUR_SAISIE_MS = 4000;
const INTERVALLE_SIGNAL_SAISIE_MS = 2500;

export interface NouveauMessage {
  texte?: string;
  produit?: ProduitMessage | null;
  sticker?: string | null;
  pieces?: PieceLocale[];
}

/**
 * Ajoute un message reçu du serveur (réponse HTTP ou temps réel) sans doublon :
 * remplace l'aperçu optimiste correspondant (même idClient), ou l'ignore s'il est
 * déjà présent. Les deux sources pouvant arriver dans n'importe quel ordre, la
 * fonction doit donner le même résultat dans les deux cas.
 */
function integrerMessageServeur(liste: Message[], message: Message): Message[] {
  const { idClient, ...propre } = message;
  const dejaLa = liste.some((m) => m._id === propre._id);
  const iBrouillon = idClient ? liste.findIndex((m) => m._id === idClient) : -1;

  if (dejaLa) return iBrouillon === -1 ? liste : liste.filter((_, i) => i !== iBrouillon);
  if (iBrouillon !== -1) return liste.map((m, i) => (i === iBrouillon ? propre : m));
  return [...liste, propre];
}

/**
 * Fil d'une conversation :
 *  - chargement par pages (du plus récent vers l'historique) ;
 *  - envoi optimiste (le message s'affiche immédiatement, confirmé par l'API) ;
 *  - réception temps réel, accusés de lecture, indicateur « en train d'écrire ».
 */
export function useFilConversation(conversationId: string | undefined) {
  const { socket, rafraichirCompteurs } = useTempsReel();
  const monId = lireSession()?.id;

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages]         = useState<Message[]>([]);
  const [aPlus, setAPlus]               = useState(false);
  const [chargement, setChargement]     = useState(true);
  const [chargementHistorique, setChargementHistorique] = useState(false);
  const [erreur, setErreur]             = useState<string | null>(null);
  const [interlocuteurEcrit, setInterlocuteurEcrit] = useState(false);

  const minuteurSaisie = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dernierSignalSaisie = useRef(0);

  const marquerLue = useCallback(() => {
    if (!conversationId || document.visibilityState !== 'visible') return;
    service.marquerConversationLue(conversationId).then(rafraichirCompteurs).catch(() => {});
  }, [conversationId, rafraichirCompteurs]);

  /* Chargement initial */
  useEffect(() => {
    if (!conversationId) return;
    let annule = false;
    const charger = async () => {
      setChargement(true);
      setErreur(null);
      setMessages([]);
      try {
        const [conv, page] = await Promise.all([service.getConversation(conversationId), service.getMessages(conversationId)]);
        if (annule) return;
        setConversation(conv);
        setMessages(page.messages);
        setAPlus(page.aPlus);
        if (conv.nonLus > 0) marquerLue();
      } catch (e) {
        if (!annule) setErreur(e instanceof Error ? e.message : 'Conversation introuvable.');
      } finally {
        if (!annule) setChargement(false);
      }
    };
    charger();
    return () => { annule = true; };
  }, [conversationId, marquerLue]);

  /* Temps réel */
  useEffect(() => {
    if (!conversationId) return;

    const surMessage = ({ message, conversation: conv }: { message: Message; conversation: Conversation }) => {
      if (message.conversation !== conversationId) return;
      setConversation(conv);
      setMessages((liste) => integrerMessageServeur(liste, message));
      if (message.auteur !== monId) {
        setInterlocuteurEcrit(false);
        marquerLue();
      }
    };

    const surLue = ({ conversationId: id, luAt }: { conversationId: string; luAt: string }) => {
      if (id !== conversationId) return;
      setMessages((liste) => liste.map((m) => (m.auteur === monId && !m.luAt ? { ...m, luAt } : m)));
    };

    const surEcrit = ({ conversationId: id, ecrit }: { conversationId: string; ecrit: boolean }) => {
      if (id !== conversationId) return;
      setInterlocuteurEcrit(ecrit);
      if (minuteurSaisie.current) clearTimeout(minuteurSaisie.current);
      if (ecrit) minuteurSaisie.current = setTimeout(() => setInterlocuteurEcrit(false), DUREE_INDICATEUR_SAISIE_MS);
    };

    /* Retour sur l'onglet : les messages arrivés entre-temps sont marqués lus */
    const surVisibilite = () => { if (document.visibilityState === 'visible') marquerLue(); };

    socket.on('message:nouveau', surMessage);
    socket.on('conversation:lue', surLue);
    socket.on('conversation:ecrit', surEcrit);
    document.addEventListener('visibilitychange', surVisibilite);
    return () => {
      socket.off('message:nouveau', surMessage);
      socket.off('conversation:lue', surLue);
      socket.off('conversation:ecrit', surEcrit);
      document.removeEventListener('visibilitychange', surVisibilite);
      if (minuteurSaisie.current) clearTimeout(minuteurSaisie.current);
    };
  }, [socket, conversationId, monId, marquerLue]);

  /** Charge les messages plus anciens (défilement vers le haut). */
  const chargerHistorique = useCallback(async () => {
    if (!conversationId || !aPlus || chargementHistorique || messages.length === 0) return;
    setChargementHistorique(true);
    try {
      const page = await service.getMessages(conversationId, messages[0].createdAt);
      setMessages((liste) => [...page.messages, ...liste]);
      setAPlus(page.aPlus);
    } finally {
      setChargementHistorique(false);
    }
  }, [conversationId, aPlus, chargementHistorique, messages]);

  /* Aperçus locaux (URL blob:) encore en mémoire : libérés en quittant la conversation */
  const messagesCourants = useRef<Message[]>([]);
  useEffect(() => { messagesCourants.current = messages; }, [messages]);
  useEffect(() => () => messagesCourants.current.forEach((m) => libererApercus(m.piecesLocales)), [conversationId]);

  /**
   * Envoi optimiste : affichage immédiat (avec aperçu des photos et progression),
   * puis remplacement par la version serveur.
   */
  const envoyer = useCallback(async ({ texte = '', produit = null, sticker = null, pieces = [] }: NouveauMessage) => {
    if (!conversationId || !monId || (!texte.trim() && !produit && !sticker && pieces.length === 0)) return;
    const idTemporaire = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const brouillon: Message = {
      _id: idTemporaire, conversation: conversationId, auteur: monId, roleAuteur: conversation?.monRole ?? 'acheteur',
      texte: texte.trim(), produit, pieces: [], sticker, luAt: null, createdAt: new Date().toISOString(),
      enAttente: true, piecesLocales: pieces, progression: pieces.length ? 0 : undefined,
    };
    setMessages((liste) => [...liste, brouillon]);
    socket.emit('conversation:ecrit', { conversationId, ecrit: false });

    try {
      const { message, conversation: conv } = await service.envoyerMessage(
        conversationId,
        {
          texte: texte.trim() || undefined,
          produitId: produit?._id,
          sticker: sticker ?? undefined,
          fichiers: pieces.map((p) => p.fichier),
          idClient: idTemporaire,
        },
        (fraction) => setMessages((liste) => liste.map((m) => (m._id === idTemporaire ? { ...m, progression: fraction } : m))),
      );
      setConversation(conv);
      setMessages((liste) => integrerMessageServeur(liste, { ...message, idClient: idTemporaire }));
      /* Laisse aux vraies photos le temps de s'afficher avant de libérer les aperçus */
      setTimeout(() => libererApercus(pieces), 15000);
    } catch (e) {
      /* Les fichiers sont conservés : « renvoyer » les réutilise tels quels */
      setMessages((liste) => liste.map((m) => (m._id === idTemporaire ? { ...m, enAttente: false, echec: true, progression: undefined } : m)));
      throw e;
    }
  }, [conversationId, monId, conversation?.monRole, socket]);

  /** Renvoie un message en échec (texte, produit, sticker et fichiers d'origine). */
  const renvoyer = useCallback((message: Message) => {
    setMessages((liste) => liste.filter((m) => m._id !== message._id));
    return envoyer({
      texte: message.texte,
      produit: message.produit,
      sticker: message.sticker,
      pieces: message.piecesLocales ?? [],
    }).catch(() => { /* l'échec est affiché sur le message lui-même */ });
  }, [envoyer]);

  /** Signale la saisie à l'interlocuteur (au plus toutes les 2,5 s). */
  const signalerSaisie = useCallback(() => {
    if (!conversationId) return;
    const maintenant = Date.now();
    if (maintenant - dernierSignalSaisie.current < INTERVALLE_SIGNAL_SAISIE_MS) return;
    dernierSignalSaisie.current = maintenant;
    socket.emit('conversation:ecrit', { conversationId, ecrit: true });
  }, [conversationId, socket]);

  return {
    monId, conversation, messages, aPlus, chargement, chargementHistorique, erreur, interlocuteurEcrit,
    chargerHistorique, envoyer, renvoyer, signalerSaisie,
  };
}
