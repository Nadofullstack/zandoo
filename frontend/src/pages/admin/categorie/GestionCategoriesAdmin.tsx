import { useMemo, useState } from 'react';
import { ChevronsDownUp, ChevronsUpDown, EyeOff, FolderTree, LayoutGrid, PackageX, Tags } from 'lucide-react';
import DispositionAdmin from '../../../components/admin/layout/DispositionAdmin';
import CarteStatistique from '../../../components/admin/modal/CarteStatistique';
import ChampRecherche from '../../../components/admin/modal/ChampRecherche';
import ModalConfirmation from '../../../components/admin/modal/ModalConfirmation';
import Alert from '../../../components/ui/Alert';
import ArbreCategories from '../../../components/admin/categories/ArbreCategories';
import ModalCategorie from '../../../components/admin/categories/ModalCategorie';
import { useGestionCategories } from '../../../hooks/admin/useGestionCategories';
import type { Categorie } from '../../../types/admin';

type Filtre = 'toutes' | 'actives' | 'desactivees' | 'vides';

const FILTRES: { valeur: Filtre; libelle: string }[] = [
  { valeur: 'toutes', libelle: 'Toutes' },
  { valeur: 'actives', libelle: 'Actives' },
  { valeur: 'desactivees', libelle: 'Désactivées' },
  { valeur: 'vides', libelle: 'Sans produit' },
];

const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Une catégorie correspond-elle au filtre (hors sous-catégories) ? */
function correspond(c: Categorie, filtre: Filtre, terme: string): boolean {
  if (filtre === 'actives' && !c.active) return false;
  if (filtre === 'desactivees' && c.active) return false;
  if (filtre === 'vides' && (c.nbProduits ?? 0) > 0) return false;
  if (!terme) return true;
  return sansAccents(`${c.nom} ${c.slug} ${c.description ?? ''}`).includes(terme);
}

/**
 * Catégories — créées par les vendeurs, modérées par l'admin :
 * recherche, filtres, arbre dépliable, activation en un clic, fiche de correction.
 */
