import { Plus, AlertTriangle } from 'lucide-react';
import VarianteEditor from './VarianteEditor';
import TableauCombinaisons, { type CombinaisonForm } from './TableauCombinaisons';
import type { VarianteProduit } from '../../../types/admin';
import { MAX_COMBINAISONS, nombreCombinaisons } from '../../../utils/combinaisons';

interface Props {
  variantes: VarianteProduit[];
  combinaisons: CombinaisonForm[];
  prixProduit: string;
  erreursCombinaisons: Record<number, string>;
  erreurGlobale?: string;
  onAjouter: () => void;
  onNomChange: (index: number, nom: string) => void;
  onAjouterValeur: (index: number, valeur: string) => void;
  onSupprimerValeur: (indexVariante: number, indexValeur: number) => void;
  onSupprimer: (index: number) => void;
  onModifierCombinaison: (index: number, champ: keyof CombinaisonForm, valeur: string | boolean) => void;
  onAppliquerATous: (champ: 'stock' | 'prix', valeur: string) => void;
  /** Génère les combinaisons d'un produit qui a des options mais aucune combinaison */
  onGenerer: () => void;
  onPhoto: (index: number, fichier: File | null) => void;
  onPhotoPourValeur: (index: number) => void;
}

/** Nombre maximum d'options par produit (même limite que le serveur) */
const MAX_OPTIONS = 5;

export default function OngletVariantes({
  variantes, combinaisons, prixProduit, erreursCombinaisons, erreurGlobale,
  onAjouter, onNomChange, onAjouterValeur, onSupprimerValeur, onSupprimer,
  onModifierCombinaison, onAppliquerATous, onGenerer, onPhoto, onPhotoPourValeur,
}: Props) {
  const nombre = nombreCombinaisons(variantes);
  const tropDeCombinaisons = nombre > MAX_COMBINAISONS;

  return (
    <div className="space-y-4">
      <p className="text-xs text-[#74777d] bg-blue-50 border border-blue-100 rounded-xl p-3">
        💡 Ajoutez des options comme la <strong>Taille</strong> (S, M, L) ou la <strong>Couleur</strong> (Rouge, Bleu).
        Chaque combinaison (ex. Rouge / M) aura son propre stock, et un prix différent si besoin.
      </p>

      {variantes.map((variante, i) => (
        <VarianteEditor
          key={i} index={i} variante={variante}
          onNomChange={(nom) => onNomChange(i, nom)}
          onAjouterValeur={(v) => onAjouterValeur(i, v)}
          onSupprimerValeur={(iv) => onSupprimerValeur(i, iv)}
          onSupprimer={() => onSupprimer(i)}
        />
      ))}

      {variantes.length < MAX_OPTIONS && (
        <button type="button" onClick={onAjouter}
          className="w-full flex items-center justify-center gap-2 py-3 border-2 border-dashed
                     border-gray-300 rounded-xl text-sm font-semibold text-gray-500
                     hover:border-accent hover:text-accent transition-colors">
          <Plus size={16} aria-hidden /> Ajouter une option
        </button>
      )}

      {erreurGlobale && (
        <p role="alert" className="flex items-center gap-1.5 text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl p-3">
          <AlertTriangle size={13} aria-hidden /> {erreurGlobale}
        </p>
      )}

      {/* Ancien produit : options sans combinaisons → proposer de les générer */}
      {!tropDeCombinaisons && nombre > 0 && combinaisons.length === 0 && (
        <button type="button" onClick={onGenerer}
          className="w-full py-3 rounded-xl bg-orange-50 border border-orange-200 text-sm font-semibold text-accent hover:bg-orange-100 transition-colors">
          Gérer le stock par combinaison ({nombre})
        </button>
      )}

      {tropDeCombinaisons ? (
        <p role="alert" className="flex items-center gap-1.5 text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl p-3">
          <AlertTriangle size={13} aria-hidden />
          Ces options donnent {nombre} combinaisons : {MAX_COMBINAISONS} maximum. Retirez des valeurs.
        </p>
      ) : combinaisons.length > 0 && (
        <TableauCombinaisons
          combinaisons={combinaisons}
          prixProduit={prixProduit}
          erreurs={erreursCombinaisons}
          onModifier={onModifierCombinaison}
          onAppliquerATous={onAppliquerATous}
          onPhoto={onPhoto}
          onPhotoPourValeur={onPhotoPourValeur}
        />
      )}
    </div>
  );
}
