import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Save, Loader2, AlertTriangle, CalendarRange, Info, X, Megaphone } from 'lucide-react';
import Alert from '../../ui/Alert';
import ChampImagePublicite from './ChampImagePublicite';
import SelecteurCiblePublicite, { type CiblePublicite } from './SelecteurCiblePublicite';
import ApercuPublicite from './ApercuPublicite';
import {
  TYPES_CAMPAGNE, EMPLACEMENTS_CAMPAGNE, STATUTS_SAISIS,
  versChampDate, aujourdhui, debutJournee, finJournee, dureeJours, validerFormulaire,
  type ErreursFormulaire,
} from './optionsPublicite';
import { creerPublicite, modifierPublicite, getPubliciteParId } from '../../../services/admin/adminPubliciteService';
import type { FormulairePublicite, EmplacementDiffuse } from '../../../types/admin';

interface Props {
  /** null : nouvelle campagne */
  publiciteId: string | null;
  onFermer: () => void;
  /** Appelé après un enregistrement réussi, avec le message à afficher */
  onEnregistree: (message: string) => void;
}

const vide = (): FormulairePublicite => ({
  titre: '', type: 'banniere', emplacement: 'accueil_haut',
  imageUrl: '', lienCible: '', texteAlt: '',
  accroche: '', description: '', libelleBouton: '',
  produit: '', vendeur: '', dateDebut: aujourdhui(), dateFin: '',
  statut: 'brouillon', ordre: 0,
});

const champCls = (erreur?: string) =>
  `w-full px-3 py-2.5 bg-white border rounded-lg text-sm text-primary placeholder:text-gray-400 outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-all ${
    erreur ? 'border-red-300' : 'border-[#c4c6cd]'
  }`;
const labelCls = 'block text-xs font-semibold text-primary mb-1.5';
const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Création / modification d'une campagne dans une fenêtre modale.
 * Plein écran sur mobile ; fermeture par Échap, la croix ou le fond,
 * avec confirmation si des modifications ne sont pas enregistrées.
 * Monté uniquement quand il est ouvert (état neuf à chaque ouverture).
 */
