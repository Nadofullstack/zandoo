import { useEffect, useState } from 'react';
import { Loader2, Tag, Trash2 } from 'lucide-react';
import FenetreModale from '../modal/FenetreModale';
import Alert from '../../ui/Alert';
import FormulaireCategorie, { type EtatFormCategorie } from './FormulaireCategorie';
import { uploadPhotos } from '../../../services/admin/adminUploadService';
import type { Categorie, ModificationCategorie } from '../../../types/admin';

interface Props {
  /** Catégorie ouverte, ou null (fenêtre fermée) */
  categorie: Categorie | null;
  /** Catégories principales, pour le choix du parent */
  parentsPossibles: Categorie[];
  onFermer: () => void;
  /** Envoie les seules modifications ; renvoie le message du serveur */
  onEnregistrer: (id: string, donnees: ModificationCategorie) => Promise<string>;
  onDemanderSuppression: (categorie: Categorie) => void;
}

const TYPES_IMAGE = ['image/jpeg', 'image/png', 'image/webp'];

const depuisCategorie = (c: Categorie): EtatFormCategorie => ({
  nom: c.nom,
  description: c.description ?? '',
  icone: c.icone ?? '',
  ordre: String(c.ordre ?? 0),
  parent: c.parent ?? '',
  active: c.active,
  image: c.image ?? null,
  fichier: null,
  apercu: null,
});

/** Raison pour laquelle la suppression est impossible, ou null si elle est permise */
export function raisonNonSupprimable(c: Categorie): string | null {
  if ((c.sousCategories?.length ?? 0) > 0) return 'Elle contient des sous-catégories.';
  if ((c.nbProduits ?? 0) > 0) return `${c.nbProduits} produit(s) l'utilisent : désactivez-la plutôt.`;
  return null;
}

/** Fiche de modération d'une catégorie : correction, visibilité, suppression. */
export default function ModalCategorie({ categorie, parentsPossibles, onFermer, onEnregistrer, onDemanderSuppression }: Props) {
  const [valeurs, setValeurs] = useState<EtatFormCategorie | null>(null);
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (!categorie) return;
    setValeurs(depuisCategorie(categorie));
    setErreur(null);
  }, [categorie]);

  /* Aperçu local d'une nouvelle image : mémoire libérée au remplacement */
  const apercu = valeurs?.apercu;
  useEffect(() => () => { if (apercu) URL.revokeObjectURL(apercu); }, [apercu]);

  const changer = (maj: Partial<EtatFormCategorie>) => setValeurs((v) => (v ? { ...v, ...maj } : v));

  const choisirImage = (fichier: File | undefined) => {
    if (!fichier) return;
    if (!TYPES_IMAGE.includes(fichier.type)) { setErreur('Image : formats acceptés JPEG, PNG ou WebP.'); return; }
    if (fichier.size > 5 * 1024 * 1024) { setErreur('Image : 5 Mo maximum.'); return; }
    setErreur(null);
    changer({ fichier, apercu: URL.createObjectURL(fichier) });
  };

  /** Seuls les champs réellement modifiés sont envoyés */
  const construireModifications = async (v: EtatFormCategorie, c: Categorie): Promise<ModificationCategorie> => {
    const m: ModificationCategorie = {};
    if (v.nom.trim() !== c.nom) m.nom = v.nom.trim();
    if (v.description.trim() !== (c.description ?? '')) m.description = v.description.trim();
    if ((v.icone.trim() || null) !== (c.icone ?? null)) m.icone = v.icone.trim() || null;
    if (Number(v.ordre) !== (c.ordre ?? 0)) m.ordre = Number(v.ordre);
    if ((v.parent || null) !== (c.parent ?? null)) m.parent = v.parent || null;
    if (v.active !== c.active) m.active = v.active;

    let image = v.image;
    if (v.fichier) [image] = await uploadPhotos([v.fichier]);
    if (image !== (c.image ?? null)) m.image = image;
    return m;
  };

  const enregistrer = async () => {
    if (!categorie || !valeurs) return;
    if (!valeurs.nom.trim()) { setErreur('Le nom est obligatoire.'); return; }
    const ordre = Number(valeurs.ordre);
    if (!Number.isInteger(ordre) || ordre < 0 || ordre > 9999) { setErreur("L'ordre doit être un nombre entier entre 0 et 9999."); return; }

    setEnregistrement(true);
    setErreur(null);
    try {
      const modifications = await construireModifications(valeurs, categorie);
      if (!Object.keys(modifications).length) { onFermer(); return; }
      await onEnregistrer(categorie._id, modifications);
      onFermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "L'enregistrement a échoué.");
    } finally {
      setEnregistrement(false);
    }
  };

  const raison = categorie ? raisonNonSupprimable(categorie) : null;

  return (
    <FenetreModale
      ouvert={categorie !== null}
      onFermer={onFermer}
      verrouille={enregistrement}
      taille="lg"
      titre={categorie ? `Modérer « ${categorie.nom} »` : ''}
      sousTitre={categorie?.parent ? 'Sous-catégorie' : 'Catégorie principale'}
      icone={<span className="w-10 h-10 rounded-xl bg-orange-50 text-accent flex items-center justify-center shrink-0"><Tag size={18} /></span>}
      pied={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => categorie && onDemanderSuppression(categorie)}
            disabled={!!raison || enregistrement}
            title={raison ?? 'Supprimer définitivement cette catégorie vide'}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-red-500 hover:bg-red-50 disabled:text-gray-300 disabled:hover:bg-transparent disabled:cursor-not-allowed cursor-pointer"
          >
            <Trash2 size={16} /> <span className="hidden sm:inline">Supprimer</span>
          </button>
          <div className="flex gap-2 ml-auto">
            <button type="button" onClick={onFermer} disabled={enregistrement}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[#74777d] hover:bg-gray-100 disabled:opacity-50 cursor-pointer">
              Annuler
            </button>
            <button type="button" onClick={enregistrer} disabled={enregistrement}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-accent hover:bg-accent/90 disabled:opacity-50 cursor-pointer">
              {enregistrement && <Loader2 size={16} className="animate-spin" />}
              {enregistrement ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </div>
      }
    >
      {erreur && <div className="px-4 sm:px-6 pt-4"><Alert variant="error">{erreur}</Alert></div>}
      {categorie && valeurs && (
        <FormulaireCategorie
          categorie={categorie}
          valeurs={valeurs}
          onChange={changer}
          parentsPossibles={parentsPossibles}
          onChoisirImage={choisirImage}
        />
      )}
      {categorie && raison && (
        <p className="px-4 sm:px-6 pb-4 -mt-2 text-[11px] text-[#74777d]">Suppression impossible : {raison}</p>
      )}
    </FenetreModale>
  );
}
