import { useState } from 'react';
import { AlertCircle, Copy, ImagePlus, X } from 'lucide-react';
import { libelleCombinaison, type ValeurOption } from '../../../utils/combinaisons';

/** Combinaison telle que saisie dans le formulaire (champs texte) */
export interface CombinaisonForm {
  _id?: string;
  valeurs: ValeurOption[];
  reference: string;
  prix: string;
  prixPromotionnel: string;
  stock: string;
  actif: boolean;
  /** URL déjà téléversée (https) */
  photo?: string | null;
  /** Nouvelle photo choisie, téléversée à l'enregistrement du produit */
  photoFichier?: File | null;
  /** Aperçu local (blob:) de photoFichier */
  photoApercu?: string | null;
}

interface Props {
  combinaisons: CombinaisonForm[];
  /** Prix du produit — affiché quand une combinaison n'a pas de prix propre */
  prixProduit: string;
  erreurs: Record<number, string>;
  onModifier: (index: number, champ: keyof CombinaisonForm, valeur: string | boolean) => void;
  onAppliquerATous: (champ: 'stock' | 'prix', valeur: string) => void;
  /** Photo choisie (fichier) ou retirée (null) pour une combinaison */
  onPhoto: (index: number, fichier: File | null) => void;
  /** Copie la photo d'une ligne sur toutes celles qui ont la même 1re valeur (ex. « Rouge ») */
  onPhotoPourValeur: (index: number) => void;
}

const TAILLE_MAX_PHOTO = 5 * 1024 * 1024;

const cls = (err?: boolean) =>
  `w-full px-2 py-1.5 text-sm border rounded-lg outline-none focus:ring-2 ${
    err ? 'border-red-400 focus:ring-red-100' : 'border-[#c4c6cd] focus:border-accent focus:ring-accent/20'
  }`;

/**
 * Tableau des combinaisons (Rouge / M, Rouge / L…) généré à partir des options :
 * le vendeur y saisit le stock de chacune et, si besoin, un prix propre.
 * Une saisie « appliquer à tous » accélère le remplissage.
 */