export default function ModalCampagne({ publiciteId, onFermer, onEnregistree }: Props) {
  const estEdition = publiciteId !== null;

  const [form, setForm] = useState<FormulairePublicite>(vide);
  const [initial, setInitial] = useState<string>(() => JSON.stringify(vide()));
  const [cibleProduit, setCibleProduit] = useState<CiblePublicite | null>(null);
  const [cibleVendeur, setCibleVendeur] = useState<CiblePublicite | null>(null);
  const [visuelBoutique, setVisuelBoutique] = useState<string | null>(null);
  const [chargement, setChargement] = useState(estEdition);
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const [tentative, setTentative] = useState(false);
  const [avertissement, setAvertissement] = useState<string | null>(null);
  const [confirmerFermeture, setConfirmerFermeture] = useState(false);
  const refCorps = useRef<HTMLDivElement>(null);
  const refTitre = useRef<HTMLInputElement>(null);

  const modifie = JSON.stringify(form) !== initial;

  /* Chargement pour modification */
  useEffect(() => {
    if (!publiciteId) return;
    let annule = false;
    (async () => {
      try {
        const { data: { publicite: pub } } = await getPubliciteParId(publiciteId);
        if (annule) return;
        const emplacementDiffuse = pub.emplacement === 'accueil_haut' || pub.emplacement === 'accueil_milieu';
        const charge: FormulairePublicite = {
          titre: pub.titre, type: pub.type,
          emplacement: emplacementDiffuse ? pub.emplacement : 'accueil_haut',
          imageUrl: pub.imageUrl ?? '', lienCible: pub.lienCible ?? '', texteAlt: pub.texteAlt ?? '',
          accroche: pub.accroche ?? '', description: pub.description ?? '', libelleBouton: pub.libelleBouton ?? '',
          produit: pub.produit?._id ?? '', vendeur: pub.vendeur?._id ?? '',
          dateDebut: versChampDate(pub.dateDebut), dateFin: versChampDate(pub.dateFin),
          statut: pub.statut === 'expiree' ? 'brouillon' : pub.statut, ordre: pub.ordre,
        };
        setForm(charge);
        setInitial(JSON.stringify(charge));
        if (pub.produit) setCibleProduit({ _id: pub.produit._id, titre: pub.produit.nom, sousTitre: pub.produit.reference, image: pub.produit.photoCouverture });
        if (pub.vendeur) {
          setCibleVendeur({ _id: pub.vendeur._id, titre: pub.vendeur.nomEntreprise, image: pub.vendeur.logo });
          setVisuelBoutique(pub.vendeur.banniere || pub.vendeur.logo || null);
        }
        const avertissements = [
          !emplacementDiffuse && "Cet ancien emplacement n'est affiché nulle part : choisissez-en un nouveau.",
          pub.statut === 'expiree' && 'Cette campagne est expirée : prolongez la date de fin puis activez-la.',
        ].filter(Boolean);
        if (avertissements.length) setAvertissement(avertissements.join(' '));
      } catch (e) {
        if (!annule) setErreurServeur(e instanceof Error ? e.message : 'Erreur de chargement.');
      } finally {
        if (!annule) setChargement(false);
      }
    })();
    return () => { annule = true; };
  }, [publiciteId]);

  /* Fermeture demandée : confirmation si des modifications seraient perdues */
  const demanderFermeture = () => {
    if (enregistrement) return;
    if (modifie) setConfirmerFermeture(true);
    else onFermer();
  };
  const refDemande = useRef(demanderFermeture);
  useEffect(() => { refDemande.current = demanderFermeture; });

  /* Échap, défilement de la page bloqué, focus initial */
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => { if (e.key === 'Escape') refDemande.current(); };
    const debordement = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', surTouche);
    return () => {
      document.body.style.overflow = debordement;
      document.removeEventListener('keydown', surTouche);
    };
  }, []);
  useEffect(() => { if (!chargement) refTitre.current?.focus(); }, [chargement]);

  const set = <K extends keyof FormulairePublicite>(k: K, v: FormulairePublicite[K]) => {
    setConfirmerFermeture(false);
    setForm((p) => ({ ...p, [k]: v }));
  };

  const erreurs: ErreursFormulaire = useMemo(() => (tentative ? validerFormulaire(form) : {}), [form, tentative]);
  const duree = dureeJours(form.dateDebut, form.dateFin);
  const emplacement = form.emplacement as EmplacementDiffuse;
  const infoEmplacement = EMPLACEMENTS_CAMPAGNE.find((e) => e.valeur === emplacement) ?? EMPLACEMENTS_CAMPAGNE[0];

  /* Visuel effectivement diffusé : image saisie, sinon visuel du produit / de la boutique */
  const visuelRepli =
    form.type === 'mise_en_avant_produit' ? cibleProduit?.image ?? null
    : form.type === 'mise_en_avant_vendeur' ? visuelBoutique ?? cibleVendeur?.image ?? null
    : null;

  const choisirProduit = (c: CiblePublicite | null) => { setCibleProduit(c); set('produit', c?._id ?? ''); };
  const choisirVendeur = (c: CiblePublicite | null) => { setCibleVendeur(c); setVisuelBoutique(null); set('vendeur', c?._id ?? ''); };

  const handleSoumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    setTentative(true);
    setErreurServeur(null);
    const problemes = validerFormulaire(form);
    if (Object.keys(problemes).length) {
      refCorps.current?.querySelector(`[data-champ="${Object.keys(problemes)[0]}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const donnees: Partial<FormulairePublicite> = {
      ...form,
      titre: form.titre.trim(),
      produit: form.type === 'mise_en_avant_produit' ? form.produit : '',
      vendeur: form.type === 'mise_en_avant_vendeur' ? form.vendeur : '',
      dateDebut: debutJournee(form.dateDebut),
      dateFin: finJournee(form.dateFin),
    };

    setEnregistrement(true);
    try {
      if (publiciteId) await modifierPublicite(publiciteId, donnees);
      else await creerPublicite(donnees);
      onEnregistree(estEdition ? 'Campagne mise à jour.' : 'Campagne créée.');
    } catch (err) {
      setErreurServeur(err instanceof Error ? err.message : "L'enregistrement a échoué.");
      refCorps.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setEnregistrement(false);
    }
  };

  const numeroVisuel = form.type === 'banniere' ? 2 : 3;

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className="absolute inset-0 bg-primary/55 backdrop-blur-sm" onClick={demanderFermeture} aria-hidden="true" />

      <motion.form
        onSubmit={handleSoumettre}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-labelledby="titre-modal-campagne"
        className="relative w-full sm:max-w-5xl h-dvh sm:h-auto sm:max-h-[92dvh] bg-[#f6f7fb] sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.3, ease: EASE }}
      >
        {/* En-tête */}
        <header className="flex items-center gap-3 px-4 sm:px-6 py-3.5 sm:py-4 bg-white border-b border-gray-200 pt-[max(0.875rem,env(safe-area-inset-top))] sm:pt-4">
          <span className="hidden sm:flex w-10 h-10 rounded-xl bg-accent/10 items-center justify-center shrink-0">
            <Megaphone size={19} className="text-accent" />
          </span>
          <div className="flex-1 min-w-0">
            <h2 id="titre-modal-campagne" className="text-base sm:text-lg font-extrabold text-primary leading-tight">
              {estEdition ? 'Modifier la campagne' : 'Nouvelle campagne'}
            </h2>
            <p className="text-xs text-[#74777d] truncate">Diffusée sur la page d'accueil pendant sa période, si elle est active.</p>
          </div>
          <button type="button" onClick={demanderFermeture} aria-label="Fermer"
            className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-primary hover:bg-gray-100 transition-colors">
            <X size={20} />
          </button>
        </header>

        {/* Corps */}
        <div ref={refCorps} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5">
          {chargement ? (
            <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-5">
              <div className="h-[460px] rounded-2xl bg-gray-200/70 animate-pulse" />
              <div className="h-[340px] rounded-2xl bg-gray-200/70 animate-pulse" />
            </div>
          ) : (
            <>
              {erreurServeur && <div className="mb-4"><Alert variant="error">{erreurServeur}</Alert></div>}
              {avertissement && (
                <div className="mb-4 flex items-start gap-3 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
                  <AlertTriangle size={18} className="shrink-0 mt-0.5" /> <p>{avertissement}</p>
                </div>
              )}

              <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
                {/* Colonne principale */}
                <div className="space-y-5 min-w-0">
                  <Section numero={1} titre="Campagne" description="Ce que vous diffusez, et où.">
                    <div data-champ="titre">
                      <label htmlFor="pub-titre" className={labelCls}>Nom de la campagne *</label>
                      <input ref={refTitre} id="pub-titre" value={form.titre} onChange={(e) => set('titre', e.target.value)} maxLength={150}
                        className={champCls(erreurs.titre)} placeholder="Ex. : Soldes de Noël — textile" />
                      <p className="text-xs mt-1">{erreurs.titre
                        ? <span className="text-red-600 font-medium">{erreurs.titre}</span>
                        : <span className="text-[#74777d]">Visible uniquement par l'équipe.</span>}</p>
                    </div>

                    <fieldset>
                      <legend className={labelCls}>Type *</legend>
                      <div className="grid sm:grid-cols-3 gap-2.5">
                        {TYPES_CAMPAGNE.map(({ valeur, libelle, description, icone: Icone }) => (
                          <CarteChoix key={valeur} nom="type" actif={form.type === valeur} onChoisir={() => set('type', valeur)}>
                            <Icone size={18} className={form.type === valeur ? 'text-accent' : 'text-primary/70'} />
                            <span className="block text-sm font-semibold text-primary mt-2">{libelle}</span>
                            <span className="block text-xs text-[#74777d] mt-0.5 leading-snug">{description}</span>
                          </CarteChoix>
                        ))}
                      </div>
                    </fieldset>

                    <fieldset>
                      <legend className={labelCls}>Emplacement *</legend>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        {EMPLACEMENTS_CAMPAGNE.map(({ valeur, libelle, description, dimensions }) => (
                          <CarteChoix key={valeur} nom="emplacement" actif={form.emplacement === valeur} onChoisir={() => set('emplacement', valeur)}>
                            <span className="block text-sm font-semibold text-primary">{libelle}</span>
                            <span className="block text-xs text-[#74777d] mt-0.5">{description}</span>
                            <span className="block text-[11px] font-medium text-accent mt-1.5">Visuel conseillé : {dimensions}</span>
                          </CarteChoix>
                        ))}
                      </div>
                    </fieldset>
                  </Section>

                  {form.type !== 'banniere' && (
                    <Section numero={2} titre={form.type === 'mise_en_avant_produit' ? 'Produit mis en avant' : 'Boutique mise en avant'}
                      description={form.type === 'mise_en_avant_produit'
                        ? 'Le clic mène à la fiche du produit. La campagne est masquée si le produit est en rupture.'
                        : 'Le clic mène à la vitrine de la boutique. Seules les boutiques approuvées sont proposées.'}>
                      <div data-champ={form.type === 'mise_en_avant_produit' ? 'produit' : 'vendeur'}>
                        {form.type === 'mise_en_avant_produit' ? (
                          <SelecteurCiblePublicite key="produit" nature="produit" valeur={cibleProduit} onChange={choisirProduit} erreur={erreurs.produit} />
                        ) : (
                          <SelecteurCiblePublicite key="vendeur" nature="vendeur" valeur={cibleVendeur} onChange={choisirVendeur} erreur={erreurs.vendeur} />
                        )}
                      </div>
                    </Section>
                  )}

                  <Section numero={numeroVisuel} titre="Visuel"
                    description={form.type === 'banniere' ? 'Obligatoire pour une bannière.' : 'Facultatif : sans image, le visuel du produit ou de la boutique est utilisé.'}>
                    <div data-champ="imageUrl">
                      <ChampImagePublicite
                        valeur={form.imageUrl}
                        onChange={(url) => set('imageUrl', url)}
                        dimensions={infoEmplacement.dimensions}
                        erreur={erreurs.imageUrl}
                        repli={form.type === 'mise_en_avant_produit' ? 'la photo du produit sera utilisée' : form.type === 'mise_en_avant_vendeur' ? 'la bannière de la boutique sera utilisée' : null}
                      />
                    </div>
                  </Section>

                  <Section numero={numeroVisuel + 1} titre="Texte et lien" description="Facultatif. Sans accroche, seule l'image est affichée.">
                    <ChampCompte id="pub-accroche" libelle="Accroche" valeur={form.accroche} max={80} placeholder="Jusqu'à -40 % sur le textile"
                      onChange={(v) => set('accroche', v)} />
                    <ChampCompte id="pub-description" libelle="Description" valeur={form.description} max={160} placeholder="Pagnes, wax et créations locales, livrés partout au Bénin."
                      onChange={(v) => set('description', v)} />
                    <ChampCompte id="pub-bouton" libelle="Texte du bouton" valeur={form.libelleBouton} max={30} placeholder="J'en profite"
                      onChange={(v) => set('libelleBouton', v)} />
                    <div data-champ="lienCible">
                      <label htmlFor="pub-lien" className={labelCls}>Lien de destination</label>
                      <input id="pub-lien" value={form.lienCible} onChange={(e) => set('lienCible', e.target.value)}
                        className={champCls(erreurs.lienCible)}
                        placeholder={form.type === 'mise_en_avant_produit' ? 'Automatique : fiche du produit' : form.type === 'mise_en_avant_vendeur' ? 'Automatique : vitrine de la boutique' : '/promotions, /catalogue… ou https://…'} />
                      <p className="text-xs mt-1">
                        {erreurs.lienCible
                          ? <span className="text-red-600 font-medium">{erreurs.lienCible}</span>
                          : <span className="text-[#74777d]">{form.type === 'banniere' ? "Vide : le catalogue. Une adresse externe s'ouvre dans un nouvel onglet." : 'Laissez vide pour le lien automatique.'}</span>}
                      </p>
                    </div>
                  </Section>
                </div>

                {/* Colonne latérale */}
                <aside className="space-y-5 lg:sticky lg:top-0">
                  <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-4">
                    <p className="text-sm font-bold text-primary mb-3">Aperçu</p>
                    <ApercuPublicite
                      emplacement={emplacement}
                      image={form.imageUrl || visuelRepli}
                      accroche={form.accroche}
                      description={form.description}
                      libelleBouton={form.libelleBouton}
                    />
                    <p className="text-[11px] text-[#74777d] mt-2">{infoEmplacement.libelle} · rendu réduit</p>
                  </div>

                  <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-4 space-y-4">
                    <p className="text-sm font-bold text-primary">Diffusion</p>

                    <fieldset>
                      <legend className={labelCls}>Statut</legend>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-gray-100" role="radiogroup">
                        {STATUTS_SAISIS.map(({ valeur, libelle }) => (
                          <button key={valeur} type="button" role="radio" aria-checked={form.statut === valeur}
                            onClick={() => set('statut', valeur)}
                            className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                              form.statut === valeur
                                ? valeur === 'active' ? 'bg-green-600 text-white shadow-sm' : 'bg-white text-primary shadow-sm'
                                : 'text-[#74777d] hover:text-primary'
                            }`}>
                            {libelle}
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-[#74777d] mt-1.5">
                        {form.statut === 'active' ? 'Diffusée automatiquement pendant la période choisie.' : form.statut === 'pausee' ? 'Suspendue : non diffusée, statistiques conservées.' : 'Enregistrée sans être diffusée.'}
                      </p>
                    </fieldset>

                    <div className="grid grid-cols-2 gap-3">
                      <div data-champ="dateDebut">
                        <label htmlFor="pub-debut" className={labelCls}>Début *</label>
                        <input id="pub-debut" type="date" value={form.dateDebut} onChange={(e) => set('dateDebut', e.target.value)}
                          className={champCls(erreurs.dateDebut)} />
                      </div>
                      <div data-champ="dateFin">
                        <label htmlFor="pub-fin" className={labelCls}>Fin *</label>
                        <input id="pub-fin" type="date" value={form.dateFin} min={form.dateDebut || undefined}
                          onChange={(e) => set('dateFin', e.target.value)} className={champCls(erreurs.dateFin)} />
                      </div>
                    </div>
                    {(erreurs.dateDebut || erreurs.dateFin) ? (
                      <p className="text-xs font-medium text-red-600 -mt-2" role="alert">{erreurs.dateDebut ?? erreurs.dateFin}</p>
                    ) : duree && (
                      <p className="flex items-center gap-1.5 text-xs text-[#74777d] -mt-2">
                        <CalendarRange size={13} /> {duree} jour{duree > 1 ? 's' : ''} de diffusion, dernier jour inclus
                      </p>
                    )}

                    <div>
                      <label htmlFor="pub-ordre" className={labelCls}>Priorité d'affichage</label>
                      <input id="pub-ordre" type="number" min={0} max={999} value={form.ordre}
                        onChange={(e) => set('ordre', Math.max(0, Math.min(999, Number(e.target.value) || 0)))} className={champCls()} />
                      <p className="flex items-start gap-1.5 text-[11px] text-[#74777d] mt-1"><Info size={12} className="shrink-0 mt-0.5" /> 0 s'affiche en premier.</p>
                    </div>
                  </div>
                </aside>
              </div>
            </>
          )}
        </div>

        {/* Pied : actions (ou confirmation d'abandon) */}
        <footer className="bg-white border-t border-gray-200 px-4 sm:px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3">
          {confirmerFermeture ? (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3" role="alertdialog" aria-label="Abandonner les modifications">
              <p className="flex-1 flex items-center gap-2 text-sm text-primary">
                <AlertTriangle size={17} className="text-amber-500 shrink-0" /> Abandonner les modifications non enregistrées ?
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setConfirmerFermeture(false)}
                  className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-sm font-semibold text-primary border border-gray-200 hover:bg-gray-50">
                  Continuer
                </button>
                <button type="button" onClick={onFermer}
                  className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-red-600 hover:bg-red-700">
                  Abandonner
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
              <button type="button" onClick={demanderFermeture} disabled={enregistrement}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold text-[#74777d] hover:bg-gray-100 transition-colors">
                Annuler
              </button>
              <button type="submit" disabled={enregistrement || chargement}
                className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-accent text-white font-semibold text-sm hover:bg-accent/90 transition-colors disabled:opacity-60">
                {enregistrement ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                {enregistrement ? 'Enregistrement…' : estEdition ? 'Enregistrer' : 'Créer la campagne'}
              </button>
            </div>
          )}
        </footer>
      </motion.form>
    </motion.div>
  );
}

