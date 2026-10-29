import { useEffect, useState } from 'react';
import { Search, Loader2, Package, Store, X, CheckCircle2 } from 'lucide-react';
import { getProduits } from '../../../services/admin/adminProduitService';
import { getVendeurs } from '../../../services/admin/adminVendeurService';

/** Produit ou boutique choisi comme cible d'une campagne */
export interface CiblePublicite {
  _id: string;
  titre: string;
  sousTitre?: string;
  image?: string | null;
  /** Raison pour laquelle la cible ne peut pas être choisie */
  indisponible?: string;
}

interface Props {
  nature: 'produit' | 'vendeur';
  valeur: CiblePublicite | null;
  onChange: (cible: CiblePublicite | null) => void;
  erreur?: string;
}

const DELAI_RECHERCHE_MS = 300;

async function rechercher(nature: Props['nature'], terme: string): Promise<CiblePublicite[]> {
  if (nature === 'produit') {
    const rep = await getProduits({ recherche: terme || undefined, limite: 8 });
    return rep.data.produits.map((p) => ({
      _id: p._id,
      titre: p.nom,
      sousTitre: [p.reference, p.vendeur?.nomEntreprise].filter(Boolean).join(' · '),
      image: p.photoCouverture,
      indisponible: p.moderation?.statut === 'suspendu' ? 'Suspendu' : undefined,
    }));
  }
  const rep = await getVendeurs({ recherche: terme || undefined, statut: 'approuve', limite: 8 });
  return rep.data.vendeurs.map((v) => ({
    _id: v._id,
    titre: v.nomEntreprise,
    sousTitre: [v.adresse?.ville, v.emailContact].filter(Boolean).join(' · '),
    image: v.logo,
  }));
}

/**
 * Recherche et sélection du produit ou de la boutique mis en avant.
 * Seules les boutiques approuvées sont proposées ; un produit suspendu est grisé.
 */
export default function SelecteurCiblePublicite({ nature, valeur, onChange, erreur }: Props) {
  const [terme, setTerme] = useState('');
  const [resultats, setResultats] = useState<CiblePublicite[]>([]);
  const [chargement, setChargement] = useState(false);
  const [erreurRecherche, setErreurRecherche] = useState<string | null>(null);

  const Icone = nature === 'produit' ? Package : Store;
  const libelle = nature === 'produit' ? 'produit' : 'boutique';

  useEffect(() => {
    if (valeur) return;
    let annule = false;
    const minuterie = window.setTimeout(async () => {
      setChargement(true);
      setErreurRecherche(null);
      try {
        const liste = await rechercher(nature, terme.trim());
        if (!annule) setResultats(liste);
      } catch (e) {
        if (!annule) setErreurRecherche(e instanceof Error ? e.message : 'Recherche impossible.');
      } finally {
        if (!annule) setChargement(false);
      }
    }, DELAI_RECHERCHE_MS);
    return () => { annule = true; window.clearTimeout(minuterie); };
  }, [nature, terme, valeur]);

  const vignette = (c: CiblePublicite, taille: string) => (
    <span className={`${taille} shrink-0 rounded-lg bg-gray-100 overflow-hidden flex items-center justify-center`}>
      {c.image ? <img src={c.image} alt="" className="w-full h-full object-cover" /> : <Icone size={18} className="text-gray-400" />}
    </span>
  );

  if (valeur) {
    return (
      <div className="flex items-center gap-3 p-3 rounded-xl border-2 border-accent/40 bg-accent/5">
        {vignette(valeur, 'w-12 h-12')}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-primary truncate flex items-center gap-1.5">
            <CheckCircle2 size={15} className="text-accent shrink-0" /> <span className="truncate">{valeur.titre}</span>
          </p>
          {valeur.sousTitre && <p className="text-xs text-[#74777d] truncate">{valeur.sousTitre}</p>}
        </div>
        <button type="button" onClick={() => onChange(null)}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-primary bg-white border border-gray-200 hover:border-gray-300">
          <X size={13} /> Changer
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="relative">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" aria-hidden="true" />
        <input
          type="search"
          value={terme}
          onChange={(e) => setTerme(e.target.value)}
          placeholder={nature === 'produit' ? 'Rechercher un produit (nom, référence)…' : 'Rechercher une boutique approuvée…'}
          aria-invalid={!!erreur}
          className={`w-full pl-9 pr-9 py-2.5 bg-white border rounded-lg text-sm text-primary placeholder:text-gray-400 outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 ${erreur ? 'border-red-300' : 'border-[#c4c6cd]'}`}
        />
        {chargement && <Loader2 size={15} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-accent" />}
      </div>

      <ul className="mt-2 rounded-xl border border-gray-200 divide-y divide-gray-100 max-h-72 overflow-y-auto overscroll-contain" aria-label={`Choisir un ${libelle}`}>
        {erreurRecherche ? (
          <li className="px-3 py-4 text-sm text-red-600">{erreurRecherche}</li>
        ) : !chargement && resultats.length === 0 ? (
          <li className="px-3 py-6 text-center text-sm text-[#74777d]">Aucun {libelle} trouvé.</li>
        ) : (
          resultats.map((c) => (
            <li key={c._id}>
              <button
                type="button"
                disabled={!!c.indisponible}
                onClick={() => onChange(c)}
                className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-accent/5 focus:bg-accent/5 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {vignette(c, 'w-10 h-10')}
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium text-primary truncate">{c.titre}</span>
                  {c.sousTitre && <span className="block text-xs text-[#74777d] truncate">{c.sousTitre}</span>}
                </span>
                {c.indisponible && <span className="shrink-0 text-[11px] font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">{c.indisponible}</span>}
              </button>
            </li>
          ))
        )}
      </ul>
      {erreur && <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">{erreur}</p>}
    </div>
  );
}
