import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold, ChevronDown, Eye, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered,
  Loader2, PenLine, Quote, Search, Settings2, Trash2, X,
} from 'lucide-react';
import FenetreModale from '../modal/FenetreModale';
import Alert from '../../ui/Alert';
import { creerArticle, getArticleParId, modifierArticle } from '../../../services/admin/adminArticleService';
import { uploadPhotos } from '../../../services/admin/adminUploadService';
import { rendreMarkdown, statistiquesTexte } from '../../../utils/markdownSimple';
import type { CategorieEditoriale, DonneesArticle, StatutArticle } from '../../../types/admin';

/* ─── Constantes ──────────────────────────────────────────────────────────── */

export const LIBELLES_STATUT: Record<StatutArticle, string> = { brouillon: 'Brouillon', publie: 'Publié', archive: 'Archivé' };
export const LIBELLES_CATEGORIE: Record<CategorieEditoriale, string> = {
  actualite: 'Actualité', conseil: 'Conseil', mise_a_jour: 'Mise à jour', autre: 'Autre',
};

const DESCRIPTION_STATUT: Record<StatutArticle, string> = {
  brouillon: 'Visible uniquement par les administrateurs.',
  publie: 'Prêt à être affiché sur le blog public.',
  archive: 'Retiré, conservé pour mémoire.',
};

const MAX_TAGS = 15;
const TAILLE_MAX_COUVERTURE = 5 * 1024 * 1024;
const TYPES_COUVERTURE = ['image/jpeg', 'image/png', 'image/webp'];

interface EtatFormulaire {
  titre: string;
  resume: string;
  contenu: string;
  categorieEditoriale: CategorieEditoriale;
  statut: StatutArticle;
  tags: string[];
  publieAt: string;
  metaTitre: string;
  metaDescription: string;
}

interface EtatCouverture {
  /** URL enregistrée (Cloudinary) ou null */
  url: string | null;
  /** Nouveau fichier choisi, envoyé à l'enregistrement */
  fichier: File | null;
  apercu: string | null;
}

const VIDE: EtatFormulaire = {
  titre: '', resume: '', contenu: '', categorieEditoriale: 'actualite', statut: 'brouillon',
  tags: [], publieAt: '', metaTitre: '', metaDescription: '',
};

const champ = 'w-full px-3 py-2.5 bg-white border border-[#c4c6cd] rounded-xl text-sm text-primary placeholder:text-gray-400 outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-all';
const libelle = 'block text-xs font-bold text-primary uppercase tracking-wider mb-1.5';

interface Props {
  ouvert: boolean;
  /** null = nouvel article */
  articleId: string | null;
  onFermer: () => void;
  onEnregistre: (message: string) => void;
}

/**
 * Rédaction d'un article dans une fenêtre :
 * colonne de rédaction (titre, résumé, contenu avec mise en forme et aperçu)
 * et colonne de réglages (statut, date, catégorie, couverture, tags, SEO).
 * Sur mobile, les deux colonnes deviennent deux onglets.
 */
