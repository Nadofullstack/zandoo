import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Download, LogIn, WifiOff, Zap, Smartphone, ArrowLeft } from 'lucide-react';
import logo from '../../assets/logo.jpg';
import { lancerInstallation, useInstallation } from '../../pwa/installation';
import { lireSession } from '../../services/auth/authService';
import InstructionsInstallation from './InstructionsInstallation';

const CLE_VUE = 'zandoo.bienvenueVue';

/** Liens fonctionnels (e-mails, retours de paiement) : on ne les interrompt jamais */
const ROUTES_EXCLUES = [
  /^\/livreur\/activation\//,
  /^\/reinitialiser-mot-de-passe\//,
  /^\/verifier-email\//,
  /^\/paiement\/retour\//,
  /^\/vendeur\/abonnement\/retour/,
  /^\/mot-de-passe-oublie/,
];

function doitAfficher(chemin: string, installee: boolean) {
  if (installee || lireSession()) return false;
  if (ROUTES_EXCLUES.some((r) => r.test(chemin))) return false;
  try { return localStorage.getItem(CLE_VUE) !== '1'; } catch { return false; }
}

const ATOUTS = [
  { icone: Zap,        texte: 'Ouverture instantanée' },
  { icone: WifiOff,    texte: 'Consultation sans connexion' },
  { icone: Smartphone, texte: "Sur votre écran d'accueil" },
];

/**
 * Écran de première visite : « Installer l'application » ou « Continuer vers la connexion ».
 * Affiché une seule fois par appareil, jamais dans l'application déjà installée.
 */
export default function EcranBienvenue() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { installee, installable, ios } = useInstallation();
  const [visible, setVisible] = useState(() => doitAfficher(pathname, installee));
  const [instructions, setInstructions] = useState(false);

  if (!visible || installee) return null;

  const fermer = () => {
    try { localStorage.setItem(CLE_VUE, '1'); } catch { /* navigation privée */ }
    setVisible(false);
  };

  const installer = async () => {
    if (!installable) { setInstructions(true); return; }
    const resultat = await lancerInstallation();
    if (resultat === 'indisponible') { setInstructions(true); return; }
    if (resultat === 'accepted') fermer();
  };

  const versConnexion = () => {
    fermer();
    if (pathname !== '/connexion') navigate('/connexion');
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-primary flex items-center justify-center overflow-y-auto p-4 sm:p-6"
      role="dialog" aria-modal="true" aria-labelledby="bienvenue-titre"
    >
      {/* Halos décoratifs */}
      <div className="absolute -top-32 -right-24 w-96 h-96 rounded-full bg-accent/20 blur-[110px] pointer-events-none" aria-hidden="true" />
      <div className="absolute -bottom-40 -left-24 w-[28rem] h-[28rem] rounded-full bg-blue-500/10 blur-[120px] pointer-events-none" aria-hidden="true" />

      <div className="relative w-full max-w-md bg-surface rounded-3xl shadow-2xl p-6 sm:p-8 text-center my-auto">
        {!instructions ? (
          <>
            <img src={logo} alt="" className="h-16 w-16 mx-auto rounded-2xl object-contain shadow-md mb-5" />
            <h1 id="bienvenue-titre" className="text-2xl font-extrabold text-primary">Bienvenue sur ZANDOO</h1>
            <p className="text-sm text-[#74777d] mt-2 leading-relaxed">
              Installez l'application pour une expérience plus rapide, même quand le réseau faiblit.
            </p>

            <ul className="mt-6 grid grid-cols-3 gap-2">
              {ATOUTS.map(({ icone: Icone, texte }) => (
                <li key={texte} className="rounded-2xl bg-[#f4f6fb] px-2 py-3 flex flex-col items-center gap-1.5">
                  <Icone size={18} className="text-accent" aria-hidden="true" />
                  <span className="text-[11px] font-semibold text-primary leading-tight">{texte}</span>
                </li>
              ))}
            </ul>

            <div className="mt-7 space-y-3">
              <button
                type="button" onClick={installer}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-accent hover:bg-accent/90 text-white font-bold py-3.5 transition-colors cursor-pointer"
              >
                <Download size={18} aria-hidden="true" /> Installer l'application
              </button>
              <button
                type="button" onClick={versConnexion}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-primary font-semibold py-3.5 transition-colors cursor-pointer"
              >
                <LogIn size={18} aria-hidden="true" /> Continuer vers la connexion
              </button>
            </div>
          </>
        ) : (
          <>
            <h1 id="bienvenue-titre" className="text-xl font-extrabold text-primary mb-1">Installer ZANDOO</h1>
            <p className="text-sm text-[#74777d] mb-6">
              {ios ? 'Sur iPhone et iPad, cela se fait en 3 gestes :' : 'Votre navigateur passe par son menu :'}
            </p>
            <InstructionsInstallation ios={ios} />
            <div className="mt-7 space-y-3">
              <button
                type="button" onClick={versConnexion}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-accent hover:bg-accent/90 text-white font-bold py-3.5 transition-colors cursor-pointer"
              >
                <LogIn size={18} aria-hidden="true" /> Continuer vers la connexion
              </button>
              <button
                type="button" onClick={() => setInstructions(false)}
                className="w-full flex items-center justify-center gap-1.5 text-sm font-semibold text-[#74777d] hover:text-primary py-2 cursor-pointer"
              >
                <ArrowLeft size={15} aria-hidden="true" /> Retour
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