/* ── Sous-composants ─────────────────────────────────────────────────────── */

function Section({ numero, titre, description, children }: { numero: number; titre: string; description?: string; children: ReactNode }) {
  return (
    <section className="bg-white border border-gray-200 rounded-2xl shadow-sm p-4 sm:p-5">
      <div className="flex items-start gap-3 mb-4">
        <span className="w-7 h-7 shrink-0 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center">{numero}</span>
        <div>
          <h3 className="text-base font-bold text-primary leading-tight">{titre}</h3>
          {description && <p className="text-xs text-[#74777d] mt-0.5">{description}</p>}
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function CarteChoix({ nom, actif, onChoisir, children }: { nom: string; actif: boolean; onChoisir: () => void; children: ReactNode }) {
  return (
    <label className={`relative block cursor-pointer rounded-xl border-2 p-3.5 transition-all ${
      actif ? 'border-accent bg-accent/5 shadow-sm' : 'border-gray-200 hover:border-gray-300 bg-white'
    } has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/30`}>
      <input type="radio" name={nom} checked={actif} onChange={onChoisir} className="sr-only" />
      {actif && <span className="absolute top-3 right-3 w-2.5 h-2.5 rounded-full bg-accent" aria-hidden="true" />}
      {children}
    </label>
  );
}

function ChampCompte({ id, libelle, valeur, max, placeholder, onChange }: {
  id: string; libelle: string; valeur: string; max: number; placeholder?: string; onChange: (v: string) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className={labelCls}>{libelle}</label>
        <span className={`text-[11px] tabular-nums ${valeur.length > max * 0.9 ? 'text-accent' : 'text-gray-400'}`}>{valeur.length}/{max}</span>
      </div>
      <input id={id} value={valeur} onChange={(e) => onChange(e.target.value)} maxLength={max} className={champCls()} placeholder={placeholder} />
    </div>
  );
}
