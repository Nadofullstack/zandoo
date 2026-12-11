import { useSyncExternalStore } from 'react';

/**
 * Installation de l'application (PWA).
 *
 * Chrome / Edge / Android déclenchent `beforeinstallprompt` : on le garde pour
 * ouvrir la fenêtre d'installation au clic sur nos boutons. iOS ne propose pas
 * cet événement : l'installation passe par « Partager → Sur l'écran d'accueil ».
 */

interface EvenementInstallation extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface EtatInstallation {
  /** L'appli tourne déjà en mode installé (écran d'accueil / fenêtre dédiée) */
  installee: boolean;
  /** Le navigateur peut ouvrir directement sa fenêtre d'installation */
  installable: boolean;
  /** iPhone / iPad : installation manuelle via le menu Partager */
  ios: boolean;
}

let evenementDiffere: EvenementInstallation | null = null;
const abonnes = new Set<() => void>();

const estStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const estIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let etat: EtatInstallation = { installee: estStandalone(), installable: false, ios: estIOS() };

function publier(partiel: Partial<EtatInstallation>) {
  etat = { ...etat, ...partiel };
  abonnes.forEach((f) => f());
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // on garde la main : la fenêtre s'ouvre depuis nos boutons
  evenementDiffere = e as EvenementInstallation;
  publier({ installable: true });
});

window.addEventListener('appinstalled', () => {
  evenementDiffere = null;
  publier({ installee: true, installable: false });
});

window.matchMedia('(display-mode: standalone)').addEventListener('change', (e) => {
  publier({ installee: e.matches });
});

/**
 * Ouvre la fenêtre d'installation du navigateur.
 * @returns 'accepted' | 'dismissed', ou 'indisponible' si le navigateur ne la propose pas
 */
export async function lancerInstallation(): Promise<'accepted' | 'dismissed' | 'indisponible'> {
  if (!evenementDiffere) return 'indisponible';
  const evt = evenementDiffere;
  evenementDiffere = null; // un événement ne peut servir qu'une fois
  publier({ installable: false });
  await evt.prompt();
  const { outcome } = await evt.userChoice;
  return outcome;
}

export function useInstallation(): EtatInstallation {
  return useSyncExternalStore(
    (f) => { abonnes.add(f); return () => abonnes.delete(f); },
    () => etat,
  );
}
