import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, ChevronRight, KeyRound, Loader2, LogOut, Mail, MailWarning, MonitorSmartphone, Store, UserRound } from 'lucide-react';
import AcheteurLayout from '../../components/acheteur/layout/AcheteurLayout';
import ChampMotDePasse from '../../components/auth/ChampMotDePasse';
import { MESSAGE_REGLE_MOT_DE_PASSE, motDePasseValide } from '../../components/auth/motDePasseUtils';
import Alert from '../../components/ui/Alert';
import { lireSession, rafraichirSession } from '../../services/auth/authService';
import { changerMotDePasse, deconnecterAutresAppareils, renvoyerVerification } from '../../services/auth/compteService';
import type { AuthUser } from '../../types/auth/auth';

type Retour = { type: 'success' | 'error'; message: string } | null;

/**
 * Paramètres et sécurité du compte (compte unique acheteur / vendeur) :
 * adresse e-mail, mot de passe, appareils connectés.
 */
export default function ParametresComptePage() {
  const [utilisateur, setUtilisateur] = useState<AuthUser | null>(lireSession);

  /* Statut de vérification à jour (peut avoir changé depuis la connexion) */
  useEffect(() => {
    rafraichirSession().then((u) => { if (u) setUtilisateur(u); });
  }, []);

  if (!utilisateur) return null;

  return (
    <AcheteurLayout>
      <div className="max-w-3xl mx-auto px-4 py-8 sm:py-10">
        <nav aria-label="Fil d'Ariane" className="flex items-center gap-1 text-xs text-gray-500 mb-3">
          <Link to="/mon-compte" className="hover:text-[#FC7701]">Mon compte</Link>
          <ChevronRight size={12} />
          <span className="text-gray-700 font-medium">Paramètres et sécurité</span>
        </nav>
        <header className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-black text-[#011023]">Paramètres et sécurité</h1>
          <p className="text-sm text-gray-500 mt-1">Protégez votre compte : il donne accès à vos achats{utilisateur.estVendeur ? ' et à votre boutique' : ''}.</p>
        </header>

        <div className="space-y-5">
          <SectionEmail utilisateur={utilisateur} />
          <SectionMotDePasse />
          <SectionAppareils />

          {/* Compte unique */}
          <section className="flex gap-4 rounded-2xl bg-[#011023] text-white p-5 sm:p-6">
            <span className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0"><UserRound size={18} /></span>
            <div className="text-sm">
              <p className="font-bold">Un seul compte, deux espaces</p>
              <p className="text-white/70 mt-1 leading-relaxed">
                Votre adresse e-mail et votre mot de passe donnent accès à vos achats
                {utilisateur.estVendeur ? ' et à votre espace vendeur' : ' et, si vous ouvrez une boutique, à votre espace vendeur'}.
                Changer votre mot de passe ici sécurise les deux.
              </p>
              {utilisateur.estVendeur ? (
                <Link to="/vendeur/tableau-de-bord" className="inline-flex items-center gap-1.5 mt-3 font-semibold text-[#FC7701] hover:underline"><Store size={14} /> Ouvrir mon espace vendeur</Link>
              ) : (
                <Link to="/devenir-vendeur" className="inline-flex items-center gap-1.5 mt-3 font-semibold text-[#FC7701] hover:underline"><Store size={14} /> Commencer à vendre sur ZANDOO</Link>
              )}
            </div>
          </section>
        </div>
      </div>
    </AcheteurLayout>
  );
}

function Section({ icone, titre, description, children }: { icone: React.ReactNode; titre: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-2xl border border-gray-100 p-5 sm:p-6">
      <header className="flex items-start gap-3 mb-5">
        <span className="w-10 h-10 rounded-xl bg-orange-50 text-[#FC7701] flex items-center justify-center shrink-0">{icone}</span>
        <div>
          <h2 className="text-base font-bold text-[#011023]">{titre}</h2>
          {description && <p className="text-sm text-gray-500 mt-0.5">{description}</p>}
        </div>
      </header>
      {children}
    </section>
  );
}

/* ── Adresse e-mail ──────────────────────────────────────────────────────── */

function SectionEmail({ utilisateur }: { utilisateur: AuthUser }) {
  const [envoi, setEnvoi]   = useState(false);
  const [retour, setRetour] = useState<Retour>(null);

  const renvoyer = async () => {
    setEnvoi(true);
    setRetour(null);
    try {
      setRetour({ type: 'success', message: await renvoyerVerification() });
    } catch (e) {
      setRetour({ type: 'error', message: e instanceof Error ? e.message : 'Envoi impossible.' });
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Section icone={<Mail size={18} />} titre="Adresse e-mail" description="Elle sert à vous connecter et à récupérer votre compte.">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-gray-50">
        <span className="text-sm font-medium text-[#011023] break-all">{utilisateur.email}</span>
        {utilisateur.emailVerifie ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full"><BadgeCheck size={14} /> Confirmée</span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full"><MailWarning size={14} /> Non confirmée</span>
        )}
      </div>

      {!utilisateur.emailVerifie && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-gray-600">Confirmez votre adresse pour sécuriser votre compte. C'est obligatoire pour ouvrir une boutique.</p>
          <button
            type="button"
            onClick={renvoyer}
            disabled={envoi}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#FC7701] hover:bg-[#e06900] disabled:opacity-70"
          >
            {envoi && <Loader2 size={15} className="animate-spin" />} Envoyer le lien de confirmation
          </button>
        </div>
      )}
      {retour && <div className="mt-4"><Alert variant={retour.type}>{retour.message}</Alert></div>}
    </Section>
  );
}

