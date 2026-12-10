import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, Loader2, RefreshCw, XCircle } from 'lucide-react';
import AcheteurLayout from '../../components/acheteur/layout/AcheteurLayout';
import { relancerPaiement, verifierPaiement } from '../../services/acheteur/acheteurCheckoutService';

type Etat = 'verification' | 'payee' | 'en_attente' | 'echec' | 'erreur';

/**
 * Retour depuis la page de paiement FedaPay : /paiement/retour/:groupe?id=…&status=…
 *
 * Le « status » de l'URL n'est jamais utilisé : le serveur relit le statut réel
 * auprès de FedaPay. Paiement encore en cours → nouvelle vérification quelques
 * secondes plus tard (le webhook peut arriver juste après le retour).
 */
export default function PaiementRetourPage() {
  const { groupe = '' } = useParams<{ groupe: string }>();
  const [recherche] = useSearchParams();
  const transactionId = recherche.get('id');

  const [etat, setEtat] = useState<Etat>('verification');
  const [message, setMessage] = useState('');
  const [relance, setRelance] = useState(false);

  const verifier = useCallback(async () => {
    try {
      const r = await verifierPaiement(groupe, transactionId);
      if (r.payee) return setEtat('payee');
      if (r.statut === 'pending') return setEtat('en_attente');
      setEtat('echec');
      setMessage(r.statut === 'non_demarre'
        ? "Votre commande est enregistrée, mais la page de paiement n'a pas pu s'ouvrir. Réessayez."
        : r.statut === 'expired'
        ? 'Le délai de paiement est dépassé.'
        : r.statut === 'montant_incorrect'
          ? "Le montant reçu ne correspond pas à votre commande. Notre équipe va vérifier : contactez-nous si besoin."
          : "Le paiement n'a pas abouti (refusé ou annulé). Aucun montant n'a été débité.");
    } catch (e) {
      setEtat('erreur');
      setMessage(e instanceof Error ? e.message : 'Impossible de vérifier le paiement.');
    }
  }, [groupe, transactionId]);

  useEffect(() => { verifier(); }, [verifier]);

  /* Paiement en cours de validation : nouvelle vérification toutes les 5 s (12 fois max) */
  useEffect(() => {
    if (etat !== 'en_attente') return;
    let essais = 0;
    const minuteur = setInterval(() => {
      essais += 1;
      if (essais > 12) return clearInterval(minuteur);
      verifier();
    }, 5000);
    return () => clearInterval(minuteur);
  }, [etat, verifier]);

  const payer = async () => {
    setRelance(true);
    try {
      window.location.href = await relancerPaiement(groupe);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Impossible de relancer le paiement.');
      setRelance(false);
    }
  };

  const contenu = {
    verification: { icone: <Loader2 size={48} className="animate-spin text-[#FC7701]" />, titre: 'Vérification du paiement…', texte: 'Merci de patienter quelques secondes.' },
    payee:        { icone: <CheckCircle2 size={48} className="text-emerald-500" />, titre: 'Paiement confirmé 🎉', texte: 'Votre commande a été transmise aux boutiques. Vous recevrez un e-mail de confirmation.' },
    en_attente:   { icone: <Clock size={48} className="text-amber-500" />, titre: 'Paiement en cours de validation', texte: "Validez le paiement sur votre téléphone si ce n'est pas encore fait. Cette page se met à jour automatiquement." },
    echec:        { icone: <XCircle size={48} className="text-red-500" />, titre: 'Paiement non abouti', texte: message },
    erreur:       { icone: <XCircle size={48} className="text-red-500" />, titre: 'Vérification impossible', texte: message },
  }[etat];

  return (
    <AcheteurLayout>
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <div className="flex justify-center mb-5">{contenu.icone}</div>
        <h1 className="text-xl font-black text-[#011023] mb-2">{contenu.titre}</h1>
        <p className="text-sm text-gray-500 mb-8">{contenu.texte}</p>

        <div className="flex flex-col gap-3">
          {(etat === 'echec' || etat === 'en_attente') && (
            <button
              onClick={payer}
              disabled={relance}
              className="py-3.5 rounded-xl text-white font-bold text-sm bg-[#FC7701] hover:bg-[#e06900] transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {relance ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
              {etat === 'echec' ? 'Réessayer le paiement' : 'Ouvrir à nouveau la page de paiement'}
            </button>
          )}
          {etat === 'erreur' && (
            <button onClick={() => { setEtat('verification'); verifier(); }} className="py-3.5 rounded-xl border-2 border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50">
              Vérifier à nouveau
            </button>
          )}
          <Link to="/mes-commandes" className="py-3.5 rounded-xl border-2 border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50">
            Voir mes commandes
          </Link>
        </div>
      </div>
    </AcheteurLayout>
  );
}
