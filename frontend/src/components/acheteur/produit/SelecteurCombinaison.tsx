import type { CombinaisonPublique } from '../../../types/acheteur';
import { correspond, valeurPour, type Option } from '../../../utils/combinaisons';

interface Props {
  options: Option[];
  combinaisons: CombinaisonPublique[];
  /** Valeur choisie par option (clé = nom de l'option) */
  selection: Record<string, string>;
  onChange: (nomOption: string, valeur: string | null) => void;
}

const normaliser = (s: string) => s.trim().toLowerCase();

/**
 * Choix des options d'un produit (taille, couleur…).
 * Une valeur est grisée si, avec les autres choix déjà faits, aucune
 * combinaison en stock ne la propose ; barrée si la combinaison n'existe pas.
 */
export default function SelecteurCombinaison({ options, combinaisons, selection, onChange }: Props) {
  return (
    <div className="mb-6 space-y-4">
      {options.map((option) => (
        <fieldset key={option.nom}>
          <legend className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">
            {option.nom}
            {selection[option.nom] && (
              <span className="ml-1.5 normal-case font-semibold text-[#011023]">: {selection[option.nom]}</span>
            )}
          </legend>
          <div className="flex flex-wrap gap-2">
            {option.valeurs.map((valeur) => {
              const candidates = combinaisons.filter((c) =>
                normaliser(valeurPour(c, option.nom) ?? '') === normaliser(valeur)
                && correspond(c, selection, option.nom));
              const existe     = candidates.length > 0;
              const enStock    = candidates.some((c) => c.stock > 0);
              const choisie    = selection[option.nom] === valeur;

              return (
                <button
                  key={valeur}
                  type="button"
                  aria-pressed={choisie}
                  /* Toujours cliquable : si la combinaison n'existe pas avec les autres
                     choix, la page réinitialise ces autres choix */
                  title={!existe ? 'Non proposé avec votre sélection actuelle' : !enStock ? 'Épuisé' : undefined}
                  onClick={() => onChange(option.nom, choisie ? null : valeur)}
                  className={[
                    'px-3.5 py-2 sm:px-3 sm:py-1.5 border rounded-lg text-sm font-medium transition-colors',
                    choisie
                      ? 'border-[#FC7701] bg-[#FC7701]/10 text-[#FC7701]'
                      : 'border-gray-200 text-[#011023] hover:border-[#FC7701]',
                    !existe && !choisie ? 'opacity-40 line-through' : '',
                    existe && !enStock && !choisie ? 'text-gray-400 border-dashed' : '',
                  ].join(' ')}
                >
                  {valeur}
                  {existe && !enStock && <span className="sr-only"> (épuisé)</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