export default function ModalArticle({ ouvert, articleId, onFermer, onEnregistre }: Props) {
  const [form, setForm] = useState<EtatFormulaire>(VIDE);
  const [couverture, setCouverture] = useState<EtatCouverture>({ url: null, fichier: null, apercu: null });
  const [initial, setInitial] = useState<{ form: EtatFormulaire; couverture: string | null }>({ form: VIDE, couverture: null });

  const [chargement, setChargement] = useState(false);
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [ongletMobile, setOngletMobile] = useState<'redaction' | 'reglages'>('redaction');
  const [apercu, setApercu] = useState(false);
  const [confirmerFermeture, setConfirmerFermeture] = useState(false);

  /* ── Chargement / réinitialisation à l'ouverture ── */
  useEffect(() => {
    if (!ouvert) return;
    setErreur(null);
    setOngletMobile('redaction');
    setApercu(false);
    setConfirmerFermeture(false);

    if (!articleId) {
      setForm(VIDE);
      setCouverture({ url: null, fichier: null, apercu: null });
      setInitial({ form: VIDE, couverture: null });
      return;
    }

    let annule = false;
    setChargement(true);
    getArticleParId(articleId)
      .then((rep) => {
        if (annule) return;
        const a = rep.data.article;
        const charge: EtatFormulaire = {
          titre: a.titre, resume: a.resume ?? '', contenu: a.contenu ?? '',
          categorieEditoriale: a.categorieEditoriale, statut: a.statut, tags: a.tags ?? [],
          publieAt: a.publieAt ? a.publieAt.slice(0, 10) : '',
          metaTitre: a.metaTitre ?? '', metaDescription: a.metaDescription ?? '',
        };
        setForm(charge);
        setCouverture({ url: a.imageCouverture ?? null, fichier: null, apercu: null });
        setInitial({ form: charge, couverture: a.imageCouverture ?? null });
      })
      .catch((e) => { if (!annule) setErreur(e instanceof Error ? e.message : "Impossible de charger l'article."); })
      .finally(() => { if (!annule) setChargement(false); });
    return () => { annule = true; };
  }, [ouvert, articleId]);

  /* Aperçu local de la couverture : mémoire libérée au remplacement */
  useEffect(() => () => { if (couverture.apercu) URL.revokeObjectURL(couverture.apercu); }, [couverture.apercu]);

  const modifie = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(initial.form) || couverture.fichier !== null || couverture.url !== initial.couverture,
    [form, initial, couverture],
  );

  const maj = <K extends keyof EtatFormulaire>(cle: K, valeur: EtatFormulaire[K]) => {
    setForm((f) => ({ ...f, [cle]: valeur }));
    setConfirmerFermeture(false);
  };

  /* ── Fermeture : protège les modifications non enregistrées ── */
  const demanderFermeture = () => {
    if (enregistrement) return;
    if (modifie && !confirmerFermeture) { setConfirmerFermeture(true); return; }
    onFermer();
  };

  /* ── Couverture ── */
  const choisirCouverture = (fichier: File | undefined) => {
    if (!fichier) return;
    if (!TYPES_COUVERTURE.includes(fichier.type)) { setErreur('Couverture : formats acceptés JPEG, PNG ou WebP.'); return; }
    if (fichier.size > TAILLE_MAX_COUVERTURE) { setErreur('Couverture : 5 Mo maximum.'); return; }
    setErreur(null);
    setCouverture({ url: couverture.url, fichier, apercu: URL.createObjectURL(fichier) });
  };
  const retirerCouverture = () => setCouverture({ url: null, fichier: null, apercu: null });

  /* ── Enregistrement ── */
  const enregistrer = async () => {
    if (!form.titre.trim()) { setErreur('Le titre est obligatoire.'); setOngletMobile('redaction'); return; }
    if (!form.contenu.trim()) { setErreur('Le contenu est obligatoire.'); setOngletMobile('redaction'); return; }

    setEnregistrement(true);
    setErreur(null);
    try {
      let urlCouverture = couverture.url;
      if (couverture.fichier) {
        [urlCouverture] = await uploadPhotos([couverture.fichier]);
      }

      const donnees: DonneesArticle = {
        titre: form.titre.trim(),
        resume: form.resume.trim(),
        contenu: form.contenu,
        categorieEditoriale: form.categorieEditoriale,
        statut: form.statut,
        tags: form.tags,
        publieAt: form.publieAt || null,
        metaTitre: form.metaTitre.trim(),
        metaDescription: form.metaDescription.trim(),
        /* Couverture envoyée seulement si elle a changé */
        ...(urlCouverture !== initial.couverture ? { imageCouverture: urlCouverture } : {}),
      };

      if (articleId) {
        await modifierArticle(articleId, donnees);
        onEnregistre('Article mis à jour.');
      } else {
        await creerArticle(donnees);
        onEnregistre(form.statut === 'publie' ? 'Article publié.' : 'Article enregistré en brouillon.');
      }
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "L'enregistrement a échoué.");
    } finally {
      setEnregistrement(false);
    }
  };

  const libelleBouton = articleId
    ? 'Enregistrer'
    : form.statut === 'publie' ? 'Publier' : 'Créer le brouillon';

  const pied = confirmerFermeture ? (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
      <p className="flex-1 text-sm font-semibold text-primary">Fermer sans enregistrer vos modifications ?</p>
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={() => setConfirmerFermeture(false)} className="px-4 py-2.5 rounded-xl text-sm font-semibold text-primary bg-gray-100 hover:bg-gray-200 cursor-pointer">
          Continuer la rédaction
        </button>
        <button type="button" onClick={onFermer} className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-red-500 hover:bg-red-600 cursor-pointer">
          Fermer sans enregistrer
        </button>
      </div>
    </div>
  ) : (
    <div className="flex items-center gap-3">
      <p className="flex-1 text-xs text-[#74777d] hidden sm:block">
        {modifie ? <span className="text-amber-600 font-semibold">● Modifications non enregistrées</span> : 'Aucune modification'}
      </p>
      <div className="flex gap-2 ml-auto">
        <button type="button" onClick={demanderFermeture} disabled={enregistrement}
          className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[#74777d] hover:bg-gray-100 disabled:opacity-50 cursor-pointer">
          Annuler
        </button>
        <button type="button" onClick={enregistrer} disabled={enregistrement || chargement}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-accent hover:bg-accent/90 disabled:opacity-50 cursor-pointer">
          {enregistrement && <Loader2 size={16} className="animate-spin" />}
          {enregistrement ? 'Enregistrement…' : libelleBouton}
        </button>
      </div>
    </div>
  );

  return (
    <FenetreModale
      ouvert={ouvert}
      onFermer={demanderFermeture}
      verrouille={enregistrement}
      taille="xl"
      titre={articleId ? 'Modifier l’article' : 'Nouvel article'}
      sousTitre={articleId ? form.titre || '…' : 'Rédigez, mettez en forme et publiez.'}
      icone={<span className="w-10 h-10 rounded-xl bg-orange-50 text-accent flex items-center justify-center shrink-0"><PenLine size={19} /></span>}
      enTeteDroite={<PastilleStatut statut={form.statut} />}
      pied={pied}
    >
      {chargement ? (
        <div className="p-6 space-y-4">
          {[56, 80, 320].map((h) => <div key={h} className="rounded-xl bg-gray-100 animate-pulse" style={{ height: h }} />)}
        </div>
      ) : (
        <>
          {/* Onglets mobile */}
          <div className="lg:hidden sticky top-0 z-10 bg-white px-4 pt-3 pb-2 border-b border-gray-100">
            <div className="flex gap-1 p-1 rounded-xl bg-gray-100">
              {([['redaction', 'Rédaction', PenLine], ['reglages', 'Réglages', Settings2]] as const).map(([cle, texte, Icone]) => (
                <button key={cle} type="button" onClick={() => setOngletMobile(cle)}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors ${
                    ongletMobile === cle ? 'bg-white text-primary shadow-sm' : 'text-[#74777d]'
                  }`}>
                  <Icone size={15} /> {texte}
                </button>
              ))}
            </div>
          </div>

          {erreur && <div className="px-4 sm:px-6 pt-4"><Alert variant="error">{erreur}</Alert></div>}

          <div className="grid lg:grid-cols-[minmax(0,1fr)_340px]">
            {/* ── Rédaction ── */}
            <section className={`${ongletMobile === 'redaction' ? 'block' : 'hidden'} lg:block p-4 sm:p-6 space-y-5 min-w-0`}>
              <div>
                <input
                  value={form.titre}
                  onChange={(e) => maj('titre', e.target.value.slice(0, 200))}
                  placeholder="Titre de l'article"
                  aria-label="Titre"
                  className="w-full text-2xl sm:text-3xl font-extrabold text-primary placeholder:text-gray-300 outline-none border-b-2 border-transparent focus:border-accent pb-2 transition-colors"
                />
                <p className="text-[11px] text-gray-400 mt-1 text-right">{form.titre.length}/200</p>
              </div>

              <div>
                <label className={libelle} htmlFor="article-resume">
                  Résumé <span className="normal-case font-normal text-gray-400">— affiché dans les listes</span>
                </label>
                <textarea id="article-resume" value={form.resume} onChange={(e) => maj('resume', e.target.value.slice(0, 500))}
                  rows={2} className={`${champ} resize-none`} placeholder="En deux phrases, de quoi parle l'article ?" />
                <p className="text-[11px] text-gray-400 mt-1 text-right">{form.resume.length}/500</p>
              </div>

              <EditeurContenu valeur={form.contenu} onChange={(v) => maj('contenu', v)} apercu={apercu} onApercu={setApercu} />
            </section>

            {/* ── Réglages ── */}
            <aside className={`${ongletMobile === 'reglages' ? 'block' : 'hidden'} lg:block border-t lg:border-t-0 lg:border-l border-gray-100 bg-gray-50/60 p-4 sm:p-6 space-y-6`}>
              <div>
                <p className={libelle}>Statut</p>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white border border-gray-200">
                  {(Object.keys(LIBELLES_STATUT) as StatutArticle[]).map((s) => (
                    <button key={s} type="button" onClick={() => maj('statut', s)} aria-pressed={form.statut === s}
                      className={`py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        form.statut === s
                          ? s === 'publie' ? 'bg-green-600 text-white' : s === 'archive' ? 'bg-orange-500 text-white' : 'bg-primary text-white'
                          : 'text-[#74777d] hover:bg-gray-100'
                      }`}>
                      {LIBELLES_STATUT[s]}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[#74777d] mt-1.5">{DESCRIPTION_STATUT[form.statut]}</p>
              </div>

              <div>
                <label className={libelle} htmlFor="article-date">Date de publication</label>
                <input id="article-date" type="date" value={form.publieAt} onChange={(e) => maj('publieAt', e.target.value)} className={champ} />
                <p className="text-[11px] text-[#74777d] mt-1.5">Vide : date du jour à la publication.</p>
              </div>

              <div>
                <p className={libelle}>Catégorie</p>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(LIBELLES_CATEGORIE) as CategorieEditoriale[]).map((c) => (
                    <button key={c} type="button" onClick={() => maj('categorieEditoriale', c)} aria-pressed={form.categorieEditoriale === c}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                        form.categorieEditoriale === c ? 'bg-primary text-white border-primary' : 'bg-white text-primary border-gray-200 hover:border-primary/40'
                      }`}>
                      {LIBELLES_CATEGORIE[c]}
                    </button>
                  ))}
                </div>
              </div>

              <ChampCouverture
                url={couverture.apercu ?? couverture.url}
                onChoisir={choisirCouverture}
                onRetirer={retirerCouverture}
              />

              <ChampTags tags={form.tags} onChange={(t) => maj('tags', t)} />

              <SectionSeo
                titre={form.metaTitre}
                description={form.metaDescription}
                titreParDefaut={form.titre}
                descriptionParDefaut={form.resume}
                onTitre={(v) => maj('metaTitre', v)}
                onDescription={(v) => maj('metaDescription', v)}
              />
            </aside>
          </div>
        </>
      )}
    </FenetreModale>
  );
}

