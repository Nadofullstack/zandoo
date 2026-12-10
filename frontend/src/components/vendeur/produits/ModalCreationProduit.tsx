import { useState, useEffect, useCallback } from 'react';
import { X, Package, RefreshCw, ImagePlus, DollarSign, Layers, Pencil } from 'lucide-react';
import Button from '../../ui/Button';
import Alert from '../../ui/Alert';
import OngletInformations from './OngletInformations';
import OngletMedias, { type VariantePhotoLocal } from './OngletMedias';
import OngletPrix from './OngletPrix';
import OngletVariantes from './OngletVariantes';
import { getProduitParId as getProduitParIdAdmin } from '../../../services/admin/adminProduitService';
import { getCategoriesPlates } from '../../../services/admin/adminCategorieService';
import type { Categorie, StatutProduit, VarianteProduit, CombinaisonProduit } from '../../../types/admin';
import type { CombinaisonForm } from './TableauCombinaisons';
import {
  MAX_COMBINAISONS, nombreCombinaisons, synchroniserCombinaisons, type ValeurOption,
} from '../../../utils/combinaisons';

/* ── Types ───────────────────────────────────────────────────────────────── */
interface Props {
  ouvert: boolean;
  onFermer: () => void;
  onSucces: () => void;
  /** Si fourni → mode modification, sinon → mode création */
  produitId?: string | null;
  /** Fonction de création — obligatoire pour créer un produit */
  fnCreer: (payload: object) => Promise<{ data: { produit: { _id: string } } }>;
  /** Fonction de modification — obligatoire pour modifier un produit */
  fnModifier: (id: string, payload: object) => Promise<unknown>;
  /** Fonction de chargement d'un produit par ID — par défaut route admin (lecture) */
  fnGetProduit?: (id: string) => Promise<{ data: { produit: ReturnType<any> } }>;
  /** Fonction de chargement des catégories — par défaut liste-plate admin (lecture) */
  fnGetCategories?: () => Promise<{ data: { categories: Categorie[] } }>;
  /** Fonction de création de catégorie — obligatoire si on veut permettre la création inline */
  fnCreerCategorie: (donnees: object) => Promise<{ data: { categorie: Categorie } }>;
  /** Upload photos */
  fnUploadPhotos: (fichiers: File[]) => Promise<string[]>;
  /** Upload vidéo */
  fnUploadVideo: (fichier: File) => Promise<string>;
}

type Onglet = 'infos' | 'medias' | 'prix' | 'variantes';
const ORDRE: Onglet[] = ['infos', 'medias', 'prix', 'variantes'];

interface PhotoCouv { fichier: File | null; preview: string; uploadee: boolean; }

interface EtatForm {
  nom: string; reference: string; description: string; categorieId: string;
  prix: string; prixPromotionnel: string; quantiteDisponible: string;
  statut: StatutProduit; variantes: VarianteProduit[];
  combinaisons: CombinaisonForm[];
}
interface EtatErreurs {
  nom?: string; reference?: string; description?: string; categorieId?: string;
  couverture?: string; prix?: string; prixPromotionnel?: string;
  quantiteDisponible?: string; global?: string;
  /** Erreur générale de l'onglet Variantes */
  variantes?: string;
  /** Erreur par ligne du tableau des combinaisons */
  combinaisons?: Record<number, string>;
}

const INIT: EtatForm = {
  nom: '', reference: '', description: '', categorieId: '',
  prix: '', prixPromotionnel: '', quantiteDisponible: '',
  statut: 'en_stock', variantes: [], combinaisons: [],
};

/** Nouvelle combinaison vide (stock à saisir) */
const nouvelleCombinaison = (valeurs: ValeurOption[]): CombinaisonForm => ({
  valeurs, reference: '', prix: '', prixPromotionnel: '', stock: '', actif: true, photo: null,
});

/**
 * Applique de nouvelles options au formulaire et régénère les combinaisons en
 * conservant celles déjà saisies. Au-delà de la limite, les combinaisons ne sont
 * pas régénérées (l'onglet affiche l'erreur) pour ne rien perdre.
 */
