import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { lancerInstallation, useInstallation } from '../../pwa/installation';
import InstructionsInstallation from './InstructionsInstallation';

interface Props {
  /** 'sombre' : menus sur fond bleu (barre du site, sidebars) ; 'clair' : fond blanc */
  theme?: 'sombre' | 'clair';
  /** 'icone' : bouton compact pour les barres supérieures mobiles */
  variante?: 'menu' | 'icone';
  className?: string;
}

/**
 * « Installer l'application » dans les menus. Masqué une fois l'appli installée.
 * Sans fenêtre native (iPhone, Firefox…) : ouvre la marche à suivre.
 */
export default function BoutonInstallerApp({ theme = 'sombre', variante = 'menu', className = '' }: Props) {
  const { installee, installable, ios } = useInstallation();
  const [aide, setAide] = useState(false);

  if (installee) return null;

  const cliquer = async () => {
    const resultat = installable ? await lancerInstallation() : 'indisponible';
    if (resultat === 'indisponible') setAide(true);
  };

  const styles = theme === 'sombre'
    ? 'text-white/80 hover:bg-white/10 hover:text-white'
    : 'text-primary hover:bg-gray-100';

  return (
    <>
      {variante === 'icone' ? (
        <button
          type="button" onClick={cliquer} aria-label="Installer l'application" title="Installer l'application"
          className={`cursor-pointer p-2 rounded-lg transition-colors ${styles} ${className}`}
        >
          <Download size={18} className="text-accent" aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button" onClick={cliquer}
          className={`w-full cursor-pointer flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${styles} ${className}`}
        >
          <Download size={16} className="text-accent" aria-hidden="true" />
          Installer l'application
        </button>
      )}

      {aide && (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-primary/60 backdrop-blur-sm"
          role="dialog" aria-modal="true" aria-labelledby="aide-installation-titre"
          onClick={(e) => { if (e.target === e.currentTarget) setAide(false); }}
        >
          <div className="w-full sm:max-w-md bg-surface rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h2 id="aide-installation-titre" className="text-lg font-extrabold text-primary">Installer ZANDOO</h2>
              <button type="button" onClick={() => setAide(false)} aria-label="Fermer"
                className="p-1.5 rounded-lg text-gray-400 hover:text-primary hover:bg-gray-100 cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <InstructionsInstallation ios={ios} />
          </div>
        </div>
      )}
    </>
  );
}
