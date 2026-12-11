import { useRef } from 'react';
import { ImagePlus, Lock, Package, Trash2 } from 'lucide-react';
import type { Categorie } from '../../../types/admin';

/* ─── Visuel d'une catégorie : image, sinon émoji, sinon initiale ──────────── */

const TAILLES = { sm: 'w-8 h-8 text-base rounded-lg', md: 'w-12 h-12 text-2xl rounded-xl', lg: 'w-16 h-16 text-3xl rounded-2xl' };

export function VisuelCategorie({ categorie, taille = 'md', apercuImage }: {
  categorie: Pick<Categorie, 'nom' | 'image' | 'icone'>;
  taille?: keyof typeof TAILLES;
  /** Remplace l'image enregistrée (aperçu d'un nouveau fichier) */
  apercuImage?: string | null;
}) {
  const image = apercuImage !== undefined ? apercuImage : categorie.image;
  const classes = `${TAILLES[taille]} shrink-0 overflow-hidden flex items-center justify-center`;
  if (image) return <img src={image} alt="" loading="lazy" className={`${classes} object-cover bg-gray-100`} />;
  if (categorie.icone) return <span className={`${classes} bg-orange-50`} aria-hidden="true">{categorie.icone}</span>;
  return (
    <span className={`${classes} bg-primary/5 font-extrabold text-primary/60`} aria-hidden="true">
      {categorie.nom.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

/* ─── Champs de la fiche de modération ────────────────────────────────────── */

export interface EtatFormCategorie {
  nom: string;
  description: string;
  icone: string;
  ordre: string;
  parent: string;
  active: boolean;
  /** URL enregistrée (null = aucune) */
  image: string | null;
  /** Nouveau fichier choisi, envoyé à l'enregistrement */
  fichier: File | null;
  apercu: string | null;
}

/** Émojis proposés pour l'icône (on peut aussi en coller un autre) */
const EMOJIS = ['📱', '💻', '📺', '👗', '👟', '👜', '💍', '💄', '🍎', '🛋️', '🏠', '⚽', '🧸', '📚', '🚗', '💊', '🌱', '🎵', '📷', '🐾', '🛠️', '🎁', '🧴', '👶'];

const champ = 'w-full px-3 py-2.5 bg-white border border-[#c4c6cd] rounded-xl text-sm text-primary placeholder:text-gray-400 outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-all disabled:bg-gray-50 disabled:text-gray-400';
const libelle = 'block text-xs font-bold text-primary uppercase tracking-wider mb-1.5';

interface Props {
  categorie: Categorie;
  valeurs: EtatFormCategorie;
  onChange: (maj: Partial<EtatFormCategorie>) => void;
  /** Catégories principales pouvant servir de parent */
  parentsPossibles: Categorie[];
  onChoisirImage: (fichier: File | undefined) => void;
}

export default function FormulaireCategorie({ categorie, valeurs, onChange, parentsPossibles, onChoisirImage }: Props) {
  const entreeImage = useRef<HTMLInputElement>(null);
  const aDesSousCategories = (categorie.sousCategories?.length ?? 0) > 0;
  const imageAffichee = valeurs.apercu ?? valeurs.image;

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Aperçu + informations non modifiables */}
      <div className="flex items-center gap-4 p-4 rounded-2xl bg-gray-50 border border-gray-100">
        <VisuelCategorie categorie={{ nom: valeurs.nom || categorie.nom, icone: valeurs.icone || null, image: null }} apercuImage={imageAffichee} taille="lg" />
        <div className="min-w-0 flex-1">
          <p className="font-extrabold text-primary truncate">{valeurs.nom || 'Sans nom'}</p>
          <p className="text-xs text-gray-400 truncate flex items-center gap-1"><Lock size={11} /> /{categorie.slug}</p>
          <p className="text-xs text-[#74777d] mt-1 flex items-center gap-1">
            <Package size={13} className="text-accent" />
            {(categorie.nbProduitsTotal ?? categorie.nbProduits ?? 0).toLocaleString('fr-FR')} produit(s)
            {aDesSousCategories && <> · {categorie.sousCategories!.length} sous-catégorie(s)</>}
          </p>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className={libelle} htmlFor="cat-nom">Nom <span className="text-red-500">*</span></label>
          <input id="cat-nom" value={valeurs.nom} onChange={(e) => onChange({ nom: e.target.value.slice(0, 100) })} className={champ} placeholder="Ex. Téléphones" />
          <p className="text-[11px] text-[#74777d] mt-1">Corrigez l'orthographe ou les doublons. L'adresse (/{categorie.slug}) ne change pas, pour ne casser aucun lien.</p>
        </div>

        <div className="sm:col-span-2">
          <label className={libelle} htmlFor="cat-description">Description</label>
          <textarea id="cat-description" value={valeurs.description} onChange={(e) => onChange({ description: e.target.value.slice(0, 500) })}
            rows={2} className={`${champ} resize-none`} placeholder="Ce que l'on trouve dans cette catégorie…" />
          <p className="text-[11px] text-gray-400 text-right mt-1">{valeurs.description.length}/500</p>
        </div>

        <div>
          <label className={libelle} htmlFor="cat-parent">Catégorie principale</label>
          <select id="cat-parent" value={valeurs.parent} onChange={(e) => onChange({ parent: e.target.value })}
            disabled={aDesSousCategories} className={champ}>
            <option value="">Aucune — c'est une catégorie principale</option>
            {parentsPossibles.filter((p) => p._id !== categorie._id).map((p) => (
              <option key={p._id} value={p._id}>{p.icone ? `${p.icone} ` : ''}{p.nom}{p.active ? '' : ' (désactivée)'}</option>
            ))}
          </select>
          {aDesSousCategories && <p className="text-[11px] text-[#74777d] mt-1">Elle a des sous-catégories : elle reste principale.</p>}
        </div>

        <div>
          <label className={libelle} htmlFor="cat-ordre">Ordre d'affichage</label>
          <input id="cat-ordre" type="number" min={0} max={9999} inputMode="numeric" value={valeurs.ordre}
            onChange={(e) => onChange({ ordre: e.target.value })} className={champ} />
          <p className="text-[11px] text-[#74777d] mt-1">Plus petit = affiché en premier.</p>
        </div>
      </div>

      {/* Icône */}
      <div>
        <label className={libelle} htmlFor="cat-icone">Icône <span className="normal-case font-normal text-gray-400">— affichée dans le catalogue</span></label>
        <div className="flex items-center gap-2 mb-2">
          <input id="cat-icone" value={valeurs.icone} onChange={(e) => onChange({ icone: e.target.value.slice(0, 16) })}
            className={`${champ} w-24 text-center text-xl`} placeholder="📦" aria-describedby="cat-icone-aide" />
          {valeurs.icone && (
            <button type="button" onClick={() => onChange({ icone: '' })} className="text-xs font-semibold text-[#74777d] hover:text-red-500 cursor-pointer">Retirer</button>
          )}
          <p id="cat-icone-aide" className="text-[11px] text-[#74777d]">Choisissez ci-dessous ou collez un émoji.</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {EMOJIS.map((e) => (
            <button key={e} type="button" onClick={() => onChange({ icone: e })} aria-label={`Icône ${e}`} aria-pressed={valeurs.icone === e}
              className={`w-9 h-9 rounded-lg text-xl cursor-pointer transition-colors ${valeurs.icone === e ? 'bg-orange-100 ring-2 ring-accent' : 'hover:bg-gray-100'}`}>
              {e}
            </button>
          ))}
        </div>
      </div>

      {/* Image */}
      <div>
        <p className={libelle}>Image <span className="normal-case font-normal text-gray-400">— prioritaire sur l'icône si elle existe</span></p>
        <div className="flex items-center gap-3">
          {imageAffichee ? (
            <img src={imageAffichee} alt="" className="w-24 h-16 rounded-xl object-cover border border-gray-200" />
          ) : (
            <span className="w-24 h-16 rounded-xl border-2 border-dashed border-gray-200 flex items-center justify-center text-gray-300"><ImagePlus size={20} /></span>
          )}
          <div className="flex flex-col gap-1.5">
            <button type="button" onClick={() => entreeImage.current?.click()}
              className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-bold text-primary hover:border-accent hover:text-accent cursor-pointer">
              {imageAffichee ? "Changer l'image" : 'Ajouter une image'}
            </button>
            {imageAffichee && (
              <button type="button" onClick={() => onChange({ image: null, fichier: null, apercu: null })}
                className="inline-flex items-center gap-1 text-xs font-semibold text-red-500 hover:underline cursor-pointer">
                <Trash2 size={12} /> Retirer
              </button>
            )}
          </div>
        </div>
        <input ref={entreeImage} type="file" accept="image/jpeg,image/png,image/webp" hidden
          onChange={(e) => { onChoisirImage(e.target.files?.[0]); e.target.value = ''; }} />
      </div>

      {/* Visibilité */}
      <label className="flex items-start gap-3 p-4 rounded-2xl border border-gray-200 cursor-pointer hover:bg-gray-50">
        <input type="checkbox" checked={valeurs.active} onChange={(e) => onChange({ active: e.target.checked })}
          className="mt-0.5 w-5 h-5 rounded border-gray-300 accent-[#FC7701] cursor-pointer" />
        <span>
          <span className="block text-sm font-bold text-primary">Catégorie active</span>
          <span className="block text-xs text-[#74777d]">
            Désactivée : masquée du catalogue et refusée pour les nouveaux produits. Les produits existants sont conservés.
            {!categorie.parent && aDesSousCategories && ' Ses sous-catégories sont désactivées avec elle.'}
          </span>
        </span>
      </label>

      {/* Attributs définis par les vendeurs (lecture seule) */}
      {categorie.attributs.length > 0 && (
        <div>
          <p className={libelle}>Attributs produits <span className="normal-case font-normal text-gray-400">— définis par les vendeurs</span></p>
          <ul className="flex flex-wrap gap-2">
            {categorie.attributs.map((a) => (
              <li key={a._id ?? a.nom} className="px-2.5 py-1.5 rounded-lg bg-gray-50 border border-gray-100 text-xs">
                <span className="font-bold text-primary">{a.nom}</span>
                <span className="text-gray-400"> · {a.type}{a.requis ? ' · requis' : ''}</span>
                {a.valeurs?.length ? <span className="block text-[11px] text-[#74777d] truncate max-w-[220px]">{a.valeurs.join(', ')}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
