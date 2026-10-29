import { useState } from 'react';
import { Check, Eye, EyeOff, X } from 'lucide-react';

/** Règles alignées sur le serveur (8 caractères, majuscule, minuscule, chiffre) */
const REGLES = [
  { libelle: '8 caractères minimum', test: (v: string) => v.length >= 8 },
  { libelle: 'Une majuscule',        test: (v: string) => /[A-Z]/.test(v) },
  { libelle: 'Une minuscule',        test: (v: string) => /[a-z]/.test(v) },
  { libelle: 'Un chiffre',           test: (v: string) => /\d/.test(v) },
];

const NIVEAUX = [
  { libelle: 'Très faible', couleur: 'bg-red-500' },
  { libelle: 'Faible',      couleur: 'bg-orange-500' },
  { libelle: 'Moyen',       couleur: 'bg-amber-400' },
  { libelle: 'Bon',         couleur: 'bg-emerald-500' },
  { libelle: 'Excellent',   couleur: 'bg-emerald-600' },
];

interface Props {
  id: string;
  libelle: string;
  valeur: string;
  onChange: (valeur: string) => void;
  autoComplete: 'current-password' | 'new-password';
  /** Affiche les règles et la jauge de robustesse (nouveau mot de passe) */
  avecIndicateur?: boolean;
  erreur?: string;
}

/** Champ mot de passe avec affichage/masquage et, en option, indicateur de robustesse. */
export default function ChampMotDePasse({ id, libelle, valeur, onChange, autoComplete, avecIndicateur, erreur }: Props) {
  const [visible, setVisible] = useState(false);
  const reglesOk = REGLES.filter((r) => r.test(valeur)).length;
  /* Bonus de longueur et de caractères spéciaux au-delà du minimum requis */
  const score = Math.min(4, reglesOk - 1 + (valeur.length >= 12 ? 1 : 0) + (/[^A-Za-z0-9]/.test(valeur) ? 1 : 0));
  const niveau = NIVEAUX[Math.max(0, score)];

  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-gray-700 mb-1.5 block">{libelle}</label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={valeur}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          maxLength={128}
          aria-invalid={!!erreur}
          aria-describedby={avecIndicateur ? `${id}-regles` : undefined}
          className={`w-full px-4 py-3 pr-12 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2 transition-colors ${
            erreur ? 'border-red-300 focus:ring-red-100' : 'border-gray-200 focus:border-[#FC7701] focus:ring-[#FC7701]/15'
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700"
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      {erreur && <p className="text-xs text-red-600 mt-1.5" role="alert">{erreur}</p>}

      {avecIndicateur && valeur && (
        <div id={`${id}-regles`} className="mt-3">
          <div className="flex items-center gap-2">
            <div className="flex-1 grid grid-cols-5 gap-1" aria-hidden="true">
              {NIVEAUX.map((n, i) => (
                <span key={n.libelle} className={`h-1.5 rounded-full transition-colors ${i <= score ? niveau.couleur : 'bg-gray-200'}`} />
              ))}
            </div>
            <span className="text-xs font-semibold text-gray-600 w-20 text-right">{niveau.libelle}</span>
          </div>
          <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
            {REGLES.map((r) => {
              const ok = r.test(valeur);
              return (
                <li key={r.libelle} className={`flex items-center gap-1.5 text-xs ${ok ? 'text-emerald-700' : 'text-gray-500'}`}>
                  {ok ? <Check size={12} /> : <X size={12} />} {r.libelle}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