const avecOptions = (form: EtatForm, variantes: VarianteProduit[]): EtatForm => {
  /* Option avec valeurs mais nom vide (en cours de saisie) : on attend, sinon cette
     dimension disparaîtrait des combinaisons et les saisies seraient perdues */
  const saisieEnCours = variantes.some((v) => v.valeurs.length > 0 && !v.nom.trim());
  const garder = saisieEnCours || nombreCombinaisons(variantes) > MAX_COMBINAISONS;
  return {
    ...form,
    variantes,
    combinaisons: garder
      ? form.combinaisons
      : synchroniserCombinaisons(variantes, form.combinaisons, nouvelleCombinaison),
  };
};

const estEntierPositif = (v: string) => v !== '' && Number.isInteger(Number(v)) && Number(v) >= 0;

const ONGLETS: { id: Onglet; libelle: string; icone: React.ElementType }[] = [
  { id: 'infos',     libelle: 'Informations', icone: Package    },
  { id: 'medias',    libelle: 'Médias',        icone: ImagePlus  },
  { id: 'prix',      libelle: 'Prix & Stock',  icone: DollarSign },
  { id: 'variantes', libelle: 'Variantes',     icone: Layers     },
];



/* ══════════════════════════════════════════════════════════════════════════ */
export default function ModalCreationProduit({
  ouvert, onFermer, onSucces, produitId,
  fnCreer, fnModifier, fnGetProduit, fnGetCategories, fnCreerCategorie,
  fnUploadPhotos, fnUploadVideo,
}: Props) {

  const modeModif = !!produitId;

  const [form, setForm]       = useState<EtatForm>(INIT);
  const [erreurs, setErreurs] = useState<EtatErreurs>({});
  const [onglet, setOnglet]   = useState<Onglet>('infos');
  const [chargement, setChargement] = useState(false);

  const [categories, setCategories] = useState<Categorie[]>([]);
  const [chargCat,   setChargCat]   = useState(false);
  const [chargProduit, setChargProduit] = useState(false);

  const [ajoutCat,      setAjoutCat]      = useState(false);
  const [chargCreatCat, setChargCreatCat] = useState(false);
  const [errCreatCat,   setErrCreatCat]   = useState<string | undefined>();

  const [couverture, setCouverture] = useState<PhotoCouv | null>(null);
  const [uploadEnCours, setUploadEnCours] = useState(false);
  const [variantesPhotos, setVariantesPhotos] = useState<VariantePhotoLocal[]>([]);

  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [videoUrl,     setVideoUrl]     = useState<string | null>(null);
  const [videoFichier, setVideoFichier] = useState<File | null>(null);

  /* ── Chargement catégories + produit en mode modif ── */
  useEffect(() => {
    if (!ouvert) return;
    setChargCat(true);
    const chargerCats = fnGetCategories ?? getCategoriesPlates;
    chargerCats()
      .then((r) => setCategories(r.data.categories))
      .catch(() => {})
      .finally(() => setChargCat(false));

    if (produitId) {
      setChargProduit(true);
      setErreurs({});
      const chargerProduit = fnGetProduit ?? getProduitParIdAdmin;
      chargerProduit(produitId)
        .then((r) => {
          const p = r.data.produit;
          setForm({
            nom:                p.nom,
            reference:          p.reference,
            description:        p.description,
            categorieId:        typeof p.categorie === 'object' ? p.categorie._id : p.categorie,
            prix:               String(p.prix),
            prixPromotionnel:   p.prixPromotionnel ? String(p.prixPromotionnel) : '',
            quantiteDisponible: String(p.quantiteDisponible),
            statut:             p.statut,
            variantes:          p.variantes ?? [],
            combinaisons:       (p.combinaisons ?? []).map((c: CombinaisonProduit) => ({
              _id:              c._id,
              valeurs:          c.valeurs,
              reference:        c.reference ?? '',
              prix:             c.prix !== null && c.prix !== undefined ? String(c.prix) : '',
              prixPromotionnel: c.prixPromotionnel !== null && c.prixPromotionnel !== undefined ? String(c.prixPromotionnel) : '',
              stock:            String(c.stock ?? 0),
              actif:            c.actif !== false,
              photo:            c.photo ?? null,
            })),
          });
          if (p.photoCouverture) {
            setCouverture({ fichier: null, preview: p.photoCouverture, uploadee: true });
          }
          setVariantesPhotos(
            (p.variantesPhotos ?? []).map((v: { photos: string[] }) => ({
              photos: v.photos.map((url: string) => ({ fichier: null, preview: url, uploadee: true })),
            }))
          );
          if (p.video) { setVideoUrl(p.video); setVideoPreview(p.video); }
        })
        .catch((err) => setErreurs({ global: err instanceof Error ? err.message : 'Erreur de chargement.' }))
        .finally(() => setChargProduit(false));
    }
  }, [ouvert, produitId, fnGetProduit]);

  /* ── Reset ── */
  const reset = useCallback(() => {
    setForm(INIT); setErreurs({}); setOnglet('infos');
    setAjoutCat(false); setErrCreatCat(undefined);
    if (couverture?.preview.startsWith('blob:')) URL.revokeObjectURL(couverture.preview);
    setCouverture(null);
    variantesPhotos.forEach((v) =>
      v.photos.forEach((p) => { if (p.preview.startsWith('blob:')) URL.revokeObjectURL(p.preview); })
    );
    setVariantesPhotos([]);
    if (videoPreview?.startsWith('blob:')) URL.revokeObjectURL(videoPreview);
    setVideoPreview(null); setVideoUrl(null); setVideoFichier(null);
    /* Aperçus des photos de combinaison (un même aperçu peut servir à plusieurs lignes) */
    form.combinaisons.forEach((c) => { if (c.photoApercu?.startsWith('blob:')) URL.revokeObjectURL(c.photoApercu); });
  }, [couverture, variantesPhotos, videoPreview, form.combinaisons]);

  const handleFermer = () => { reset(); onFermer(); };
  if (!ouvert) return null;

  /* ── Handlers ── */
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm((p) => ({ ...p, [name]: value }));
    setErreurs((p) => ({ ...p, [name as keyof EtatErreurs]: undefined, global: undefined }));
  };

  const handleCreerCategorie = async (nom: string) => {
    setChargCreatCat(true); setErrCreatCat(undefined);
    try {
      const rep = await fnCreerCategorie({ nom });
      const nouv = rep.data.categorie;
      setCategories((p) => [...p, nouv]);
      setForm((p) => ({ ...p, categorieId: nouv._id }));
      setAjoutCat(false);
      setErreurs((p) => ({ ...p, categorieId: undefined }));
    } catch (err) {
      setErrCreatCat(err instanceof Error ? err.message : 'Erreur création catégorie.');
    } finally { setChargCreatCat(false); }
  };

  const handleSelectionCouverture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (couverture?.preview.startsWith('blob:')) URL.revokeObjectURL(couverture.preview);
    setCouverture({ fichier: f, preview: URL.createObjectURL(f), uploadee: false });
    setErreurs((p) => ({ ...p, couverture: undefined }));
    if (e.target) e.target.value = '';
  };

  const supprimerCouverture = () => {
    if (couverture?.preview.startsWith('blob:')) URL.revokeObjectURL(couverture.preview);
    setCouverture(null);
  };

  const ajouterVariantePhoto = () =>
    setVariantesPhotos((p) => [...p, { photos: [] }]);

  const supprimerVariantePhoto = (iv: number) => {
    variantesPhotos[iv].photos.forEach((p) => { if (p.preview.startsWith('blob:')) URL.revokeObjectURL(p.preview); });
    setVariantesPhotos((p) => p.filter((_, k) => k !== iv));
  };

  const ajouterPhotosVariante = (iv: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const fichiers = Array.from(e.target.files ?? []).slice(0, 10 - variantesPhotos[iv].photos.length);
    if (!fichiers.length) return;
    setVariantesPhotos((prev) => {
      const v = [...prev];
      v[iv] = {
        ...v[iv],
        photos: [...v[iv].photos, ...fichiers.map((f) => ({ fichier: f, preview: URL.createObjectURL(f), uploadee: false }))],
      };
      return v;
    });
    if (e.target) e.target.value = '';
  };

  const supprimerPhotoVariante = (iv: number, ip: number) => {
    const p = variantesPhotos[iv].photos[ip];
    if (p.preview.startsWith('blob:')) URL.revokeObjectURL(p.preview);
    setVariantesPhotos((prev) => {
      const v = [...prev];
      v[iv] = { ...v[iv], photos: v[iv].photos.filter((_, k) => k !== ip) };
      return v;
    });
  };

  const handleSelectionVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (videoPreview?.startsWith('blob:')) URL.revokeObjectURL(videoPreview);
    setVideoFichier(f); setVideoPreview(URL.createObjectURL(f)); setVideoUrl(null);
    if (e.target) e.target.value = '';
  };

  const supprimerVideo = () => {
    if (videoPreview?.startsWith('blob:')) URL.revokeObjectURL(videoPreview);
    setVideoFichier(null); setVideoPreview(null); setVideoUrl(null);
  };

  /* Options : chaque modification régénère les combinaisons (saisies conservées) */
  const effacerErreursVariantes = () => setErreurs((p) => ({ ...p, variantes: undefined, combinaisons: undefined }));
  const ajouterVariante = () =>
    setForm((p) => ({ ...p, variantes: [...p.variantes, { nom: '', valeurs: [] }] }));
  const modifierNomVariante = (i: number, nom: string) => {
    effacerErreursVariantes();
    setForm((p) => { const v = [...p.variantes]; v[i] = { ...v[i], nom: nom.slice(0, 50) }; return avecOptions(p, v); });
  };
  const ajouterValeurVariante = (i: number, valeur: string) => {
    effacerErreursVariantes();
    setForm((p) => {
      const propre = valeur.trim().slice(0, 50);
      /* Pas de doublon (insensible à la casse) */
      if (!propre || p.variantes[i].valeurs.some((x) => x.toLowerCase() === propre.toLowerCase())) return p;
      const v = [...p.variantes]; v[i] = { ...v[i], valeurs: [...v[i].valeurs, propre] };
      return avecOptions(p, v);
    });
  };
  const supprimerValeurVariante = (iV: number, iK: number) => {
    effacerErreursVariantes();
    setForm((p) => { const v = [...p.variantes]; v[iV] = { ...v[iV], valeurs: v[iV].valeurs.filter((_, k) => k !== iK) }; return avecOptions(p, v); });
  };
  const supprimerVariante = (i: number) => {
    effacerErreursVariantes();
    setForm((p) => avecOptions(p, p.variantes.filter((_, k) => k !== i)));
  };

  const modifierCombinaison = (i: number, champ: keyof CombinaisonForm, valeur: string | boolean) => {
    setErreurs((p) => ({ ...p, combinaisons: undefined, variantes: undefined }));
    setForm((p) => {
      const c = [...p.combinaisons];
      c[i] = { ...c[i], [champ]: valeur };
      /* Sans prix propre, pas de promotion propre */
      if (champ === 'prix' && !valeur) c[i].prixPromotionnel = '';
      return { ...p, combinaisons: c };
    });
  };
  /* Photo d'une combinaison : téléversée seulement à l'enregistrement du produit.
     Les aperçus blob: ne sont libérés qu'à la fermeture (ils peuvent être partagés). */
  const choisirPhotoCombinaison = (i: number, fichier: File | null) =>
    setForm((p) => {
      const c = [...p.combinaisons];
      c[i] = fichier
        ? { ...c[i], photoFichier: fichier, photoApercu: URL.createObjectURL(fichier) }
        : { ...c[i], photoFichier: null, photoApercu: null, photo: null };
      return { ...p, combinaisons: c };
    });
  const photoPourMemeValeur = (i: number) =>
    setForm((p) => {
      const source = p.combinaisons[i];
      const valeur = source.valeurs[0]?.valeur;
      return {
        ...p,
        combinaisons: p.combinaisons.map((c) => (c.valeurs[0]?.valeur === valeur
          ? { ...c, photo: source.photo ?? null, photoFichier: source.photoFichier ?? null, photoApercu: source.photoApercu ?? null }
          : c)),
      };
    });

  /** Téléverse les nouvelles photos de combinaisons (par lots de 10) et renvoie l'URL finale de chacune */
  const uploaderPhotosCombinaisons = async (): Promise<(string | null)[]> => {
    const fichiers = [...new Set(form.combinaisons.map((c) => c.photoFichier).filter((f): f is File => !!f))];
    const urls = new Map<File, string>();
    for (let i = 0; i < fichiers.length; i += 10) {
      const lot = fichiers.slice(i, i + 10);
      setUploadEnCours(true);
      const resultat = await fnUploadPhotos(lot);
      lot.forEach((f, k) => { if (resultat[k]) urls.set(f, resultat[k]); });
    }
    setUploadEnCours(false);
    /* Mémorise les URL : si l'enregistrement échoue, un nouvel essai ne re-téléverse pas */
    if (urls.size) {
      setForm((p) => ({
        ...p,
        combinaisons: p.combinaisons.map((c) => {
          const url = c.photoFichier ? urls.get(c.photoFichier) : undefined;
          return url ? { ...c, photo: url, photoFichier: null } : c;
        }),
      }));
    }
    return form.combinaisons.map((c) => (c.photoFichier ? urls.get(c.photoFichier) ?? null : c.photo ?? null));
  };

  const appliquerATous = (champ: 'stock' | 'prix', valeur: string) =>
    setForm((p) => ({ ...p, combinaisons: p.combinaisons.map((c) => ({ ...c, [champ]: valeur })) }));

  const stockCombinaisons = form.combinaisons.length
    ? form.combinaisons.filter((c) => c.actif).reduce((t, c) => t + (Number(c.stock) || 0), 0)
    : null;

  /* ── Upload helpers ── */
  const uploaderCouverture = async (): Promise<string | null> => {
    if (!couverture?.fichier) return couverture?.uploadee ? couverture.preview : null;
    setUploadEnCours(true);
    try {
      const [url] = await fnUploadPhotos([couverture.fichier]);
      setCouverture((c) => c ? { ...c, uploadee: true, preview: url } : c);
      return url;
    } finally { setUploadEnCours(false); }
  };

  const uploaderVariantesPhotos = async () => {
    const resultat: { photos: string[] }[] = [];
    for (const variante of variantesPhotos) {
      const nouvelles = variante.photos.filter((p) => !p.uploadee && p.fichier);
      const deja      = variante.photos.filter((p) => p.uploadee).map((p) => p.preview);
      let urlsNouvelles: string[] = [];
      if (nouvelles.length) {
        setUploadEnCours(true);
        urlsNouvelles = await fnUploadPhotos(nouvelles.map((p) => p.fichier as File));
        setUploadEnCours(false);
      }
      resultat.push({ photos: [...deja, ...urlsNouvelles] });
    }
    return resultat;
  };

  /* ── Validation ── */
  const valider = (): boolean => {
    const e: EtatErreurs = {};
    if (!form.nom.trim())         e.nom         = 'Le nom est obligatoire.';
    // En mode modification, la référence doit être renseignée (elle existe déjà)
    // En mode création, elle est générée par le backend — pas de validation côté client
    if (modeModif && !form.reference.trim()) e.reference = 'La référence est obligatoire.';
    if (!form.description.trim()) e.description = 'La description est obligatoire.';
    if (!form.categorieId)        e.categorieId = 'Sélectionnez une catégorie.';
    if (!form.prix || isNaN(Number(form.prix)) || Number(form.prix) < 0)
      e.prix = 'Prix invalide.';
    if (form.prixPromotionnel && (isNaN(Number(form.prixPromotionnel)) || Number(form.prixPromotionnel) >= Number(form.prix)))
      e.prixPromotionnel = 'Le prix promo doit être inférieur au prix normal.';
    /* Stock : saisi globalement, ou combinaison par combinaison */
    if (!form.combinaisons.length && !estEntierPositif(form.quantiteDisponible))
      e.quantiteDisponible = 'Quantité invalide (entier ≥ 0).';

    if (nombreCombinaisons(form.variantes) > MAX_COMBINAISONS) {
      e.variantes = `Trop de combinaisons (${MAX_COMBINAISONS} maximum).`;
    } else if (form.variantes.some((v) => v.valeurs.length > 0 && !v.nom.trim())) {
      e.variantes = 'Donnez un nom à chaque option (ex. Taille).';
    }

    const errCombi: Record<number, string> = {};
    form.combinaisons.forEach((c, i) => {
      if (!estEntierPositif(c.stock)) errCombi[i] = 'Stock requis (entier ≥ 0).';
      else if (c.prix !== '' && (isNaN(Number(c.prix)) || Number(c.prix) < 0)) errCombi[i] = 'Prix invalide.';
      else if (c.prixPromotionnel !== '' && (isNaN(Number(c.prixPromotionnel)) || Number(c.prixPromotionnel) >= Number(c.prix)))
        errCombi[i] = 'Le prix promo doit être inférieur au prix.';
    });
    if (Object.keys(errCombi).length) e.combinaisons = errCombi;

    setErreurs(e);
    const nbErr = Object.keys(e).length;
    if (nbErr > 0) {
      if (e.nom || e.reference || e.description || e.categorieId) setOnglet('infos');
      else if (e.couverture) setOnglet('medias');
      else if (e.prix || e.prixPromotionnel || e.quantiteDisponible) setOnglet('prix');
      else setOnglet('variantes');
    }
    return nbErr === 0;
  };

  /* ── Soumission ── */
  const handleSoumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valider()) return;
    setChargement(true);
    setErreurs((p) => ({ ...p, global: undefined }));
    try {
      const urlCouverture = await uploaderCouverture();
      const urlsVariantes = await uploaderVariantesPhotos();
      const photosCombinaisons = await uploaderPhotosCombinaisons();

      let urlVideo: string | null | undefined = videoUrl;
      if (videoFichier && !videoUrl) {
        setUploadEnCours(true);
        urlVideo = await fnUploadVideo(videoFichier);
        setVideoUrl(urlVideo);
        setUploadEnCours(false);
      }
      if (modeModif && !videoPreview) urlVideo = undefined;

      const payload = {
        nom:                form.nom.trim(),
        // En mode modification, on envoie la référence existante (non modifiable)
        // En mode création, la référence est générée par le backend
        ...(modeModif && { reference: form.reference.trim().toUpperCase() }),
        description:        form.description.trim(),
        categorie:          form.categorieId,
        prix:               form.prix,
        prixPromotionnel:   form.prixPromotionnel || undefined,
        /* Avec des combinaisons, le serveur recalcule le stock global */
        quantiteDisponible: stockCombinaisons ?? form.quantiteDisponible,
        enStock:            (stockCombinaisons ?? Number(form.quantiteDisponible)) > 0,
        photoCouverture:    urlCouverture ?? undefined,
        variantesPhotos:    urlsVariantes,
        video:              urlVideo ?? undefined,
        variantes:          form.variantes.filter((v) => v.nom.trim() && v.valeurs.length),
        combinaisons:       form.combinaisons.map((c, i) => ({
          ...(c._id ? { _id: c._id } : {}),
          valeurs:          c.valeurs,
          reference:        c.reference.trim(),
          prix:             c.prix === '' ? null : Number(c.prix),
          prixPromotionnel: c.prix === '' || c.prixPromotionnel === '' ? null : Number(c.prixPromotionnel),
          stock:            Number(c.stock),
          actif:            c.actif,
          photo:            photosCombinaisons[i] ?? null,
        })),
        statut:             form.statut,
      } as never;

      if (modeModif && produitId) {
        await fnModifier(produitId, payload);
      } else {
        await fnCreer(payload);
      }

      onSucces(); handleFermer();
    } catch (err) {
      setErreurs((p) => ({
        ...p,
        global: err instanceof Error ? err.message : modeModif ? 'Erreur lors de la modification.' : 'Erreur lors de la création.',
      }));
    } finally { setChargement(false); setUploadEnCours(false); }
  };

  const aErreurOnglet = (id: Onglet) =>
    (id === 'infos'  && (erreurs.nom || erreurs.reference || erreurs.description || erreurs.categorieId)) ||
    (id === 'medias' && erreurs.couverture) ||
    (id === 'prix'   && (erreurs.prix || erreurs.prixPromotionnel || erreurs.quantiteDisponible)) ||
    (id === 'variantes' && (erreurs.variantes || erreurs.combinaisons));

  /* ── Rendu ── */
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/60 backdrop-blur-sm px-4"
      role="dialog" aria-modal="true" aria-labelledby="modal-produit-titre">
      <div className="bg-surface w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl ${modeModif ? 'bg-blue-100' : 'bg-orange-100'}`}>
              {modeModif
                ? <Pencil size={18} className="text-blue-600" aria-hidden />
                : <Package size={18} className="text-accent" aria-hidden />
              }
            </div>
            <div>
              <h2 id="modal-produit-titre" className="text-base font-bold text-primary">
                {modeModif ? 'Modifier le produit' : 'Nouveau produit'}
              </h2>
              <p className="text-xs text-[#74777d]">
                {modeModif ? 'Modifiez les informations et sauvegardez.' : 'Remplissez les informations du produit.'}
              </p>
            </div>
          </div>
          <button onClick={handleFermer} aria-label="Fermer"
            className="p-1.5 rounded-lg text-gray-400 hover:text-primary hover:bg-gray-100 transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Onglets */}
        <div className="flex border-b border-gray-100 flex-shrink-0 px-2">
          {ONGLETS.map(({ id, libelle, icone: Icone }) => (
            <button key={id} type="button" onClick={() => setOnglet(id)}
              className={[
                'relative flex items-center gap-1.5 px-4 py-3 text-xs font-semibold transition-colors',
                onglet === id ? 'text-accent border-b-2 border-accent' : 'text-[#74777d] hover:text-primary',
              ].join(' ')}>
              <Icone size={13} aria-hidden />
              {libelle}
              {aErreurOnglet(id) && <span className="ml-1 w-2 h-2 rounded-full bg-red-500 inline-block" aria-label="Erreur" />}
            </button>
          ))}
        </div>

        {/* Corps */}
        <form onSubmit={handleSoumettre} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">

            {erreurs.global && <Alert variant="error">{erreurs.global}</Alert>}
            {chargProduit && (
              <div className="flex items-center gap-2 text-xs text-primary bg-gray-50 border border-gray-200 rounded-xl p-3">
                <RefreshCw size={13} className="animate-spin" aria-hidden /> Chargement du produit…
              </div>
            )}
            {uploadEnCours && (
              <div className="flex items-center gap-2 text-xs text-accent bg-orange-50 border border-orange-200 rounded-xl p-3">
                <RefreshCw size={13} className="animate-spin" aria-hidden /> Envoi en cours…
              </div>
            )}

            {!chargProduit && (
              <>
                {onglet === 'infos' && (
                  <OngletInformations
                    form={form} erreurs={erreurs}
                    categories={categories} chargCat={chargCat}
                    ajoutCat={ajoutCat} chargCreatCat={chargCreatCat} errCreatCat={errCreatCat}
                    modeModif={modeModif}
                    onChange={handleChange}
                    onStatutChange={(s) => setForm((p) => ({ ...p, statut: s }))}
                    onToggleAjoutCat={() => setAjoutCat((p) => !p)}
                    onCreerCategorie={handleCreerCategorie}
                    onAnnulerAjoutCat={() => { setAjoutCat(false); setErrCreatCat(undefined); }}
                  />
                )}
                {onglet === 'medias' && (
                  <OngletMedias
                    couverture={couverture}
                    onSelectionCouverture={handleSelectionCouverture}
                    onSupprimerCouverture={supprimerCouverture}
                    variantesPhotos={variantesPhotos}
                    onAjouterVariante={ajouterVariantePhoto}
                    onSupprimerVariante={supprimerVariantePhoto}
                    onAjouterPhotosVariante={ajouterPhotosVariante}
                    onSupprimerPhotoVariante={supprimerPhotoVariante}
                    videoPreview={videoPreview}
                    videoUrl={videoUrl}
                    onSelectionVideo={handleSelectionVideo}
                    onSupprimerVideo={supprimerVideo}
                    erreurCouverture={erreurs.couverture}
                  />
                )}
                {onglet === 'prix' && (
                  <OngletPrix
                    form={{ prix: form.prix, prixPromotionnel: form.prixPromotionnel, quantiteDisponible: form.quantiteDisponible }}
                    erreurs={{ prix: erreurs.prix, prixPromotionnel: erreurs.prixPromotionnel, quantiteDisponible: erreurs.quantiteDisponible }}
                    onChange={handleChange as (e: React.ChangeEvent<HTMLInputElement>) => void}
                    stockCombinaisons={stockCombinaisons}
                  />
                )}
                {onglet === 'variantes' && (
                  <OngletVariantes
                    variantes={form.variantes}
                    combinaisons={form.combinaisons}
                    prixProduit={form.prix}
                    erreursCombinaisons={erreurs.combinaisons ?? {}}
                    erreurGlobale={erreurs.variantes}
                    onAjouter={ajouterVariante}
                    onNomChange={modifierNomVariante}
                    onAjouterValeur={ajouterValeurVariante}
                    onSupprimerValeur={supprimerValeurVariante}
                    onSupprimer={supprimerVariante}
                    onModifierCombinaison={modifierCombinaison}
                    onAppliquerATous={appliquerATous}
                    onGenerer={() => setForm((p) => avecOptions(p, p.variantes))}
                    onPhoto={choisirPhotoCombinaison}
                    onPhotoPourValeur={photoPourMemeValeur}
                  />
                )}
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100 flex-shrink-0 bg-surface">
            <div className="flex gap-1">
              {ORDRE.map((id) => (
                <button key={id} type="button" onClick={() => setOnglet(id)} aria-label={`Aller à l'onglet ${id}`}
                  className={['w-2 h-2 rounded-full transition-all', onglet === id ? 'bg-accent w-4' : 'bg-gray-300'].join(' ')} />
              ))}
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={handleFermer} disabled={chargement}
                className="cursor-pointer px-4 py-2.5 rounded-xl text-sm font-semibold text-[#74777d] hover:bg-gray-100 transition-colors disabled:opacity-50">
                Annuler
              </button>
              {onglet !== 'variantes' ? (
                <button type="button"
                  onClick={() => setOnglet(ORDRE[ORDRE.indexOf(onglet) + 1])}
                  className="cursor-pointer px-5 py-2.5 rounded-xl text-sm font-semibold bg-primary text-white hover:bg-primary/90 transition-colors">
                  Suivant →
                </button>
              ) : (
                <Button type="submit" isLoading={chargement || uploadEnCours}
                  loadingText={uploadEnCours ? 'Upload…' : modeModif ? 'Sauvegarde…' : 'Création…'}
                  className="!w-auto px-6 py-2.5 text-sm cursor-pointer">
                  {modeModif ? 'Sauvegarder' : 'Créer le produit'}
                </Button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