export default function GestionCategoriesAdmin() {
  const { categories, chargement, erreur, modifier, basculerActive, supprimer } = useGestionCategories();

  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState<Filtre>('toutes');
  const [ouvertes, setOuvertes] = useState<Set<string>>(new Set());
  const [selection, setSelection] = useState<Categorie | null>(null);
  const [aSupprimer, setASupprimer] = useState<Categorie | null>(null);
  const [aDesactiver, setADesactiver] = useState<Categorie | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [suppressionEnCours, setSuppressionEnCours] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; texte: string } | null>(null);

  const annoncer = (type: 'success' | 'error', texte: string) => {
    setMessage({ type, texte });
    setTimeout(() => setMessage((m) => (m?.texte === texte ? null : m)), 4000);
  };

  /* ── Statistiques ── */
  const stats = useMemo(() => {
    const toutes = categories.flatMap((c) => [c, ...(c.sousCategories ?? [])]);
    return {
      principales: categories.length,
      sous: toutes.length - categories.length,
      desactivees: toutes.filter((c) => !c.active).length,
      vides: toutes.filter((c) => (c.nbProduits ?? 0) === 0 && !(c.sousCategories?.length)).length,
    };
  }, [categories]);

  /* ── Filtrage : une principale reste visible si l'une de ses sous-catégories correspond ── */
  const terme = sansAccents(recherche.trim());
  const filtrees = useMemo(() => categories
    .map((c): Categorie | null => {
      const sous = (c.sousCategories ?? []).filter((s) => correspond(s, filtre, terme));
      const elle = correspond(c, filtre, terme);
      if (!elle && !sous.length) return null;
      /* Principale retenue pour elle-même : on garde toutes ses sous-catégories si aucun filtre ne les vise */
      return { ...c, sousCategories: elle && !terme && filtre === 'toutes' ? c.sousCategories : sous };
    })
    .filter((c): c is Categorie => c !== null), [categories, filtre, terme]);

  /* En recherche ou filtre, les principales ayant des sous-catégories retenues sont dépliées */
  const ouvertesEffectives = useMemo(() => {
    if (!terme && filtre === 'toutes') return ouvertes;
    return new Set([...ouvertes, ...filtrees.filter((c) => c.sousCategories?.length).map((c) => c._id)]);
  }, [ouvertes, filtrees, terme, filtre]);

  const basculerOuverture = (id: string) => setOuvertes((prev) => {
    const s = new Set(prev);
    if (s.has(id)) s.delete(id); else s.add(id);
    return s;
  });
  const toutDeplier = ouvertes.size < categories.filter((c) => c.sousCategories?.length).length;
  const basculerTout = () => setOuvertes(toutDeplier ? new Set(categories.filter((c) => c.sousCategories?.length).map((c) => c._id)) : new Set());

  /* ── Actions ── */
  const lancerBascule = async (c: Categorie) => {
    setEnCours(c._id);
    try {
      annoncer('success', await basculerActive(c));
    } catch (e) {
      annoncer('error', e instanceof Error ? e.message : 'Action impossible.');
    } finally {
      setEnCours(null);
    }
  };

  /* Désactiver une principale qui a des sous-catégories actives : confirmation */
  const demanderBascule = (c: Categorie) => {
    if (c.active && !c.parent && c.sousCategories?.some((s) => s.active)) { setADesactiver(c); return; }
    void lancerBascule(c);
  };

  const enregistrer = async (id: string, donnees: Parameters<typeof modifier>[1]) => {
    const texte = await modifier(id, donnees);
    annoncer('success', texte);
    return texte;
  };

  const confirmerSuppression = async () => {
    if (!aSupprimer) return;
    setSuppressionEnCours(true);
    try {
      annoncer('success', await supprimer(aSupprimer._id));
      setSelection(null);
    } catch (e) {
      annoncer('error', e instanceof Error ? e.message : 'Suppression impossible.');
    } finally {
      setSuppressionEnCours(false);
      setASupprimer(null);
    }
  };

  return (
    <DispositionAdmin>
      <header className="mb-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-primary">Catégories</h1>
        <p className="text-sm text-[#74777d] mt-1">
          Créées par les vendeurs, modérées par vous : corrigez, réorganisez, masquez ou supprimez les catégories vides.
        </p>
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <CarteStatistique titre="Principales"     valeur={stats.principales} icone={LayoutGrid} couleur="primary" />
        <CarteStatistique titre="Sous-catégories" valeur={stats.sous}        icone={FolderTree} couleur="accent" />
        <CarteStatistique titre="Désactivées"     valeur={stats.desactivees} icone={EyeOff}     couleur="warning" />
        <CarteStatistique titre="Sans produit"    valeur={stats.vides}       icone={PackageX}   couleur="danger" />
      </div>

      {erreur && <div className="mb-4"><Alert variant="error">{erreur}</Alert></div>}
      {message && <div className="mb-4"><Alert variant={message.type}>{message.texte}</Alert></div>}

      {/* Barre d'outils */}
      <div className="bg-surface border border-gray-200 rounded-2xl shadow-sm p-3 sm:p-4 mb-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <ChampRecherche valeur={recherche} onChange={setRecherche} placeholder="Rechercher une catégorie…" />
          <button type="button" onClick={basculerTout} disabled={!!terme || filtre !== 'toutes'}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg border border-[#c4c6cd] text-sm font-semibold text-primary hover:bg-gray-50 disabled:opacity-40 cursor-pointer shrink-0">
            {toutDeplier ? <ChevronsUpDown size={16} /> : <ChevronsDownUp size={16} />}
            {toutDeplier ? 'Tout déplier' : 'Tout replier'}
          </button>
        </div>
        <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Filtrer">
          {FILTRES.map((f) => (
            <button key={f.valeur} type="button" role="tab" aria-selected={filtre === f.valeur} onClick={() => setFiltre(f.valeur)}
              className={`shrink-0 px-3.5 py-1.5 rounded-xl text-sm font-semibold cursor-pointer transition-colors ${
                filtre === f.valeur ? 'bg-primary text-white' : 'text-[#74777d] hover:bg-gray-100'
              }`}>
              {f.libelle}
            </button>
          ))}
        </div>
      </div>

      {/* Contenu */}
      {chargement ? (
        <div className="space-y-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-20 rounded-2xl bg-gray-100 animate-pulse" />)}</div>
      ) : categories.length === 0 ? (
        <EtatVide titre="Aucune catégorie" texte="Les vendeurs créent les catégories depuis leur espace, en ajoutant un produit." />
      ) : filtrees.length === 0 ? (
        <EtatVide titre="Aucun résultat" texte="Essayez un autre mot ou un autre filtre." />
      ) : (
        <ArbreCategories
          categories={filtrees}
          recherche={recherche.trim()}
          ouvertes={ouvertesEffectives}
          onBasculerOuverture={basculerOuverture}
          onModifier={setSelection}
          onBasculerActive={demanderBascule}
          enCours={enCours}
        />
      )}

      <ModalCategorie
        categorie={selection}
        parentsPossibles={categories.filter((c) => !c.parent && !c.orpheline)}
        onFermer={() => setSelection(null)}
        onEnregistrer={enregistrer}
        onDemanderSuppression={(c) => { setSelection(null); setASupprimer(c); }}
      />

      <ModalConfirmation
        ouvert={aSupprimer !== null}
        titre="Supprimer cette catégorie ?"
        description={`« ${aSupprimer?.nom ?? ''} » ne contient aucun produit. Elle sera supprimée définitivement.`}
        labelConfirmer="Supprimer" variante="danger" chargement={suppressionEnCours}
        onConfirmer={confirmerSuppression}
        onAnnuler={() => setASupprimer(null)}
      />

      <ModalConfirmation
        ouvert={aDesactiver !== null}
        titre={`Désactiver « ${aDesactiver?.nom ?? ''} » ?`}
        description={`Ses ${aDesactiver?.sousCategories?.filter((s) => s.active).length ?? 0} sous-catégorie(s) active(s) seront aussi désactivées. Elles disparaîtront du catalogue et n'accepteront plus de nouveaux produits. Les produits existants sont conservés.`}
        labelConfirmer="Désactiver" variante="warning"
        onConfirmer={() => { const c = aDesactiver; setADesactiver(null); if (c) void lancerBascule(c); }}
        onAnnuler={() => setADesactiver(null)}
      />
    </DispositionAdmin>
  );
}

function EtatVide({ titre, texte }: { titre: string; texte: string }) {
  return (
    <div className="flex flex-col items-center text-center py-20 bg-white rounded-2xl border border-gray-200">
      <div className="w-16 h-16 rounded-2xl bg-orange-50 flex items-center justify-center mb-4"><Tags size={28} className="text-accent" /></div>
      <p className="font-bold text-primary">{titre}</p>
      <p className="text-sm text-[#74777d] mt-1 max-w-xs">{texte}</p>
    </div>
  );
}
