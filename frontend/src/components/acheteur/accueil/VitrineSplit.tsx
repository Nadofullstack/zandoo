import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useInView } from 'framer-motion';
import { ArrowRight, BadgeCheck, Headphones, ShieldCheck, Store, Truck } from 'lucide-react';
import type { ProduitPromotion, PublicitePublique } from '../../../types/acheteur';
import { formatPrix } from '../commandes/configCommandes';
import CarrouselPublicitaire from './CarrouselPublicitaire';
import LienPublicite from './LienPublicite';
import { EASE_SORTIE } from './animations';

interface Props {
  /** Campagnes « Carrousel (grand visuel) » */
  carrousel: PublicitePublique[];
  /** Campagnes « Encart à droite » */
  encarts: PublicitePublique[];
  /** Meilleure promotion du moment, pour compléter les encarts */
  promotion?: ProduitPromotion;
  onVue: (id: string) => void;
  onClic: (id: string) => void;
}

const DUREE_ROTATION_MS = 8000;

const GARANTIES = [
  { icone: ShieldCheck, titre: 'Paiement sécurisé', texte: 'Mobile Money et carte' },
  { icone: BadgeCheck,  titre: 'Vendeurs vérifiés', texte: 'Boutiques contrôlées' },
  { icone: Truck,       titre: 'Livraison suivie',  texte: 'Du vendeur à votre porte' },
  { icone: Headphones,  titre: 'Support réactif',   texte: 'Une équipe à votre écoute' },
];

/**
 * Haut de l'accueil, disposition « split » (façon grandes marketplaces) :
 * grand carrousel défilant à gauche, deux encarts empilés à droite
 * (côte à côte sous le carrousel sur mobile), bande de garanties dessous.
 */
