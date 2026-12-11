import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ChevronRight, Loader2, Package, PenLine } from 'lucide-react';
import type { Categorie } from '../../../types/admin';
import { VisuelCategorie } from './FormulaireCategorie';

interface Props {
  categories: Categorie[];
  /** Terme recherché (surligné dans les noms) */
  recherche: string;
  ouvertes: Set<string>;
  onBasculerOuverture: (id: string) => void;
  onModifier: (categorie: Categorie) => void;
  onBasculerActive: (categorie: Categorie) => void;
  /** Catégorie dont l'activation est en cours d'enregistrement */
  enCours: string | null;
}

/** Met en évidence le terme recherché dans un texte */
function Surligne({ texte, terme }: { texte: string; terme: string }) {
  if (!terme) return <>{texte}</>;
  const i = texte.toLowerCase().indexOf(terme.toLowerCase());
  if (i === -1) return <>{texte}</>;
  return (
    <>
      {texte.slice(0, i)}
      <mark className="bg-orange-100 text-inherit rounded px-0.5">{texte.slice(i, i + terme.length)}</mark>
      {texte.slice(i + terme.length)}
    </>
  );
}

/** Interrupteur active / désactivée */
function Interrupteur({ actif, enCours, libelle, onClick }: { actif: boolean; enCours: boolean; libelle: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={actif}
      aria-label={libelle}
      title={actif ? 'Active — cliquer pour désactiver' : 'Désactivée — cliquer pour activer'}
      onClick={onClick}
      disabled={enCours}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:cursor-wait ${
        actif ? 'bg-green-500' : 'bg-gray-300'
      }`}
    >
      <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow transition-transform ${actif ? 'translate-x-5' : 'translate-x-0.5'}`}>
        {enCours && <Loader2 size={12} className="animate-spin text-gray-400" />}
      </span>
    </button>
  );
}

function Compteur({ valeur, libelle }: { valeur: number; libelle: string }) {
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${valeur ? 'text-primary' : 'text-gray-400'}`} title={libelle}>
      <Package size={13} className={valeur ? 'text-accent' : ''} /> {valeur.toLocaleString('fr-FR')}
      <span className="sr-only">{libelle}</span>
    </span>
  );
}

/**
 * Arbre des catégories : une carte par catégorie principale, sous-catégories
 * dépliables. Clic sur une ligne = fiche de modération ; interrupteur = activer
 * ou désactiver sans ouvrir la fiche.
 */
export default function ArbreCategories({ categories, recherche, ouvertes, onBasculerOuverture, onModifier, onBasculerActive, enCours }: Props) {
  return (
    <ul className="space-y-3" aria-label="Catégories">
      {categories.map((cat) => {
        const sous = cat.sousCategories ?? [];
        const ouverte = ouvertes.has(cat._id);
        const total = cat.nbProduitsTotal ?? cat.nbProduits ?? 0;

        return (
          <li key={cat._id} className={`rounded-2xl border bg-white transition-shadow hover:shadow-md hover:shadow-gray-200/60 ${cat.active ? 'border-gray-200' : 'border-dashed border-gray-300'}`}>
            <div className="flex items-center gap-2 sm:gap-3 p-3 sm:p-4">
              <button
                type="button"
                onClick={() => onBasculerOuverture(cat._id)}
                disabled={!sous.length}
                aria-expanded={sous.length ? ouverte : undefined}
                aria-label={sous.length ? `${ouverte ? 'Replier' : 'Déplier'} ${cat.nom}` : undefined}
                className="w-7 h-7 shrink-0 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-primary cursor-pointer disabled:invisible"
              >
                <ChevronRight size={17} className={`transition-transform duration-200 ${ouverte ? 'rotate-90' : ''}`} />
              </button>

              <button type="button" onClick={() => onModifier(cat)} className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer group">
                <VisuelCategorie categorie={cat} taille="md" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className={`font-bold truncate group-hover:text-accent transition-colors ${cat.active ? 'text-primary' : 'text-gray-500'}`}>
                      <Surligne texte={cat.nom} terme={recherche} />
                    </span>
                    {!cat.active && <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">Désactivée</span>}
                    {cat.orpheline && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">
                        <AlertTriangle size={11} /> Parent supprimé
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-gray-400 truncate">
                    /{cat.slug}
                    {sous.length > 0 && <> · {sous.length} sous-catégorie{sous.length > 1 ? 's' : ''}</>}
                    {cat.description && <span className="hidden md:inline"> · {cat.description}</span>}
                  </span>
                </span>
              </button>

              <Compteur valeur={total} libelle="produits" />
              <Interrupteur actif={cat.active} enCours={enCours === cat._id} libelle={`Activer ${cat.nom}`} onClick={() => onBasculerActive(cat)} />
              <button type="button" onClick={() => onModifier(cat)} aria-label={`Modifier ${cat.nom}`}
                className="hidden sm:flex w-9 h-9 rounded-xl items-center justify-center text-primary hover:bg-primary/10 cursor-pointer">
                <PenLine size={16} />
              </button>
            </div>

            <AnimatePresence initial={false}>
              {ouverte && sous.length > 0 && (
                <motion.ul
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="overflow-hidden border-t border-gray-100 bg-gray-50/50 rounded-b-2xl"
                >
                  {sous.map((sc) => (
                    <li key={sc._id} className="flex items-center gap-2 sm:gap-3 pl-6 sm:pl-14 pr-3 sm:pr-4 py-2.5 border-b border-gray-100 last:border-b-0">
                      <span className="w-3 h-px bg-gray-300 shrink-0" aria-hidden="true" />
                      <button type="button" onClick={() => onModifier(sc)} className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer group">
                        <VisuelCategorie categorie={sc} taille="sm" />
                        <span className="min-w-0">
                          <span className={`block text-sm font-semibold truncate group-hover:text-accent transition-colors ${sc.active ? 'text-primary' : 'text-gray-500'}`}>
                            <Surligne texte={sc.nom} terme={recherche} />
                            {!sc.active && <span className="ml-2 text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">Désactivée</span>}
                          </span>
                          <span className="block text-[11px] text-gray-400 truncate">/{sc.slug}</span>
                        </span>
                      </button>
                      <Compteur valeur={sc.nbProduits ?? 0} libelle="produits" />
                      <Interrupteur actif={sc.active} enCours={enCours === sc._id} libelle={`Activer ${sc.nom}`} onClick={() => onBasculerActive(sc)} />
                      <button type="button" onClick={() => onModifier(sc)} aria-label={`Modifier ${sc.nom}`}
                        className="hidden sm:flex w-8 h-8 rounded-lg items-center justify-center text-primary hover:bg-primary/10 cursor-pointer">
                        <PenLine size={15} />
                      </button>
                    </li>
                  ))}
                </motion.ul>
              )}
            </AnimatePresence>
          </li>
        );
      })}
    </ul>
  );
}