/* ─── Sous-composants ─────────────────────────────────────────────────────── */

export function PastilleStatut({ statut }: { statut: StatutArticle }) {
  const styles: Record<StatutArticle, string> = {
    brouillon: 'bg-gray-100 text-gray-600',
    publie: 'bg-green-100 text-green-700',
    archive: 'bg-orange-100 text-orange-700',
  };
  return (
    <span className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${styles[statut]}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" /> {LIBELLES_STATUT[statut]}
    </span>
  );
}

/** Zone de contenu : barre de mise en forme (Markdown), écriture / aperçu, statistiques */
function EditeurContenu({ valeur, onChange, apercu, onApercu }: {
  valeur: string; onChange: (v: string) => void; apercu: boolean; onApercu: (v: boolean) => void;
}) {
  const zone = useRef<HTMLTextAreaElement>(null);
  const { mots, minutes } = statistiquesTexte(valeur);

  /** Entoure la sélection (ou insère un modèle) puis replace le curseur */
  const appliquer = (avant: string, apres = '', modele = '') => {
    const el = zone.current;
    if (!el) return;
    const debut = el.selectionStart;
    const fin = el.selectionEnd;
    const selection = valeur.slice(debut, fin) || modele;
    const suivant = valeur.slice(0, debut) + avant + selection + apres + valeur.slice(fin);
    onChange(suivant);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(debut + avant.length, debut + avant.length + selection.length);
    });
  };

  /** Préfixe chaque ligne sélectionnée (titres, listes, citation) */
  const prefixer = (prefixe: (i: number) => string) => {
    const el = zone.current;
    if (!el) return;
    const debutLigne = valeur.lastIndexOf('\n', el.selectionStart - 1) + 1;
    const fin = el.selectionEnd;
    const bloc = valeur.slice(debutLigne, fin) || 'Texte';
    const transforme = bloc.split('\n').map((l, i) => prefixe(i) + l.replace(/^(#{2,3}\s|[-*]\s|\d+[.)]\s|>\s?)/, '')).join('\n');
    onChange(valeur.slice(0, debutLigne) + transforme + valeur.slice(fin));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(debutLigne, debutLigne + transforme.length); });
  };

  const outils: { titre: string; icone: typeof Bold; action: () => void }[] = [
    { titre: 'Titre', icone: Heading2, action: () => prefixer(() => '## ') },
    { titre: 'Sous-titre', icone: Heading3, action: () => prefixer(() => '### ') },
    { titre: 'Gras', icone: Bold, action: () => appliquer('**', '**', 'texte en gras') },
    { titre: 'Italique', icone: Italic, action: () => appliquer('*', '*', 'texte en italique') },
    { titre: 'Liste à puces', icone: List, action: () => prefixer(() => '- ') },
    { titre: 'Liste numérotée', icone: ListOrdered, action: () => prefixer((i) => `${i + 1}. `) },
    { titre: 'Citation', icone: Quote, action: () => prefixer(() => '> ') },
    { titre: 'Lien', icone: Link2, action: () => appliquer('[', '](https://)', 'texte du lien') },
  ];

  /* Raccourcis clavier : Ctrl/Cmd + B, I, K */
  const surTouche = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const touche = e.key.toLowerCase();
    if (touche === 'b') { e.preventDefault(); appliquer('**', '**', 'texte en gras'); }
    if (touche === 'i') { e.preventDefault(); appliquer('*', '*', 'texte en italique'); }
    if (touche === 'k') { e.preventDefault(); appliquer('[', '](https://)', 'texte du lien'); }
  };

  return (
    <div>
      <div className="flex items-end justify-between gap-2 mb-1.5">
        <p className="text-xs font-bold text-primary uppercase tracking-wider">Contenu</p>
        <div className="flex gap-1 p-0.5 rounded-lg bg-gray-100 text-xs font-bold">
          <button type="button" onClick={() => onApercu(false)} aria-pressed={!apercu}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer ${!apercu ? 'bg-white text-primary shadow-sm' : 'text-[#74777d]'}`}>
            <PenLine size={13} /> Écrire
          </button>
          <button type="button" onClick={() => onApercu(true)} aria-pressed={apercu}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer ${apercu ? 'bg-white text-primary shadow-sm' : 'text-[#74777d]'}`}>
            <Eye size={13} /> Aperçu
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[#c4c6cd] bg-white overflow-hidden focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 transition-all">
        {!apercu && (
          <div className="flex flex-wrap gap-0.5 px-2 py-1.5 border-b border-gray-100 bg-gray-50/80" role="toolbar" aria-label="Mise en forme">
            {outils.map(({ titre, icone: Icone, action }) => (
              <button key={titre} type="button" onClick={action} title={titre} aria-label={titre}
                className="w-8 h-8 rounded-lg text-gray-600 hover:bg-white hover:text-primary hover:shadow-sm flex items-center justify-center cursor-pointer">
                <Icone size={16} />
              </button>
            ))}
          </div>
        )}
        {apercu ? (
          <div className="min-h-[360px] px-5 py-4 text-sm text-gray-800">
            {valeur.trim() ? rendreMarkdown(valeur) : <p className="text-gray-400">Rien à afficher pour l'instant.</p>}
          </div>
        ) : (
          <textarea
            ref={zone}
            value={valeur}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={surTouche}
            rows={16}
            aria-label="Contenu de l'article"
            placeholder={'Écrivez votre article…\n\n## Un titre de section\nUn paragraphe avec du **gras** et un [lien](https://zandoo.com).\n\n- un point\n- un autre point'}
            className="block w-full min-h-[360px] px-4 py-3 text-sm leading-relaxed text-primary placeholder:text-gray-300 outline-none resize-y font-[inherit]"
          />
        )}
      </div>
      <p className="flex justify-between text-[11px] text-gray-400 mt-1.5">
        <span>Mise en forme : boutons ou Ctrl+B / Ctrl+I / Ctrl+K.</span>
        <span>{mots.toLocaleString('fr-FR')} mot{mots > 1 ? 's' : ''} · {minutes} min de lecture</span>
      </p>
    </div>
  );
}