/* ── Mot de passe ────────────────────────────────────────────────────────── */

function SectionMotDePasse() {
  const [actuel, setActuel]             = useState('');
  const [nouveau, setNouveau]           = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [envoi, setEnvoi]   = useState(false);
  const [retour, setRetour] = useState<Retour>(null);

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actuel) return setRetour({ type: 'error', message: 'Saisissez votre mot de passe actuel.' });
    if (!motDePasseValide(nouveau)) return setRetour({ type: 'error', message: MESSAGE_REGLE_MOT_DE_PASSE });
    if (nouveau !== confirmation) return setRetour({ type: 'error', message: 'Les deux nouveaux mots de passe ne correspondent pas.' });

    setEnvoi(true);
    setRetour(null);
    try {
      const message = await changerMotDePasse(actuel, nouveau);
      setRetour({ type: 'success', message });
      setActuel(''); setNouveau(''); setConfirmation('');
    } catch (err) {
      setRetour({ type: 'error', message: err instanceof Error ? err.message : 'Le changement a échoué.' });
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Section icone={<KeyRound size={18} />} titre="Mot de passe" description="Un e-mail d'alerte vous est envoyé à chaque changement.">
      <form onSubmit={soumettre} noValidate className="space-y-4">
        <ChampMotDePasse id="mdp-actuel" libelle="Mot de passe actuel" valeur={actuel} onChange={setActuel} autoComplete="current-password" />
        <div className="grid sm:grid-cols-2 gap-4">
          <ChampMotDePasse id="mdp-nouveau" libelle="Nouveau mot de passe" valeur={nouveau} onChange={setNouveau} autoComplete="new-password" avecIndicateur />
          <ChampMotDePasse
            id="mdp-confirmation"
            libelle="Confirmer"
            valeur={confirmation}
            onChange={setConfirmation}
            autoComplete="new-password"
            erreur={confirmation && confirmation !== nouveau ? 'Ne correspond pas.' : undefined}
          />
        </div>

        {retour && <Alert variant={retour.type}>{retour.message}</Alert>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/mot-de-passe-oublie" className="text-xs text-gray-500 hover:text-[#FC7701]">
            Mot de passe actuel oublié, ou compte créé avec Google ?
          </Link>
          <button
            type="submit"
            disabled={envoi}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#011023] hover:bg-[#0a2540] disabled:opacity-70"
          >
            {envoi && <Loader2 size={15} className="animate-spin" />} Changer le mot de passe
          </button>
        </div>
      </form>
    </Section>
  );
}

/* ── Appareils connectés ─────────────────────────────────────────────────── */

function SectionAppareils() {
  const [confirmer, setConfirmer] = useState(false);
  const [envoi, setEnvoi]   = useState(false);
  const [retour, setRetour] = useState<Retour>(null);

  const deconnecter = async () => {
    setEnvoi(true);
    setRetour(null);
    try {
      setRetour({ type: 'success', message: await deconnecterAutresAppareils() });
      setConfirmer(false);
    } catch (e) {
      setRetour({ type: 'error', message: e instanceof Error ? e.message : 'Action impossible.' });
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Section
      icone={<MonitorSmartphone size={18} />}
      titre="Appareils connectés"
      description="Téléphone perdu, ordinateur partagé ? Déconnectez votre compte de tous les autres appareils."
    >
      {confirmer ? (
        <div className="flex flex-wrap items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-100">
          <p className="text-sm text-red-800 flex-1 min-w-[200px]">Tous vos autres appareils devront se reconnecter. Continuer ?</p>
          <button type="button" onClick={() => setConfirmer(false)} disabled={envoi} className="px-4 py-2 rounded-lg text-sm font-semibold text-gray-700 hover:bg-white">Annuler</button>
          <button type="button" onClick={deconnecter} disabled={envoi} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-70">
            {envoi && <Loader2 size={14} className="animate-spin" />} Déconnecter
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmer(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-red-600 border border-red-200 hover:bg-red-50"
        >
          <LogOut size={15} /> Se déconnecter de tous les autres appareils
        </button>
      )}
      {retour && <div className="mt-4"><Alert variant={retour.type}>{retour.message}</Alert></div>}
    </Section>
  );
}
