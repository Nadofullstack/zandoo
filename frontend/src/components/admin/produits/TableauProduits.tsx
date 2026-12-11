import { useState } from 'react';
import { Eye, Trash2, Loader2, ShieldAlert, ShieldCheck, ImageOff } from 'lucide-react';
import type { Produit, StatutModeration } from '../../../types/admin';
import BadgeStatutProduit from './BadgeStatutProduit';
import ModalConfirmation from '../modal/ModalConfirmation';
import ModalDetailProduit from './ModalDetailProduit';
import ModalModerationProduit from './ModalModerationProduit';

interface Props {
  produits: Produit[];
  chargementAction: string | null;
  onSupprimer: (id: string) => void;
  onModerer: (id: string, statut: StatutModeration, motif: string) => Promise<void>;
}

interface EtatModalSupprimer {
  ouvert: boolean;
  produitId: string;
  nomProduit: string;
}

const MODAL_SUPPRIMER_INITIAL: EtatModalSupprimer = { ouvert: false, produitId: '', nomProduit: '' };

function formatPrix(v: number) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 }).format(v);
}

const estSuspendu = (p: Produit) => p.moderation?.statut === 'suspendu';
const nomVendeur = (p: Produit) => (typeof p.vendeur === 'object' && p.vendeur?.nomEntreprise ? p.vendeur.nomEntreprise : '—');

function Vignette({ p, taille }: { p: Produit; taille: 'sm' | 'md' }) {
  const dim = taille === 'sm' ? 'w-12 h-12' : 'w-10 h-10';
  return p.photoCouverture ? (
    <img src={p.photoCouverture} alt="" loading="lazy" className={`${dim} rounded-lg object-cover border border-gray-200 shrink-0 ${estSuspendu(p) ? 'grayscale opacity-60' : ''}`} />
  ) : (
    <div className={`${dim} rounded-lg bg-gray-100 flex items-center justify-center text-gray-300 shrink-0`}><ImageOff size={16} /></div>
  );
}

function BadgeModeration({ p }: { p: Produit }) {
  if (!estSuspendu(p)) return null;
  return (
    <span title={p.moderation?.motif} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-700 border border-red-200">
      <ShieldAlert size={11} /> Suspendu
    </span>
  );
}