export default function TableauCombinaisons({
  combinaisons, prixProduit, erreurs, onModifier, onAppliquerATous, onPhoto, onPhotoPourValeur,
}: Props) {
  const [stockGroupe, setStockGroupe] = useState('');
  const [prixGroupe, setPrixGroupe] = useState('');
  const [erreurPhoto, setErreurPhoto] = useState<string | null>(null);

  const choisirPhoto = (i: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = ''; // permet de re-choisir le même fichier
    if (!f) return;
    if (!f.type.startsWith('image/')) { setErreurPhoto('Choisissez une image (JPG, PNG, WebP).'); return; }
    if (f.size > TAILLE_MAX_PHOTO) { setErreurPhoto('Image trop lourde (5 Mo maximum).'); return; }
    setErreurPhoto(null);
    onPhoto(i, f);
  };

  /* Nombre de lignes partageant la 1re valeur (ex. toutes les « Rouge ») */
  const memePremiereValeur = (c: CombinaisonForm) =>
    combinaisons.filter((x) => x.valeurs[0]?.valeur === c.valeurs[0]?.valeur).length;

  const total = combinaisons.filter((c) => c.actif).reduce((t, c) => t + (Number(c.stock) || 0), 0);

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold text-primary">
          Combinaisons <span className="text-[#74777d] font-semibold">({combinaisons.length})</span>
        </h3>
        <span className="text-xs text-[#74777d]">Stock total : <strong className="text-primary">{total}</strong></span>
      </div>

      {/* Remplissage groupé */}
      <div className="flex flex-wrap items-end gap-2 bg-gray-50 border border-gray-200 rounded-xl p-3">
        <label className="flex-1 min-w-[110px]">
          <span className="block text-[11px] font-semibold text-[#74777d] mb-1">Stock pour toutes</span>
          <input type="number" min="0" step="1" value={stockGroupe}
            onChange={(e) => setStockGroupe(e.target.value)} className={cls()} placeholder="ex. 10" />
        </label>
        <label className="flex-1 min-w-[110px]">
          <span className="block text-[11px] font-semibold text-[#74777d] mb-1">Prix pour toutes</span>
          <input type="number" min="0" value={prixGroupe}
            onChange={(e) => setPrixGroupe(e.target.value)} className={cls()} placeholder={prixProduit || 'prix produit'} />
        </label>
        <button
          type="button"
          disabled={!stockGroupe && !prixGroupe}
          onClick={() => {
            if (stockGroupe) onAppliquerATous('stock', stockGroupe);
            if (prixGroupe) onAppliquerATous('prix', prixGroupe);
            setStockGroupe(''); setPrixGroupe('');
          }}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-white text-xs font-semibold disabled:opacity-40"
        >
          <Copy size={12} aria-hidden /> Appliquer
        </button>
      </div>

      {/* Tableau (défilement horizontal sur mobile) */}
      <div className="overflow-x-auto border border-gray-200 rounded-xl">
        <table className="w-full text-sm min-w-[640px]">
          <thead className="bg-gray-50 text-[11px] uppercase tracking-wide text-[#74777d]">
            <tr>
              <th className="text-left font-semibold px-2 py-2 w-20">Photo</th>
              <th className="text-left font-semibold px-3 py-2">Combinaison</th>
              <th className="text-left font-semibold px-2 py-2 w-24">Stock *</th>
              <th className="text-left font-semibold px-2 py-2 w-28">Prix</th>
              <th className="text-left font-semibold px-2 py-2 w-28">Prix promo</th>
              <th className="text-left font-semibold px-2 py-2 w-32">Référence</th>
              <th className="text-center font-semibold px-2 py-2 w-16">Active</th>
            </tr>
          </thead>
          <tbody>
            {combinaisons.map((c, i) => {
              const err = erreurs[i];
              return (
                <tr key={c._id ?? libelleCombinaison(c.valeurs)} className={`border-t border-gray-100 ${c.actif ? '' : 'opacity-50'}`}>
                  <td className="px-2 py-2 align-top">
                    {(() => {
                      const apercu = c.photoApercu || c.photo;
                      const libelle = libelleCombinaison(c.valeurs);
                      return (
                        <div className="flex flex-col items-start gap-1">
                          <div className="relative">
                            <label
                              className="w-11 h-11 rounded-lg border border-dashed border-[#c4c6cd] bg-gray-50 flex items-center justify-center overflow-hidden cursor-pointer hover:border-accent"
                              title={apercu ? 'Changer la photo' : 'Ajouter une photo'}
                            >
                              {apercu
                                ? <img src={apercu} alt={`Photo ${libelle}`} className="w-full h-full object-cover" />
                                : <ImagePlus size={16} className="text-gray-400" aria-hidden />}
                              <input type="file" accept="image/*" className="sr-only"
                                aria-label={`Photo ${libelle}`} onChange={(e) => choisirPhoto(i, e)} />
                            </label>
                            {apercu && (
                              <button type="button" onClick={() => onPhoto(i, null)}
                                className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-white border border-gray-200 text-gray-500 hover:text-red-600 flex items-center justify-center"
                                aria-label={`Retirer la photo ${libelle}`}>
                                <X size={10} />
                              </button>
                            )}
                          </div>
                          {apercu && c.valeurs.length > 1 && memePremiereValeur(c) > 1 && (
                            <button type="button" onClick={() => onPhotoPourValeur(i)}
                              className="text-[10px] leading-tight text-accent hover:underline text-left"
                              title={`Utiliser cette photo pour toutes les combinaisons « ${c.valeurs[0].valeur} »`}>
                              Tous « {c.valeurs[0].valeur} »
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-3 py-2 font-semibold text-primary">
                    {libelleCombinaison(c.valeurs)}
                    {err && (
                      <p role="alert" className="flex items-center gap-1 text-[11px] font-normal text-red-600 mt-0.5">
                        <AlertCircle size={10} aria-hidden /> {err}
                      </p>
                    )}
                  </td>
                  <td className="px-2 py-2">
                    <input type="number" min="0" step="1" value={c.stock} aria-label={`Stock ${libelleCombinaison(c.valeurs)}`}
                      onChange={(e) => onModifier(i, 'stock', e.target.value)} className={cls(!!err && c.stock === '')} placeholder="0" />
                  </td>
                  <td className="px-2 py-2">
                    <input type="number" min="0" value={c.prix} aria-label={`Prix ${libelleCombinaison(c.valeurs)}`}
                      onChange={(e) => onModifier(i, 'prix', e.target.value)} className={cls()} placeholder={prixProduit || '—'} />
                  </td>
                  <td className="px-2 py-2">
                    <input type="number" min="0" value={c.prixPromotionnel} disabled={!c.prix}
                      title={!c.prix ? 'Renseignez d\'abord un prix propre' : undefined}
                      aria-label={`Prix promo ${libelleCombinaison(c.valeurs)}`}
                      onChange={(e) => onModifier(i, 'prixPromotionnel', e.target.value)}
                      className={cls() + ' disabled:bg-gray-50'} placeholder="—" />
                  </td>
                  <td className="px-2 py-2">
                    <input type="text" maxLength={60} value={c.reference} aria-label={`Référence ${libelleCombinaison(c.valeurs)}`}
                      onChange={(e) => onModifier(i, 'reference', e.target.value.toUpperCase())} className={cls()} placeholder="Optionnel" />
                  </td>
                  <td className="px-2 py-2 text-center">
                    <input type="checkbox" checked={c.actif} aria-label={`Activer ${libelleCombinaison(c.valeurs)}`}
                      onChange={(e) => onModifier(i, 'actif', e.target.checked)} className="w-4 h-4 accent-[#FC7701]" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {erreurPhoto && (
        <p role="alert" className="flex items-center gap-1 text-xs text-red-600">
          <AlertCircle size={11} aria-hidden /> {erreurPhoto}
        </p>
      )}
      <p className="text-xs text-[#74777d]">
        Photo : affichée quand l'acheteur choisit cette combinaison (sinon, photo de couverture).
        Prix vide = prix du produit (et sa promotion). Une combinaison décochée reste visible pour vous mais ne peut plus être achetée.
      </p>
    </div>
  );
}
