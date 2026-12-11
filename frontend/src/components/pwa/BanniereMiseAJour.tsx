import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw, X } from 'lucide-react';

/** Vérifie toutes les heures si une nouvelle version a été déployée */
const INTERVALLE_VERIFICATION_MS = 60 * 60 * 1000;

/**
 * Enregistre le service worker et propose la nouvelle version quand elle est prête,
 * sans jamais recharger la page dans le dos de l'utilisateur (panier, formulaire en cours…).
 */
export default function BanniereMiseAJour() {
  const {
    needRefresh: [miseAJour, setMiseAJour],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      setInterval(() => {
        if (navigator.onLine) registration.update().catch(() => {});
      }, INTERVALLE_VERIFICATION_MS);
    },
  });

  if (!miseAJour) return null;

  return (
    <div
      className="fixed z-[95] left-4 right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] sm:left-auto sm:right-6 lg:bottom-6 sm:w-96
                 bg-white border border-gray-200 rounded-2xl shadow-2xl p-4 flex items-start gap-3"
      role="status"
    >
      <div className="shrink-0 w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
        <RefreshCw size={18} className="text-accent" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-primary">Nouvelle version disponible</p>
        <p className="text-xs text-[#74777d] mt-0.5">Mettez à jour pour profiter des dernières améliorations.</p>
        <button
          type="button" onClick={() => updateServiceWorker(true)}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-accent hover:bg-accent/90 text-white text-xs font-bold px-3.5 py-2 transition-colors cursor-pointer"
        >
          Mettre à jour
        </button>
      </div>
      <button
        type="button" onClick={() => setMiseAJour(false)} aria-label="Plus tard"
        className="p-1 rounded-lg text-gray-400 hover:text-primary hover:bg-gray-100 cursor-pointer"
      >
        <X size={16} />
      </button>
    </div>
  );
}
