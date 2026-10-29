import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, MailCheck } from 'lucide-react';
import AuthLayout from '../../components/auth/AuthLayout';
import Alert from '../../components/ui/Alert';
import Button from '../../components/ui/Button';
import { demanderReinitialisation } from '../../services/auth/compteService';

/** Demande d'un lien de réinitialisation du mot de passe. */
export default function MotDePasseOubliePage() {
  const [email, setEmail]     = useState('');
  const [envoi, setEnvoi]     = useState(false);
  const [erreur, setErreur]   = useState<string | null>(null);
  const [confirme, setConfirme] = useState<string | null>(null);

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) { setErreur('Saisissez une adresse e-mail valide.'); return; }
    setEnvoi(true);
    setErreur(null);
    try {
      setConfirme(await demanderReinitialisation(email.trim()));
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'La demande a échoué. Réessayez.');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <AuthLayout>
      <Link to="/connexion" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#74777d] hover:text-primary mb-6">
        <ArrowLeft size={14} /> Retour à la connexion
      </Link>

      {confirme ? (
        <div className="text-center">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 flex items-center justify-center mb-4"><MailCheck size={26} className="text-emerald-600" /></div>
          <h1 className="text-xl font-extrabold text-primary">Vérifiez votre boîte mail</h1>
          <p className="text-sm text-[#74777d] mt-2 leading-relaxed">{confirme}</p>
          <p className="text-xs text-[#74777d] mt-4">Le lien est valable 30 minutes. Pensez à regarder dans les courriers indésirables.</p>
          <button type="button" onClick={() => setConfirme(null)} className="mt-6 text-sm font-semibold text-accent hover:underline">
            Utiliser une autre adresse
          </button>
        </div>
      ) : (
        <form onSubmit={soumettre} noValidate className="space-y-5">
          <div>
            <h1 className="text-xl font-extrabold text-primary">Mot de passe oublié</h1>
            <p className="text-sm text-[#74777d] mt-1.5">Indiquez l'adresse de votre compte : nous vous enverrons un lien pour choisir un nouveau mot de passe.</p>
          </div>

          {erreur && <Alert variant="error">{erreur}</Alert>}

          <div>
            <label htmlFor="oubli-email" className="flex items-center gap-1.5 text-xs font-semibold text-primary uppercase tracking-wider mb-1.5">
              <Mail size={13} aria-hidden="true" /> Adresse e-mail
            </label>
            <input
              id="oubli-email"
              type="email"
              autoComplete="email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@exemple.com"
              className="w-full px-4 py-3 border border-[#c4c6cd] rounded-xl text-sm text-primary focus:outline-none focus:ring-2 focus:border-accent focus:ring-accent/20"
            />
          </div>

          <Button type="submit" isLoading={envoi} loadingText="Envoi…">Recevoir le lien</Button>
        </form>
      )}
    </AuthLayout>
  );
}
