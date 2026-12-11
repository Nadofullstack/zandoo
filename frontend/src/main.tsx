import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { GoogleOAuthProvider } from '@react-oauth/google';
import './index.css';
import App from './App.tsx';
import { demarrerQuotaHorsLigne } from './pwa/quotaHorsLigne';
import './pwa/installation'; // capte l'invitation d'installation dès le chargement

// Décompte (invisible) du temps d'utilisation hors connexion
demarrerQuotaHorsLigne();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
      <App />
    </GoogleOAuthProvider>
  </StrictMode>
);