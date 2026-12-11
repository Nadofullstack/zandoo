import { Share, SquarePlus, MoreVertical, MonitorDown } from 'lucide-react';

/**
 * Marche à suivre quand le navigateur ne peut pas ouvrir lui-même la fenêtre
 * d'installation (iPhone / iPad, Firefox, Safari sur Mac…).
 */
export default function InstructionsInstallation({ ios }: { ios: boolean }) {
  const etapes = ios
    ? [
        { icone: Share,      texte: <>Touchez <strong>Partager</strong> dans la barre de Safari</> },
        { icone: SquarePlus, texte: <>Choisissez <strong>Sur l'écran d'accueil</strong></> },
        { icone: null,       texte: <>Validez avec <strong>Ajouter</strong> : ZANDOO apparaît avec vos applis</> },
      ]
    : [
        { icone: MoreVertical, texte: <>Ouvrez le <strong>menu</strong> de votre navigateur</> },
        { icone: MonitorDown,  texte: <>Choisissez <strong>Installer l'application</strong> ou <strong>Ajouter à l'écran d'accueil</strong></> },
        { icone: null,         texte: <>Confirmez : ZANDOO s'ouvre ensuite comme une application</> },
      ];

  return (
    <ol className="space-y-3 text-left">
      {etapes.map(({ icone: Icone, texte }, i) => (
        <li key={i} className="flex items-start gap-3">
          <span className="shrink-0 w-7 h-7 rounded-full bg-accent/15 text-accent text-xs font-black flex items-center justify-center">
            {i + 1}
          </span>
          <p className="text-sm text-primary leading-relaxed pt-0.5">
            {texte}
            {Icone && <Icone size={15} className="inline-block ml-1.5 -mt-0.5 text-[#74777d]" aria-hidden="true" />}
          </p>
        </li>
      ))}
    </ol>
  );
}
