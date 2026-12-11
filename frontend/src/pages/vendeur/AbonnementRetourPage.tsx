import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react';
import DispositionVendeur from '../../components/vendeur/layout/DispositionVendeur';
import { verifierPaiementAbonnement } from '../../services/vendeur/vendeurAbonnementService';

type Etat = 'verification' | 'paye' | 'en_attente' | 'echec' | 'erreur';

/**
 * Retour depuis FedaPay après le paiement d'un abonnement : /vendeur/abonnement/retour?id=…&status=…
 * Le « status » de l'URL est ignoré : le serveur relit le statut réel auprès de FedaPay.
 */
export default function AbonnementRetourPage() {
  const [recherche] = useSearchParams();
  const transactionId = recherche.get('id');
  const [etat, setEtat] = useState<Etat>(transactionId ? 'verification' : 'erreur');
  const [message, setMessage] = useState(transactionId ? '' : 'Référence de paiement manquante.');
  const [fin, setFin] = useState<string | null>(null);

  const verifier = useCallback(async () => {
    if (!transactionId) return;
    try {
      const r = await verifierPaiementAbonnement(transactionId);
      if (r.paye) { setFin(r.paiement.periode?.fin ?? null); return setEtat('paye'); }
      if (r.statut === 'pending') return setEtat('en_attente');
      setEtat('echec');
      setMessage(r.statut === 'montant_incorrect'
        ? 'Le montant reçu ne correspond pas à la formule choisie. Notre équipe va vérifier.'
        : 'Le paiement n\'a pas abouti (refusé, annulé ou expiré). Aucun montant n\'a été débité.');
    } catch (e) {
      setEtat('erreur');
      setMessage(e instanceof Error ? e.message : 'Impossible de vérifier le paiement.');
    }
  }, [transactionId]);

  useEffect(() => {
    if (!transactionId) return;
    let annule = false;
    /* Premier contrôle différé d'un tick : aucun setState synchrone dans l'effet */
    const t = setTimeout(() => { if (!annule) verifier(); }, 0);
    return () => { annule = true; clearTimeout(t); };
  }, [transactionId, verifier]);

  /* Paiement en cours de validation (Mobile Money) : nouvelle vérification toutes les 5 s, 12 fois max */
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

  const contenu = {
    verification: { icone: <Loader2 size={48} className="animate-spin text-accent" />, titre: 'Vérification du paiement…', texte: 'Merci de patienter quelques secondes.' },
    paye:         { icone: <CheckCircle2 size={48} className="text-emerald-500" />, titre: 'Abonnement activé 🎉', texte: fin ? `Votre formule est active jusqu'au ${new Date(fin).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'Votre formule est active.' },
    en_attente:   { icone: <Clock size={48} className="text-amber-500" />, titre: 'Paiement en cours de validation', texte: 'Validez le paiement sur votre téléphone si ce n\'est pas encore fait. Cette page se met à jour automatiquement.' },
    echec:        { icone: <XCircle size={48} className="text-red-500" />, titre: 'Paiement non abouti', texte: message },
    erreur:       { icone: <XCircle size={48} className="text-red-500" />, titre: 'Vérification impossible', texte: message },
  }[etat];

  return (
    <DispositionVendeur>
      <div className="max-w-md mx-auto py-16 text-center">
        <div className="flex justify-center mb-5">{contenu.icone}</div>
        <h1 className="text-xl font-black text-primary mb-2">{contenu.titre}</h1>
        <p className="text-sm text-[#74777d] mb-8">{contenu.texte}</p>
        <Link to="/vendeur/abonnement" className="inline-flex px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold">
          Retour à mon abonnement
        </Link>
      </div>
    </DispositionVendeur>
  );
}
