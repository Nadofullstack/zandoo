import { NavLink, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { logoutUser, supprimerSession } from '../../../services/auth/authService';
import logo from '../../../assets/logo.jpg';
import { LIENS_LIVREUR } from './liensLivreur';
import BoutonInstallerApp from '../../pwa/BoutonInstallerApp';

/**
 * Navigation de l'espace livreur sur mobile et tablette (< lg) :
 * barre supérieure (identité + déconnexion) et onglets fixés en bas,
 * à portée du pouce — usage principal en tournée, téléphone à la main.
 */
export default function NavigationMobileLivreur() {
  const navigate = useNavigate();

  const seDeconnecter = () => {
    supprimerSession();
    navigate('/connexion', { replace: true });
    logoutUser().catch(() => {});
  };

  return (
    <>
      <header className="lg:hidden sticky top-0 z-30 bg-primary border-b border-white/10 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src={logo} alt="ZANDOO" className="h-8 w-8 rounded-lg object-contain" />
          <div>
            <p className="text-white font-extrabold text-sm leading-tight">ZANDOO</p>
            <p className="text-accent/80 text-xs font-medium">Livreur</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <BoutonInstallerApp variante="icone" />
          <button
            onClick={seDeconnecter}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-red-300 hover:bg-white/10"
            aria-label="Se déconnecter"
          >
            <LogOut size={17} /> <span className="hidden sm:inline">Déconnexion</span>
          </button>
        </div>
      </header>

      <nav
        aria-label="Navigation livreur"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-gray-200 shadow-[0_-4px_16px_rgba(1,16,35,0.06)] pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="grid grid-cols-4">
          {LIENS_LIVREUR.map(({ vers, court, icone: Icone, exact }) => (
            <li key={vers}>
              <NavLink
                to={vers}
                end={exact}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 py-2.5 min-h-[56px] text-[11px] font-semibold transition-colors ${
                    isActive ? 'text-accent' : 'text-[#74777d] hover:text-primary'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`flex items-center justify-center w-10 h-7 rounded-full transition-colors ${isActive ? 'bg-accent/10' : ''}`}>
                      <Icone size={19} aria-hidden="true" />
                    </span>
                    {court}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
