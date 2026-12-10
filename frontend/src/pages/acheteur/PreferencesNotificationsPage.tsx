import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell, ChevronRight, Loader2, Mail, MessageCircle, Sparkles, Star, Store, Tag, X,
} from 'lucide-react';
import AcheteurLayout from '../../components/acheteur/layout/AcheteurLayout';
import {
  getPreferencesNotifications,
  modifierPreferencesNotifications,
  type CanalNotification,
  type CategorieNotification,
  type PreferencesNotifications,
} from '../../services/messagerieService';
import {
  getBoutiquesSuivies,
  lienBoutique,
  nePlusSuivreBoutique,
  type BoutiqueSuivie,
} from '../../services/acheteur/acheteurBoutiqueService';

const CATEGORIES: { id: CategorieNotification; titre: string; description: string; icone: React.ReactNode }[] = [
  { id: 'messages',   titre: 'Messages',            icone: <MessageCircle size={18} />, description: 'Nouveau message d’une boutique ou d’un client. L’e-mail n’est envoyé que si vous n’êtes pas connecté.' },
  { id: 'avis',       titre: 'Avis',                icone: <Star size={18} />,          description: 'Nouvel avis sur vos produits, réponse d’une boutique à votre avis.' },
  { id: 'promotions', titre: 'Promotions & stock',  icone: <Tag size={18} />,           description: 'Baisse de prix ou retour en stock d’un produit de vos favoris.' },
  { id: 'nouveautes', titre: 'Nouveautés',          icone: <Sparkles size={18} />,      description: 'Nouveaux produits des boutiques que vous suivez ou appréciez.' },
];

