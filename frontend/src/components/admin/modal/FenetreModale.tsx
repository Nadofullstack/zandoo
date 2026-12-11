import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

interface Props {
  ouvert: boolean;
  /** Demande de fermeture (Échap, clic sur le fond, bouton ×) — peut être refusée par le parent */
  onFermer: () => void;
  titre: ReactNode;
  sousTitre?: ReactNode;
  /** Élément à gauche du titre (icône, pastille) */
  icone?: ReactNode;
  /** Contenu à droite du titre, avant le bouton de fermeture */
  enTeteDroite?: ReactNode;
  /** Pied fixe (boutons d'action) */
  pied?: ReactNode;
  taille?: 'md' | 'lg' | 'xl';
  /** Désactive la fermeture par Échap / fond (ex. enregistrement en cours) */
  verrouille?: boolean;
  children: ReactNode;
}

const LARGEURS = { md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-6xl' };

/**
 * Fenêtre modale de l'espace admin : plein écran sur mobile, centrée ailleurs.
 * En-tête et pied fixes, corps défilant ; Échap et clic sur le fond ferment ;
 * le défilement de la page est bloqué et le focus rendu à la fermeture.
 */
export default function FenetreModale({
  ouvert, onFermer, titre, sousTitre, icone, enTeteDroite, pied, taille = 'md', verrouille = false, children,
}: Props) {
  const idTitre = useId();
  const boite = useRef<HTMLDivElement>(null);
  const fermer = useRef(onFermer);
  useEffect(() => { fermer.current = onFermer; }, [onFermer]);

  useEffect(() => {
    if (!ouvert) return;
    const precedent = document.activeElement as HTMLElement | null;
    const ancienDefilement = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    /* Focus sur le premier champ, sinon sur la fenêtre */
    requestAnimationFrame(() => {
      const champ = boite.current?.querySelector<HTMLElement>('input:not([type=hidden]):not([disabled]), textarea, select');
      (champ ?? boite.current)?.focus();
    });
    return () => {
      document.body.style.overflow = ancienDefilement;
      precedent?.focus?.();
    };
  }, [ouvert]);

  useEffect(() => {
    if (!ouvert || verrouille) return;
    const surTouche = (e: KeyboardEvent) => {
      /* Échap d'un sous-élément ouvert (liste, sélecteur) : il le gère lui-même */
      if (e.key === 'Escape' && !e.defaultPrevented) fermer.current();
    };
    document.addEventListener('keydown', surTouche);
    return () => document.removeEventListener('keydown', surTouche);
  }, [ouvert, verrouille]);

  return createPortal(
    <AnimatePresence>
      {ouvert && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-primary/60 backdrop-blur-sm sm:p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget && !verrouille) onFermer(); }}
        >
          <motion.div
            ref={boite}
            role="dialog"
            aria-modal="true"
            aria-labelledby={idTitre}
            tabIndex={-1}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className={`w-full ${LARGEURS[taille]} h-[100dvh] sm:h-auto sm:max-h-[92dvh] bg-white sm:rounded-2xl shadow-2xl flex flex-col outline-none`}
          >
            <header className="flex items-center gap-3 px-4 sm:px-6 py-3.5 border-b border-gray-100 shrink-0">
              {icone}
              <div className="min-w-0 flex-1">
                <h2 id={idTitre} className="text-base sm:text-lg font-extrabold text-primary truncate">{titre}</h2>
                {sousTitre && <p className="text-xs text-[#74777d] truncate">{sousTitre}</p>}
              </div>
              {enTeteDroite}
              <button
                type="button"
                onClick={onFermer}
                disabled={verrouille}
                aria-label="Fermer"
                className="p-2 -mr-1 rounded-xl text-gray-400 hover:text-primary hover:bg-gray-100 transition-colors cursor-pointer disabled:opacity-40"
              >
                <X size={19} />
              </button>
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">{children}</div>

            {pied && (
              <footer className="shrink-0 border-t border-gray-100 px-4 sm:px-6 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3 bg-white sm:rounded-b-2xl">
                {pied}
              </footer>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
