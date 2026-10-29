import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CircleCheck, Loader2, MailWarning } from 'lucide-react';
import AuthLayout from '../../components/auth/AuthLayout';
import { verifierEmail } from '../../services/auth/compteService';
import { lireSession, rafraichirSession } from '../../services/auth/authService';

type Etat = { statut: 'chargement' } | { statut: 'ok'; message: string } | { statut: 'erreur'; message: string };

/** Confirmation de l'adresse e-mail depuis le lien reçu. */
export default function VerifierEmailPage() {
  const { token = '' } = useParams<{ token: string }>();
  const [etat, setEtat] = useState<Etat>({ statut: 'chargement' });
  /* Le jeton est à usage unique : une seule tentative, même si l'effet est rejoué (StrictMode) */
  const dejaTente = useRef(false);

  useEffect(() => {
    if (dejaTente.current) return;
    dejaTente.current = true;
    verifierEmail(token)
      .then(async (message) => {
        if (lireSession()) await rafraichirSession(); // met à jour le badge « vérifié » localement
        setEtat({ statut: 'ok', message });
      })
      .catch((e) => setEtat({ statut: 'erreur', message: e instanceof Error ? e.message : 'Lien invalide.' }));
  }, [token]);

  const connecte = !!lireSession();

  return (
    <AuthLayout>
      <div className="text-center">
        {etat.statut === 'chargement' && (
          <>
            <Loader2 size={30} className="mx-auto animate-spin text-accent mb-4" />
            <p className="text-sm text-[#74777d]">Confirmation de votre adresse…</p>
          </>
        )}
        {etat.statut === 'ok' && (
          <>
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 flex items-center justify-center mb-4"><CircleCheck size={26} className="text-emerald-600" /></div>
            <h1 className="text-xl font-extrabold text-primary">Adresse confirmée</h1>
            <p className="text-sm text-[#74777d] mt-2">{etat.message}</p>
            <Link to={connecte ? '/mon-compte' : '/connexion'} className="inline-block mt-6 text-sm font-semibold text-accent hover:underline">
              {connecte ? 'Aller à mon compte' : 'Se connecter'}
            </Link>
          </>
        )}
        {etat.statut === 'erreur' && (
          <>
            <div className="w-14 h-14 mx-auto rounded-full bg-orange-50 flex items-center justify-center mb-4"><MailWarning size={26} className="text-accent" /></div>
            <h1 className="text-xl font-extrabold text-primary">Lien non valide</h1>
            <p className="text-sm text-[#74777d] mt-2">{etat.message}</p>
            <Link to={connecte ? '/parametres' : '/connexion'} className="inline-block mt-6 text-sm font-semibold text-accent hover:underline">
              {connecte ? 'Recevoir un nouveau lien' : 'Se connecter pour recevoir un nouveau lien'}
            </Link>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
