import { useEffect, useId, useRef, useState } from 'react';
import { Search, Store, X, Loader2 } from 'lucide-react';
import type { BoutiqueResume } from '../../../types/acheteur/boutique';
import { getBoutique, getBoutiques } from '../../../services/acheteur/acheteurBoutiqueService';

interface Props {
  /** Slug (ou identifiant) de la boutique sélectionnée, '' si aucune */
  valeur: string;
  onChange: (slug: string) => void;
}

const DELAI_SAISIE_MS = 300;

/**
 * Filtre « Boutique » du catalogue : champ avec suggestions (boutiques
 * approuvées), navigation au clavier, et affichage de la boutique choisie.
 */
export default function SelecteurBoutique({ valeur, onChange }: Props) {
  const idListe = useId();
  const [saisie, setSaisie] = useState('');
  const [suggestions, setSuggestions] = useState<BoutiqueResume[]>([]);
  const [ouvert, setOuvert] = useState(false);
  const [recherche, setRecherche] = useState(false);
  const [actif, setActif] = useState(-1);
  const [nomChoisi, setNomChoisi] = useState('');
  const conteneur = useRef<HTMLDivElement>(null);

  /* Nom de la boutique sélectionnée (arrivée par un lien partagé) */
  useEffect(() => {
    if (!valeur) { setNomChoisi(''); return; }
    let annule = false;
    getBoutique(valeur)
      .then((r) => { if (!annule) setNomChoisi(r.data.boutique.nomEntreprise); })
      .catch(() => { if (!annule) setNomChoisi(valeur); });
    return () => { annule = true; };
  }, [valeur]);

  /* Suggestions, avec un court délai pour ne pas appeler l'API à chaque touche */
  useEffect(() => {
    const terme = saisie.trim();
    if (terme.length < 2) { setSuggestions([]); return; }
    let annule = false;
    setRecherche(true);
    const minuteur = setTimeout(() => {
      getBoutiques({ recherche: terme.slice(0, 80), limite: 6 })
        .then((r) => { if (!annule) { setSuggestions(r.data.boutiques); setActif(-1); } })
        .catch(() => { if (!annule) setSuggestions([]); })
        .finally(() => { if (!annule) setRecherche(false); });
    }, DELAI_SAISIE_MS);
    return () => { annule = true; clearTimeout(minuteur); };
  }, [saisie]);

  /* Fermeture au clic extérieur */
  useEffect(() => {
    const fermer = (e: MouseEvent) => {
      if (!conteneur.current?.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener('mousedown', fermer);
    return () => document.removeEventListener('mousedown', fermer);
  }, []);

  const choisir = (b: BoutiqueResume) => {
    setNomChoisi(b.nomEntreprise);
    setSaisie('');
    setSuggestions([]);
    setOuvert(false);
    onChange(b.slug || b._id);
  };

  const auClavier = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!ouvert || !suggestions.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActif((i) => (i + 1) % suggestions.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActif((i) => (i <= 0 ? suggestions.length - 1 : i - 1)); }
    else if (e.key === 'Enter' && actif >= 0) { e.preventDefault(); choisir(suggestions[actif]); }
    else if (e.key === 'Escape') setOuvert(false);
  };

  /* Boutique déjà choisie : pastille avec bouton de retrait */
  if (valeur) {
    return (
      <div className="flex items-center gap-2 bg-[#011023] text-white rounded-xl px-3 py-2 text-sm">
        <Store size={14} className="shrink-0" />
        <span className="truncate flex-1 font-medium">{nomChoisi || '…'}</span>
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Retirer le filtre boutique"
          className="shrink-0 rounded-md p-0.5 hover:bg-white/15 transition-colors"
        >
          <X size={14} />
        </button>
      </div>
    );
  }

  const afficherListe = ouvert && saisie.trim().length >= 2;

  return (
    <div ref={conteneur} className="relative">
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
        <input
          type="text"
          role="combobox"
          aria-expanded={afficherListe}
          aria-controls={idListe}
          aria-autocomplete="list"
          aria-activedescendant={actif >= 0 ? `${idListe}-${actif}` : undefined}
          placeholder="Nom de la boutique"
          value={saisie}
          maxLength={80}
          onChange={(e) => { setSaisie(e.target.value); setOuvert(true); }}
          onFocus={() => setOuvert(true)}
          onKeyDown={auClavier}
          className="w-full border border-gray-200 rounded-xl pl-8 pr-8 py-2 text-sm focus:outline-none focus:border-[#FC7701] transition-colors"
        />
        {recherche && (
          <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 animate-spin" />
        )}
      </div>

      {afficherListe && (
        <ul
          id={idListe}
          role="listbox"
          className="absolute z-20 mt-1 w-full bg-white border border-gray-100 rounded-xl shadow-lg overflow-hidden"
        >
          {!recherche && suggestions.length === 0 && (
            <li className="px-3 py-2.5 text-sm text-gray-400">Aucune boutique trouvée.</li>
          )}
          {suggestions.map((b, i) => (
            <li
              key={b._id}
              id={`${idListe}-${i}`}
              role="option"
              aria-selected={i === actif}
              onMouseDown={(e) => { e.preventDefault(); choisir(b); }}
              onMouseEnter={() => setActif(i)}
              className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer text-sm ${i === actif ? 'bg-orange-50' : ''}`}
            >
              {b.logo ? (
                <img src={b.logo} alt="" className="w-7 h-7 rounded-md object-cover shrink-0" />
              ) : (
                <span className="w-7 h-7 rounded-md bg-gray-100 flex items-center justify-center shrink-0">
                  <Store size={13} className="text-gray-400" />
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate font-medium text-[#011023]">{b.nomEntreprise}</span>
                {b.ville && <span className="block truncate text-xs text-gray-400">{b.ville}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