export default function TableauProduits({ produits, chargementAction, onSupprimer, onModerer }: Props) {
  const [modalSupprimer, setModalSupprimer] = useState<EtatModalSupprimer>(MODAL_SUPPRIMER_INITIAL);
  const [produitDetailId, setProduitDetailId] = useState<string | null>(null);
  const [produitModere, setProduitModere] = useState<Produit | null>(null);

  const ouvrirSupprimer = (p: Produit) => setModalSupprimer({ ouvert: true, produitId: p._id, nomProduit: p.nom });
  const fermerSupprimer = () => setModalSupprimer(MODAL_SUPPRIMER_INITIAL);
  const handleConfirmerSuppression = () => {
    onSupprimer(modalSupprimer.produitId);
    fermerSupprimer();
  };

  if (produits.length === 0) {
    return <p className="text-center py-16 text-sm text-[#74777d]">Aucun produit trouvé.</p>;
  }

  /* Boutons d'action communs aux deux vues */
  const actions = (p: Produit, taille: number) =>
    chargementAction === p._id ? (
      <Loader2 size={taille} className="animate-spin text-accent" />
    ) : (
      <>
        <button onClick={() => setProduitDetailId(p._id)} title="Voir le détail" aria-label={`Voir ${p.nom}`} className="p-2 rounded-lg text-primary hover:bg-gray-100 transition-colors">
          <Eye size={taille} />
        </button>
        <button
          onClick={() => setProduitModere(p)}
          title={estSuspendu(p) ? 'Réactiver' : 'Suspendre'}
          aria-label={estSuspendu(p) ? `Réactiver ${p.nom}` : `Suspendre ${p.nom}`}
          className={`p-2 rounded-lg transition-colors ${estSuspendu(p) ? 'text-emerald-600 hover:bg-emerald-50' : 'text-amber-600 hover:bg-amber-50'}`}
        >
          {estSuspendu(p) ? <ShieldCheck size={taille} /> : <ShieldAlert size={taille} />}
        </button>
        <button onClick={() => ouvrirSupprimer(p)} title="Supprimer" aria-label={`Supprimer ${p.nom}`} className="p-2 rounded-lg text-red-500 hover:bg-red-50 transition-colors">
          <Trash2 size={taille} />
        </button>
      </>
    );

  return (
    <>
      {/* ── Mobile et tablette (< lg) : cartes ─────────────────────────────── */}
      <ul className="lg:hidden grid gap-3 md:grid-cols-2" aria-label="Liste des produits">
        {produits.map((p) => (
          <li key={p._id} className={`rounded-xl border p-3 ${estSuspendu(p) ? 'border-red-200 bg-red-50/30' : 'border-gray-200 bg-white'}`}>
            <div className="flex gap-3">
              <Vignette p={p} taille="sm" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-primary text-sm leading-snug line-clamp-2">{p.nom}</p>
                <p className="text-xs text-[#74777d] truncate mt-0.5">{nomVendeur(p)}</p>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <BadgeStatutProduit statut={p.statut} />
                  <BadgeModeration p={p} />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-gray-100">
              <div className="min-w-0">
                <span className="font-semibold text-primary text-sm">{formatPrix(p.prixPromotionnel ?? p.prix)}</span>
                <span className={`ml-2 text-xs ${p.enStock ? 'text-green-700' : 'text-red-600'}`}>{p.quantiteDisponible} en stock</span>
              </div>
              <div className="flex items-center shrink-0">{actions(p, 16)}</div>
            </div>
          </li>
        ))}
      </ul>

      {/* ── Ordinateur (>= lg) : tableau ───────────────────────────────────── */}
      <div className="hidden lg:block overflow-x-auto rounded-xl border border-gray-200">
        <table className="w-full text-sm" aria-label="Liste des produits">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              {['Produit', 'Vendeur', 'Catégorie', 'Prix', 'Stock', 'Statut', 'Actions'].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-[#74777d] uppercase tracking-wider whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {produits.map((p) => (
              <tr key={p._id} className={`transition-colors ${estSuspendu(p) ? 'bg-red-50/30 hover:bg-red-50/60' : 'hover:bg-gray-50/60'}`}>
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <Vignette p={p} taille="md" />
                    <div className="min-w-0">
                      <p className="font-semibold text-primary truncate max-w-[220px] xl:max-w-[300px]">{p.nom}</p>
                      <p className="text-xs text-[#74777d] font-mono">{p.reference}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5 text-[#74777d] text-xs whitespace-nowrap">{nomVendeur(p)}</td>
                <td className="px-4 py-3.5 text-[#74777d] text-xs whitespace-nowrap">{typeof p.categorie === 'object' ? p.categorie?.nom ?? '—' : '—'}</td>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  <p className="font-semibold text-primary">{formatPrix(p.prix)}</p>
                  {p.prixPromotionnel && <p className="text-xs text-green-600">{formatPrix(p.prixPromotionnel)}</p>}
                </td>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  <span className={`text-xs font-semibold ${p.enStock ? 'text-green-700' : 'text-red-600'}`}>
                    {p.quantiteDisponible} unité{p.quantiteDisponible !== 1 ? 's' : ''}
                  </span>
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-col items-start gap-1">
                    <BadgeStatutProduit statut={p.statut} />
                    <BadgeModeration p={p} />
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex items-center">{actions(p, 16)}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ModalDetailProduit produitId={produitDetailId} onFermer={() => setProduitDetailId(null)} onProduitSupprime={(id) => onSupprimer(id)} />

      <ModalModerationProduit
        produit={produitModere}
        onConfirmer={(motif) => onModerer(produitModere!._id, estSuspendu(produitModere!) ? 'actif' : 'suspendu', motif)}
        onFermer={() => setProduitModere(null)}
      />

      <ModalConfirmation
        ouvert={modalSupprimer.ouvert}
        titre="Supprimer ce produit ?"
        description={`Cette action est irréversible. « ${modalSupprimer.nomProduit} » sera définitivement supprimé.`}
        labelConfirmer="Supprimer"
        variante="danger"
        chargement={!!chargementAction}
        onConfirmer={handleConfirmerSuppression}
        onAnnuler={fermerSupprimer}
      />
    </>
  );
}