export default function VitrineSplit({ carrousel, encarts, promotion, onVue, onClic }: Props) {
  /* Sans campagne « carrousel », les encarts défilent dans le grand visuel */
  const diapos = carrousel.length ? carrousel : encarts;
  const encartsPub = carrousel.length ? encarts : [];

  /* Encarts : 2 visibles, rotation par paire s'il y en a plus */
  const [paire, setPaire] = useState(0);
  const nbPaires = Math.ceil(encartsPub.length / 2);
  useEffect(() => {
    if (nbPaires < 2) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') setPaire((p) => (p + 1) % nbPaires);
    }, DUREE_ROTATION_MS);
    return () => clearInterval(t);
  }, [nbPaires]);

  const visibles = encartsPub.slice(paire * 2, paire * 2 + 2);
  /* Complète avec des encarts maison pour toujours avoir 2 cases remplies */
  const cases: { cle: string; contenu: React.ReactNode }[] = visibles.map((p) => ({
    cle: p._id, contenu: <EncartPublicite publicite={p} onVue={onVue} onClic={onClic} />,
  }));
  if (cases.length < 2 && promotion) cases.push({ cle: 'promo', contenu: <EncartPromotion produit={promotion} /> });
  if (cases.length < 2) cases.push({ cle: 'vendeur', contenu: <EncartVendeur /> });

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-4 sm:pt-6" aria-label="À la une">
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px] lg:h-[380px] xl:h-[420px]">
        <div className="min-w-0 lg:h-full">
          <CarrouselPublicitaire publicites={diapos} onVue={onVue} onClic={onClic} integre />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-1 lg:grid-rows-2 gap-3 sm:gap-4 h-[150px] min-[420px]:h-[170px] sm:h-[200px] lg:h-full">
          {cases.map((c, i) => (
            <motion.div
              key={c.cle}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE_SORTIE, delay: i * 0.08 }}
              className="min-h-0 min-w-0"
            >
              {c.contenu}
            </motion.div>
          ))}
        </div>
      </div>

      {/* Garanties */}
      <ul className="mt-3 sm:mt-4 grid grid-cols-2 lg:grid-cols-4 gap-px rounded-2xl overflow-hidden border border-gray-100 bg-gray-100">
        {GARANTIES.map(({ icone: Icone, titre, texte }) => (
          <li key={titre} className="flex items-center gap-3 bg-white px-3 sm:px-5 py-3 sm:py-4">
            <span className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-orange-50 text-[#FC7701] flex items-center justify-center"><Icone size={19} /></span>
            <span className="min-w-0">
              <span className="block text-xs sm:text-sm font-bold text-[#011023] truncate">{titre}</span>
              <span className="block text-[11px] sm:text-xs text-gray-500 truncate">{texte}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── Encarts ─────────────────────────────────────────────────────────────── */

const CLASSE_ENCART = 'group relative block h-full w-full overflow-hidden rounded-2xl sm:rounded-3xl';

/** Campagne « Encart à droite » ; impression comptée quand elle est réellement visible */
function EncartPublicite({ publicite: p, onVue, onClic }: { publicite: PublicitePublique; onVue: (id: string) => void; onClic: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const enVue = useInView(ref, { amount: 0.5 });
  useEffect(() => { if (enVue) onVue(p._id); }, [enVue, p._id, onVue]);

  const aDuTexte = !!(p.accroche || p.libelleBouton);

  return (
    <div ref={ref} className="h-full">
      <LienPublicite lien={p.lien} onClic={() => onClic(p._id)} libelle={p.accroche || p.texteAlt} className={`${CLASSE_ENCART} bg-[#011023]`}>
        <img src={p.imageUrl} alt={p.texteAlt} loading="lazy" draggable={false}
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
        {aDuTexte && <div className="absolute inset-0 bg-gradient-to-t from-[#011023]/85 via-[#011023]/20 to-transparent" aria-hidden="true" />}
        <span className="absolute top-2 right-2 text-[9px] font-semibold uppercase tracking-wider text-white/80 bg-black/30 backdrop-blur px-1.5 py-0.5 rounded-full">
          Sponsorisé
        </span>
        {aDuTexte && (
          <span className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
            {p.accroche && <span className="block text-sm sm:text-base font-extrabold text-white leading-tight line-clamp-2">{p.accroche}</span>}
            <span className="mt-1 inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-[#FC7701]">
              {p.libelleBouton || 'Découvrir'} <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </span>
        )}
      </LienPublicite>
    </div>
  );
}

/** Meilleure promotion du moment */
function EncartPromotion({ produit }: { produit: ProduitPromotion }) {
  return (
    <Link to={`/produit/${produit.slug}`} className={`${CLASSE_ENCART} bg-gradient-to-br from-[#FFF4EA] to-[#FFE2C7]`}>
      <span className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10">
        <span className="block text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#FC7701]">Promo du moment</span>
        <span className="block text-2xl sm:text-3xl font-black text-[#011023] leading-none mt-1">-{Math.round(produit.remise)}%</span>
      </span>
      {produit.photoCouverture && (
        <img src={produit.photoCouverture} alt="" loading="lazy"
          className="absolute right-0 bottom-0 w-[58%] h-[72%] object-contain drop-shadow-xl transition-transform duration-500 group-hover:scale-105 group-hover:-rotate-2" />
      )}
      <span className="absolute left-3 sm:left-4 bottom-3 sm:bottom-4 max-w-[48%]">
        <span className="block text-[11px] sm:text-xs font-semibold text-[#011023] line-clamp-2">{produit.nom}</span>
        <span className="block text-sm sm:text-base font-black text-[#FC7701]">{formatPrix(produit.prixPromotionnel ?? produit.prix)}</span>
      </span>
    </Link>
  );
}

/** Appel à devenir vendeur */
function EncartVendeur() {
  return (
    <Link to="/devenir-vendeur" className={`${CLASSE_ENCART} bg-[#011023]`}>
      <span className="absolute -right-8 -bottom-8 w-32 h-32 rounded-full bg-[#FC7701]/25 blur-2xl" aria-hidden="true" />
      <Store size={72} className="absolute right-3 bottom-3 text-white/[0.07]" aria-hidden="true" />
      <span className="relative flex flex-col h-full p-3 sm:p-5">
        <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#FC7701]">Vendeurs</span>
        <span className="mt-1 text-sm sm:text-lg font-extrabold text-white leading-tight">Ouvrez votre boutique sur ZANDOO</span>
        <span className="mt-auto inline-flex items-center gap-1 text-[11px] sm:text-sm font-bold text-white">
          Commencer <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
        </span>
      </span>
    </Link>
  );
}