function ChampCouverture({ url, onChoisir, onRetirer }: { url: string | null; onChoisir: (f: File | undefined) => void; onRetirer: () => void }) {
  const entree = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);

  return (
    <div>
      <p className={libelle}>Image de couverture</p>
      {url ? (
        <div className="relative rounded-xl overflow-hidden border border-gray-200 group aspect-[16/9] bg-gray-100">
          <img src={url} alt="Couverture" className="w-full h-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 p-2 flex justify-end gap-2 bg-gradient-to-t from-black/50 to-transparent">
            <button type="button" onClick={() => entree.current?.click()}
              className="px-2.5 py-1.5 rounded-lg bg-white/95 text-xs font-bold text-primary hover:bg-white cursor-pointer">Changer</button>
            <button type="button" onClick={onRetirer} aria-label="Retirer la couverture"
              className="p-1.5 rounded-lg bg-white/95 text-red-500 hover:bg-white cursor-pointer"><Trash2 size={15} /></button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => entree.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
          onDragLeave={() => setSurvol(false)}
          onDrop={(e) => { e.preventDefault(); setSurvol(false); onChoisir(e.dataTransfer.files[0]); }}
          className={`w-full aspect-[16/9] rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            survol ? 'border-accent bg-orange-50 text-accent' : 'border-gray-300 bg-white text-gray-400 hover:border-accent hover:text-accent'
          }`}
        >
          <ImagePlus size={26} />
          <span className="text-sm font-semibold">Ajouter une image</span>
          <span className="text-[11px]">Cliquez ou déposez · JPEG, PNG, WebP · 5 Mo</span>
        </button>
      )}
      <input ref={entree} type="file" accept="image/jpeg,image/png,image/webp" hidden
        onChange={(e) => { onChoisir(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}

function ChampTags({ tags, onChange }: { tags: string[]; onChange: (t: string[]) => void }) {
  const [saisie, setSaisie] = useState('');

  const ajouter = (brut: string) => {
    const nouveaux = brut.split(',').map((t) => t.trim().toLowerCase().slice(0, 40)).filter(Boolean);
    const fusion = [...new Set([...tags, ...nouveaux])].slice(0, MAX_TAGS);
    if (fusion.length !== tags.length) onChange(fusion);
    setSaisie('');
  };

  return (
    <div>
      <label className={libelle} htmlFor="article-tags">Tags <span className="normal-case font-normal text-gray-400">— {tags.length}/{MAX_TAGS}</span></label>
      <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl border border-[#c4c6cd] bg-white focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
        {tags.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full bg-primary/5 text-xs font-semibold text-primary">
            #{t}
            <button type="button" onClick={() => onChange(tags.filter((x) => x !== t))} aria-label={`Retirer ${t}`}
              className="p-0.5 rounded-full hover:bg-primary/10 cursor-pointer"><X size={12} /></button>
          </span>
        ))}
        <input
          id="article-tags"
          value={saisie}
          onChange={(e) => { if (e.target.value.endsWith(',')) ajouter(e.target.value); else setSaisie(e.target.value); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); ajouter(saisie); }
            if (e.key === 'Backspace' && !saisie && tags.length) onChange(tags.slice(0, -1));
          }}
          onBlur={() => saisie.trim() && ajouter(saisie)}
          disabled={tags.length >= MAX_TAGS}
          placeholder={tags.length ? '' : 'promo, vendeurs, livraison…'}
          className="flex-1 min-w-[100px] px-1 py-1 text-sm text-primary outline-none bg-transparent placeholder:text-gray-400"
        />
      </div>
      <p className="text-[11px] text-[#74777d] mt-1.5">Entrée ou virgule pour ajouter.</p>
    </div>
  );
}

