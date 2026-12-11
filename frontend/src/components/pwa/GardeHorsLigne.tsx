import { useState } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import logo from '../../assets/logo.jpg';
import { reverifierConnexion, useHorsLigne } from '../../pwa/quotaHorsLigne';

/**
 * Mode hors connexion :
 * - un bandeau discret indique que l'appli fonctionne en consultation seule ;
 * - quota du jour épuisé : écran bloquant jusqu'au retour d'internet.
 * Le temps restant n'est jamais affiché (décompte en arrière-plan).
 */
export default function GardeHorsLigne() {
  const { horsLigne, quotaEpuise } = useHorsLigne();
  const [verification, setVerification] = useState(false);

  const reessayer = async () => {
    setVerification(true);
    await reverifierConnexion();
    setVerification(false);
  };

  if (quotaEpuise) {
    return (
      <div
        className="fixed inset-0 z-[110] bg-primary flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        role="alertdialog" aria-modal="true" aria-labelledby="hors-ligne-titre" aria-describedby="hors-ligne-texte"
      >
        <div className="absolute -top-32 -right-24 w-96 h-96 rounded-full bg-accent/20 blur-[110px] pointer-events-none" aria-hidden="true" />
        <div className="relative w-full max-w-md bg-surface rounded-3xl shadow-2xl p-6 sm:p-8 text-center my-auto">
          <img src={logo} alt="" className="h-12 w-12 mx-auto rounded-xl object-contain mb-5" />
          <div className="w-16 h-16 mx-auto rounded-full bg-accent/10 flex items-center justify-center mb-4">
            <WifiOff size={28} className="text-accent" aria-hidden="true" />
          </div>
          <h1 id="hors-ligne-titre" className="text-xl sm:text-2xl font-extrabold text-primary">Connexion requise</h1>
          <p id="hors-ligne-texte" className="text-sm text-[#74777d] mt-2 leading-relaxed">
            Vous avez utilisé tout votre temps de consultation hors connexion pour aujourd'hui.
            Activez vos données mobiles ou le Wi-Fi pour continuer à utiliser ZANDOO.
          </p>
          <button
            type="button" onClick={reessayer} disabled={verification}
            className="mt-7 w-full flex items-center justify-center gap-2 rounded-xl bg-accent hover:bg-accent/90 disabled:opacity-70 text-white font-bold py-3.5 transition-colors cursor-pointer"
          >
            <RefreshCw size={18} className={verification ? 'animate-spin' : ''} aria-hidden="true" />
            {verification ? 'Vérification…' : "J'ai activé internet"}
          </button>
        </div>
      </div>
    );
  }

  if (!horsLigne) return null;

  return (
    <div
      className="fixed top-[calc(4.75rem+env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[90] max-w-[calc(100%-2rem)]
                 flex items-center gap-2 rounded-full bg-primary/95 backdrop-blur text-white text-xs font-semibold
                 pl-3.5 pr-4 py-2 shadow-lg pointer-events-none lg:top-4"
      role="status"
    >
      <WifiOff size={14} className="text-accent shrink-0" aria-hidden="true" />
      <span className="truncate">Hors connexion · consultation seule</span>
    </div>
  );
}
