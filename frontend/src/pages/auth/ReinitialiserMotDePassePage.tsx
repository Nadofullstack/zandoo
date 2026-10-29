import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CircleCheck, KeyRound } from 'lucide-react';
import AuthLayout from '../../components/auth/AuthLayout';
import ChampMotDePasse from '../../components/auth/ChampMotDePasse';
import { MESSAGE_REGLE_MOT_DE_PASSE, motDePasseValide } from '../../components/auth/motDePasseUtils';
import Alert from '../../components/ui/Alert';
import Button from '../../components/ui/Button';
import { reinitialiserMotDePasse } from '../../services/auth/compteService';
import { supprimerSession } from '../../services/auth/authService';

/** Choix d'un nouveau mot de passe depuis le lien reçu par e-mail. */
export default function ReinitialiserMotDePassePage() {
  const { token = '' } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [motDePasse, setMotDePasse]     = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [envoi, setEnvoi]   = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);

  const lienInvalide = !/^[a-f0-9]{64}$/.test(token);

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motDePasseValide(motDePasse)) { setErreur(MESSAGE_REGLE_MOT_DE_PASSE); return; }
    if (motDePasse !== confirmation) { setErreur('Les deux mots de passe ne correspondent pas.'); return; }

    setEnvoi(true);
    setErreur(null);
    try {
      const message = await reinitialiserMotDePasse(token, motDePasse);
      /* Toutes les sessions ont été révoquées côté serveur : on repart d'une session vierge */
      supprimerSession();
      setSucces(message);
      setTimeout(() => navigate('/connexion', { replace: true }), 2500);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'La réinitialisation a échoué.');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <AuthLayout>
      {succes ? (
        <div className="text-center">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 flex items-center justify-center mb-4"><CircleCheck size={26} className="text-emerald-600" /></div>
          <h1 className="text-xl font-extrabold text-primary">Mot de passe modifié</h1>
          <p className="text-sm text-[#74777d] mt-2">{succes}</p>
          <Link to="/connexion" className="inline-block mt-6 text-sm font-semibold text-accent hover:underline">Se connecter</Link>
        </div>
      ) : lienInvalide ? (
        <div className="text-center">
          <h1 className="text-xl font-extrabold text-primary">Lien invalide</h1>
          <p className="text-sm text-[#74777d] mt-2">Ce lien de réinitialisation est incomplet ou incorrect.</p>
          <Link to="/mot-de-passe-oublie" className="inline-block mt-6 text-sm font-semibold text-accent hover:underline">Faire une nouvelle demande</Link>
        </div>
      ) : (
        <form onSubmit={soumettre} noValidate className="space-y-5">
          <div>
            <div className="w-11 h-11 rounded-xl bg-orange-50 text-accent flex items-center justify-center mb-3"><KeyRound size={20} /></div>
            <h1 className="text-xl font-extrabold text-primary">Nouveau mot de passe</h1>
            <p className="text-sm text-[#74777d] mt-1.5">Choisissez un mot de passe que vous n'utilisez sur aucun autre site.</p>
          </div>

          {erreur && (
            <Alert variant="error">
              {erreur}{' '}
              {/expiré|utilisé/.test(erreur) && <Link to="/mot-de-passe-oublie" className="font-semibold underline">Nouvelle demande</Link>}
            </Alert>
          )}

          <ChampMotDePasse id="nouveau-mdp" libelle="Nouveau mot de passe" valeur={motDePasse} onChange={setMotDePasse} autoComplete="new-password" avecIndicateur />
          <ChampMotDePasse
            id="confirmation-mdp"
            libelle="Confirmer le mot de passe"
            valeur={confirmation}
            onChange={setConfirmation}
            autoComplete="new-password"
            erreur={confirmation && confirmation !== motDePasse ? 'Les mots de passe ne correspondent pas.' : undefined}
          />

          <Button type="submit" isLoading={envoi} loadingText="Enregistrement…">Enregistrer le mot de passe</Button>
          <p className="text-xs text-[#74777d] text-center">Par sécurité, vous serez déconnecté de tous vos appareils.</p>
        </form>
      )}
    </AuthLayout>
  );
}