/** Préférences de notification et boutiques suivies — /mon-compte/notifications */
export default function PreferencesNotificationsPage() {
  const [preferences, setPreferences] = useState<PreferencesNotifications | null>(null);
  const [canaux, setCanaux] = useState<Record<CategorieNotification, CanalNotification[]> | null>(null);
  const [boutiques, setBoutiques] = useState<BoutiqueSuivie[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enregistre, setEnregistre] = useState<string | null>(null);
  const [retrait, setRetrait] = useState<string | null>(null);

  useEffect(() => {
    let annule = false;
    Promise.all([getPreferencesNotifications(), getBoutiquesSuivies()])
      .then(([p, b]) => {
        if (annule) return;
        setPreferences(p.preferences);
        setCanaux(p.canaux);
        setBoutiques(b);
      })
      .catch((e) => { if (!annule) setErreur(e instanceof Error ? e.message : 'Impossible de charger vos préférences.'); })
      .finally(() => { if (!annule) setChargement(false); });
    return () => { annule = true; };
  }, []);

  /* Disparition du message « Enregistré » */
  useEffect(() => {
    if (!enregistre) return;
    const t = setTimeout(() => setEnregistre(null), 2500);
    return () => clearTimeout(t);
  }, [enregistre]);

  /* Bascule optimiste : l'interrupteur réagit tout de suite, retour arrière si échec */
  const basculer = async (categorie: CategorieNotification, canal: CanalNotification) => {
    if (!preferences) return;
    const precedent = preferences;
    const valeur = !preferences[categorie][canal];
    setPreferences({ ...preferences, [categorie]: { ...preferences[categorie], [canal]: valeur } });
    setErreur(null);
    try {
      setPreferences(await modifierPreferencesNotifications({ [categorie]: { [canal]: valeur } }));
      setEnregistre(`${categorie}-${canal}`);
    } catch (e) {
      setPreferences(precedent);
      setErreur(e instanceof Error ? e.message : 'Enregistrement impossible.');
    }
  };

  const retirer = async (b: BoutiqueSuivie) => {
    setRetrait(b._id);
    try {
      await nePlusSuivreBoutique(b.slug);
      setBoutiques((liste) => liste.filter((x) => x._id !== b._id));
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Action impossible.');
    } finally {
      setRetrait(null);
    }
  };

  return (
    <AcheteurLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <nav aria-label="Fil d'Ariane" className="flex items-center gap-1 text-xs text-gray-500 mb-3">
          <Link to="/mon-compte" className="hover:text-[#FC7701]">Mon compte</Link>
          <ChevronRight size={12} />
          <span className="text-gray-700 font-medium">Notifications</span>
        </nav>
        <header className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-black text-[#011023]">Notifications</h1>
          <p className="text-sm text-gray-500 mt-1">
            Choisissez ce que vous recevez. Les informations sur vos commandes et votre compte sont toujours envoyées.
          </p>
        </header>

        {erreur && (
          <p role="alert" className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{erreur}</p>
        )}

        {chargement ? (
          <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[#FC7701]" /></div>
        ) : preferences && canaux && (
          <>
            <section className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden mb-8">
              <div className="hidden sm:grid grid-cols-[1fr_90px_90px] gap-2 px-5 py-3 border-b border-gray-100 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                <span>Catégorie</span>
                <span className="flex items-center justify-center gap-1"><Bell size={12} /> Site</span>
                <span className="flex items-center justify-center gap-1"><Mail size={12} /> E-mail</span>
              </div>
              <ul className="divide-y divide-gray-50">
                {CATEGORIES.map((c) => (
                  <li key={c.id} className="grid grid-cols-1 sm:grid-cols-[1fr_90px_90px] gap-3 sm:gap-2 px-5 py-4 items-center">
                    <div className="flex gap-3">
                      <span className="w-9 h-9 rounded-xl bg-orange-50 text-[#FC7701] flex items-center justify-center shrink-0">{c.icone}</span>
                      <div>
                        <p className="text-sm font-semibold text-[#011023]">{c.titre}</p>
                        <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{c.description}</p>
                      </div>
                    </div>
                    {(['app', 'email'] as CanalNotification[]).map((canal) => (
                      <div key={canal} className="flex sm:justify-center items-center gap-2 pl-12 sm:pl-0">
                        <span className="sm:hidden text-xs text-gray-500 w-14">{canal === 'app' ? 'Site' : 'E-mail'}</span>
                        {canaux[c.id].includes(canal) ? (
                          <Interrupteur
                            actif={!!preferences[c.id][canal]}
                            onChange={() => basculer(c.id, canal)}
                            libelle={`${c.titre} — ${canal === 'app' ? 'sur le site' : 'par e-mail'}`}
                            confirme={enregistre === `${c.id}-${canal}`}
                          />
                        ) : (
                          <span className="text-xs text-gray-300" title="Non proposé pour cette catégorie">—</span>
                        )}
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-bold text-[#011023] mb-1">Boutiques suivies</h2>
              <p className="text-sm text-gray-500 mb-4">Vous êtes prévenu de leurs nouveaux produits (catégorie « Nouveautés »).</p>
              {boutiques.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                  Vous ne suivez encore aucune boutique.{' '}
                  <Link to="/boutiques" className="text-[#FC7701] font-semibold hover:underline">Découvrir les boutiques</Link>
                </div>
              ) : (
                <ul className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-50">
                  {boutiques.map((b) => (
                    <li key={b._id} className="flex items-center gap-3 px-4 py-3">
                      <span className="w-10 h-10 rounded-xl bg-gray-50 overflow-hidden flex items-center justify-center shrink-0">
                        {b.logo ? <img src={b.logo} alt="" className="w-full h-full object-cover" /> : <Store size={18} className="text-gray-300" />}
                      </span>
                      <Link to={lienBoutique(b)} className="flex-1 min-w-0 group">
                        <p className="text-sm font-semibold text-[#011023] truncate group-hover:text-[#FC7701]">{b.nomEntreprise}</p>
                        {b.ville && <p className="text-xs text-gray-400">{b.ville}</p>}
                      </Link>
                      <button
                        type="button"
                        onClick={() => retirer(b)}
                        disabled={retrait === b._id}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        {retrait === b._id ? <Loader2 size={13} className="animate-spin" /> : <X size={13} />}
                        Ne plus suivre
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </AcheteurLayout>
  );
}

function Interrupteur({ actif, onChange, libelle, confirme }: { actif: boolean; onChange: () => void; libelle: string; confirme: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={actif}
        aria-label={libelle}
        onClick={onChange}
        className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FC7701]/40 ${actif ? 'bg-[#FC7701]' : 'bg-gray-200'}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${actif ? 'translate-x-5' : ''}`} />
      </button>
      <span className={`text-[10px] text-green-600 transition-opacity ${confirme ? 'opacity-100' : 'opacity-0'}`} aria-live="polite">
        {confirme ? '✓' : ''}
      </span>
    </span>
  );
}
