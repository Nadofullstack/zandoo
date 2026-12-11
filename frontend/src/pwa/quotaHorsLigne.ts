import { useSyncExternalStore } from 'react';

/**
 * Quota quotidien d'utilisation hors connexion.
 *
 * - Le temps passé dans l'appli SANS réseau (onglet visible) est décompté en arrière-plan,
 *   sans rien afficher à l'utilisateur.
 * - Quota épuisé : l'appli est bloquée tant qu'internet n'est pas revenu.
 * - Recharge quotidienne : uniquement quand le serveur annonce un nouveau jour
 *   (GET /parametres/hors-ligne). Avancer l'horloge du téléphone ne recharge rien.
 */

const CLE = 'zandoo.horsLigne';
const QUOTA_DEFAUT_MIN = 120;
/** Fréquence du décompte et de la vérification du réseau */
const PAS_DECOMPTE_MS = 15_000;
const PAS_VERIFICATION_MS = 2 * 60_000;
/** Au-delà, l'écart vient d'une mise en veille : on ne le compte pas */
const ECART_MAX_MS = 2 * PAS_DECOMPTE_MS;

interface Compteur {
  /** Jour serveur (AAAA-MM-JJ) de la dernière synchronisation ; null = jamais synchronisé */
  jour: string | null;
  quotaMs: number;
  utiliseMs: number;
}

export interface EtatHorsLigne {
  /** Pas de réseau (navigateur hors ligne ou serveur injoignable) */
  horsLigne: boolean;
  /** Hors ligne ET quota du jour consommé : l'appli doit être bloquée */
  quotaEpuise: boolean;
}

const URL_CONFIG = `${import.meta.env.VITE_API_URL as string}/parametres/hors-ligne`;

function lire(): Compteur {
  try {
    const brut = JSON.parse(localStorage.getItem(CLE) ?? 'null');
    if (brut && typeof brut.utiliseMs === 'number' && typeof brut.quotaMs === 'number') return brut;
  } catch { /* valeur corrompue : on repart du défaut */ }
  return { jour: null, quotaMs: QUOTA_DEFAUT_MIN * 60_000, utiliseMs: 0 };
}

let compteur = lire();
let serveurInjoignable = false;
let etat: EtatHorsLigne = calculer();
const abonnes = new Set<() => void>();

function calculer(): EtatHorsLigne {
  const horsLigne = !navigator.onLine || serveurInjoignable;
  return { horsLigne, quotaEpuise: horsLigne && compteur.utiliseMs >= compteur.quotaMs };
}

function enregistrer() {
  try { localStorage.setItem(CLE, JSON.stringify(compteur)); } catch { /* stockage plein ou privé */ }
}

function publier() {
  const suivant = calculer();
  if (suivant.horsLigne !== etat.horsLigne || suivant.quotaEpuise !== etat.quotaEpuise) {
    etat = suivant;
    abonnes.forEach((f) => f());
  }
}

/** Interroge le serveur : confirme le réseau et recharge le quota si un nouveau jour a commencé */
async function synchroniser() {
  if (!navigator.onLine) { publier(); return; }
  try {
    const rep = await fetch(URL_CONFIG, { cache: 'no-store', credentials: 'omit' });
    if (!rep.ok) throw new Error(String(rep.status));
    const { data } = await rep.json() as { data: { quotaMinutes: number; jour: string } };
    serveurInjoignable = false;
    if (compteur.jour !== data.jour) compteur.utiliseMs = 0;
    compteur.jour = data.jour;
    compteur.quotaMs = Math.max(0, data.quotaMinutes) * 60_000;
    enregistrer();
  } catch {
    // Réseau annoncé mais rien ne passe (« lie-fi ») : on traite comme hors ligne
    serveurInjoignable = true;
  }
  publier();
}

let dernierTic = performance.now();
let derniereVerification = 0;

function tic() {
  const maintenant = performance.now();
  const ecart = maintenant - dernierTic;
  dernierTic = maintenant;
  const visible = document.visibilityState === 'visible';

  if (visible && calculer().horsLigne && ecart <= ECART_MAX_MS) {
    compteur.utiliseMs += ecart;
    enregistrer();
  }
  if (visible && navigator.onLine && maintenant - derniereVerification >= PAS_VERIFICATION_MS) {
    derniereVerification = maintenant;
    void synchroniser();
  }
  publier();
}

let demarre = false;

/** À appeler une fois au démarrage de l'application */
export function demarrerQuotaHorsLigne() {
  if (demarre) return;
  demarre = true;
  window.addEventListener('online', () => { void synchroniser(); });
  window.addEventListener('offline', () => { dernierTic = performance.now(); publier(); });
  document.addEventListener('visibilitychange', () => {
    dernierTic = performance.now(); // le temps en arrière-plan ne compte pas
    if (document.visibilityState === 'visible') void synchroniser();
  });
  // Un autre onglet de l'appli a consommé du quota : on repart de sa valeur
  window.addEventListener('storage', (e) => { if (e.key === CLE) { compteur = lire(); publier(); } });
  setInterval(tic, PAS_DECOMPTE_MS);
  derniereVerification = performance.now();
  void synchroniser();
}

/** Nouvelle vérification immédiate (bouton « Réessayer ») */
export const reverifierConnexion = () => synchroniser();

export function useHorsLigne(): EtatHorsLigne {
  return useSyncExternalStore(
    (f) => { abonnes.add(f); return () => abonnes.delete(f); },
    () => etat,
  );
}

/** Indique, hors de React, si le réseau est indisponible (actions d'écriture) */
export const estHorsLigne = () => etat.horsLigne;