function SectionSeo({ titre, description, titreParDefaut, descriptionParDefaut, onTitre, onDescription }: {
  titre: string; description: string; titreParDefaut: string; descriptionParDefaut: string;
  onTitre: (v: string) => void; onDescription: (v: string) => void;
}) {
  const [ouverte, setOuverte] = useState(false);
  const titreAffiche = (titre || titreParDefaut || "Titre de l'article").slice(0, 70);
  const descriptionAffichee = (description || descriptionParDefaut || "Le résumé de l'article apparaîtra ici.").slice(0, 160);

  return (
    <div className="rounded-xl border border-gray-200 bg-white">
      <button type="button" onClick={() => setOuverte((o) => !o)} aria-expanded={ouverte}
        className="w-full flex items-center gap-2 px-4 py-3 text-left cursor-pointer">
        <Search size={15} className="text-accent" />
        <span className="flex-1 text-xs font-bold text-primary uppercase tracking-wider">Référencement (SEO)</span>
        <ChevronDown size={16} className={`text-gray-400 transition-transform ${ouverte ? 'rotate-180' : ''}`} />
      </button>
      {ouverte && (
        <div className="px-4 pb-4 space-y-4 border-t border-gray-100 pt-4">
          {/* Aperçu façon résultat de recherche */}
          <div className="rounded-lg bg-gray-50 p-3">
            <p className="text-[11px] text-gray-500 truncate">zandoo.com › blog</p>
            <p className="text-sm font-semibold text-[#1a0dab] leading-snug line-clamp-1">{titreAffiche}</p>
            <p className="text-xs text-gray-600 line-clamp-2">{descriptionAffichee}</p>
          </div>
          <div>
            <label className={libelle} htmlFor="seo-titre">Méta-titre <span className="normal-case font-normal text-gray-400">— {titre.length}/70</span></label>
            <input id="seo-titre" value={titre} onChange={(e) => onTitre(e.target.value.slice(0, 70))} placeholder={titreParDefaut} className={champ} />
          </div>
          <div>
            <label className={libelle} htmlFor="seo-description">Méta-description <span className="normal-case font-normal text-gray-400">— {description.length}/160</span></label>
            <textarea id="seo-description" value={description} onChange={(e) => onDescription(e.target.value.slice(0, 160))}
              rows={3} placeholder={descriptionParDefaut} className={`${champ} resize-none`} />
          </div>
          <p className="text-[11px] text-[#74777d]">Laissez vide pour reprendre le titre et le résumé.</p>
        </div>
      )}
    </div>
  );
}
