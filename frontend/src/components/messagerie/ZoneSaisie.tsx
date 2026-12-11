import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, FileText, Image as IconeImage, Loader2, Paperclip, SendHorizonal, Smile, X } from 'lucide-react';
import type { PieceLocale, ProduitMessage } from '../../types/messagerie';
import type { NouveauMessage } from '../../hooks/messagerie/useFilConversation';
import CarteProduitMessage from './CarteProduitMessage';
import PanneauStickers from './PanneauStickers';
import { ACCEPT_DOCUMENTS, ACCEPT_PHOTOS, MAX_PIECES, formatTaille, libererApercus, preparerPieces } from './piecesJointes';

const LONGUEUR_MAX = 2000;

interface Props {
  onEnvoyer: (contenu: NouveauMessage) => Promise<void>;
  onSaisie: () => void;
  /** Produit joint au prochain message (arrivée depuis le bouton « Discuter ») */
  produitJoint?: ProduitMessage | null;
  onRetirerProduit?: () => void;
  /** Réponses rapides proposées tant que le champ est vide */
  suggestions?: string[];
  desactive?: boolean;
}

/** Appareil tactile : on propose alors « Appareil photo » (ouverture directe de la caméra) */
const estTactile = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/**
 * Zone de saisie : texte (hauteur automatique, Entrée pour envoyer, Maj+Entrée pour
 * aller à la ligne), pièces jointes (bouton, glisser-déposer, coller une image),
 * stickers et émojis.
 */
export default function ZoneSaisie({ onEnvoyer, onSaisie, produitJoint, onRetirerProduit, suggestions = [], desactive }: Props) {
  const [texte, setTexte] = useState('');
  const [pieces, setPieces] = useState<PieceLocale[]>([]);
  /** Nombre d'envois en cours (indicateur sur le bouton, sans bloquer la saisie) */
  const [envois, setEnvois] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [panneauOuvert, setPanneauOuvert] = useState(false);
  const [menuJoindre, setMenuJoindre] = useState(false);
  const [survol, setSurvol] = useState(false);
  const [tactile] = useState(estTactile);

  const champ = useRef<HTMLTextAreaElement>(null);
  const choixPhotos = useRef<HTMLInputElement>(null);
  const choixCamera = useRef<HTMLInputElement>(null);
  const choixDocuments = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  /* Aperçus encore dans le plateau en quittant la page : mémoire libérée */
  const piecesCourantes = useRef<PieceLocale[]>([]);
  useEffect(() => { piecesCourantes.current = pieces; }, [pieces]);
  useEffect(() => () => libererApercus(piecesCourantes.current), []);

  /* Hauteur automatique (jusqu'à ~6 lignes) */
  useEffect(() => {
    const el = champ.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [texte]);

  useEffect(() => { if (produitJoint) champ.current?.focus(); }, [produitJoint]);

  /* Menu « Joindre » : fermeture au clic extérieur ou avec Échap */
  useEffect(() => {
    if (!menuJoindre) return;
    const surClic = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node)) setMenuJoindre(false); };
    const surTouche = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuJoindre(false); };
    document.addEventListener('pointerdown', surClic);
    document.addEventListener('keydown', surTouche);
    return () => {
      document.removeEventListener('pointerdown', surClic);
      document.removeEventListener('keydown', surTouche);
    };
  }, [menuJoindre]);

  const ajouterFichiers = (fichiers: File[]) => {
    if (!fichiers.length || desactive) return;
    const { pieces: nouvelles, erreur: refus } = preparerPieces(fichiers, MAX_PIECES - pieces.length);
    setErreur(refus);
    if (nouvelles.length) setPieces([...pieces, ...nouvelles]);
  };

  const retirerPiece = (id: string) => {
    libererApercus(pieces.filter((p) => p.id === id));
    setPieces(pieces.filter((p) => p.id !== id));
  };

  const surChoixFichiers = (e: React.ChangeEvent<HTMLInputElement>) => {
    ajouterFichiers(Array.from(e.target.files ?? []));
    e.target.value = ''; // permet de rechoisir le même fichier
    setMenuJoindre(false);
  };

  /*
   * Envoi non bloquant : le message apparaît aussitôt dans le fil (avec la progression
   * des fichiers) et l'on peut continuer d'écrire. Un échec est signalé ici et sur le
   * message, qui propose « renvoyer ».
   */
  const envoyerContenu = async (contenu: NouveauMessage) => {
    setErreur(null);
    setEnvois((n) => n + 1);
    try {
      await onEnvoyer(contenu);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Le message n'a pas pu être envoyé.");
    } finally {
      setEnvois((n) => n - 1);
    }
  };

  const envoyer = (contenu = texte) => {
    if ((!contenu.trim() && !produitJoint && pieces.length === 0) || desactive) return;
    const aEnvoyer = pieces;
    setTexte('');
    setPieces([]); // les fichiers passent au message (aperçu, renvoi en cas d'échec)
    setPanneauOuvert(false);
    champ.current?.focus();
    void envoyerContenu({ texte: contenu, produit: produitJoint ?? null, pieces: aEnvoyer });
  };

  const envoyerSticker = (id: string) => {
    if (desactive) return;
    setPanneauOuvert(false);
    void envoyerContenu({ sticker: id });
  };

  /* Émoji inséré à la position du curseur */
  const insererEmoji = (emoji: string) => {
    const el = champ.current;
    const debut = el?.selectionStart ?? texte.length;
    const fin = el?.selectionEnd ?? texte.length;
    const suivant = (texte.slice(0, debut) + emoji + texte.slice(fin)).slice(0, LONGUEUR_MAX);
    setTexte(suivant);
    onSaisie();
    requestAnimationFrame(() => {
      el?.focus();
      const position = Math.min(debut + emoji.length, suivant.length);
      el?.setSelectionRange(position, position);
    });
  };

  const surTouche = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      envoyer();
    }
  };

  /* Coller une capture d'écran ou une photo depuis le presse-papiers */
  const surCollage = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const fichiers = Array.from(e.clipboardData.files);
    if (fichiers.length) {
      e.preventDefault();
      ajouterFichiers(fichiers);
    }
  };

  /* Glisser-déposer (ordinateur) */
  const surDepot = (e: React.DragEvent) => {
    e.preventDefault();
    setSurvol(false);
    ajouterFichiers(Array.from(e.dataTransfer.files));
  };
  const surSurvol = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    if (!survol) setSurvol(true);
  };

  const fermerPanneau = useCallback(() => setPanneauOuvert(false), []);

  const peutEnvoyer = (!!texte.trim() || !!produitJoint || pieces.length > 0) && !desactive;
  const enCours = envois > 0 && !peutEnvoyer;
  const complet = pieces.length >= MAX_PIECES;

  return (
    <div
      className={`relative border-t border-gray-100 bg-white px-3 sm:px-4 py-3 space-y-2 transition-colors ${survol ? 'bg-orange-50/60' : ''}`}
      onDragOver={surSurvol}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setSurvol(false); }}
      onDrop={surDepot}
    >
      {survol && (
        <div className="pointer-events-none absolute inset-1 z-10 rounded-2xl border-2 border-dashed border-[#FC7701] bg-orange-50/90 flex items-center justify-center">
          <p className="text-sm font-bold text-[#FC7701]">Déposez vos photos ou documents ici</p>
        </div>
      )}

      {panneauOuvert && (
        <PanneauStickers onSticker={envoyerSticker} onEmoji={insererEmoji} onFermer={fermerPanneau} />
      )}

      {produitJoint && (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 mb-1.5">Produit joint au message</p>
          <CarteProduitMessage produit={produitJoint} onRetirer={onRetirerProduit} />
        </div>
      )}

      {/* Plateau des fichiers à envoyer */}
      {pieces.length > 0 && (
        <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="Fichiers joints">
          {pieces.map((p) => (
            <li key={p.id} className="relative shrink-0">
              {p.genre === 'image' && p.apercu ? (
                <img src={p.apercu} alt={p.fichier.name} className="w-16 h-16 rounded-xl object-cover border border-gray-200" />
              ) : (
                <div className="w-40 h-16 rounded-xl border border-gray-200 bg-gray-50 flex items-center gap-2 px-2.5">
                  <FileText size={22} className="text-[#FC7701] shrink-0" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-[#011023] truncate">{p.fichier.name}</span>
                    <span className="block text-[10px] text-gray-400">{formatTaille(p.fichier.size)}</span>
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => retirerPiece(p.id)}
                aria-label={`Retirer ${p.fichier.name}`}
                className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#011023] text-white flex items-center justify-center shadow cursor-pointer hover:bg-red-600"
              >
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {suggestions.length > 0 && !texte && pieces.length === 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => envoyer(s)}
              disabled={desactive}
              className="shrink-0 text-xs font-medium text-[#011023] bg-orange-50 border border-[#FC7701]/30 hover:bg-orange-100 rounded-full px-3 py-1.5 transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {erreur && <p className="text-xs text-red-600" role="alert">{erreur}</p>}

      <div className="flex items-end gap-1.5 sm:gap-2">
        {/* Joindre */}
        <div ref={menu} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuJoindre((o) => !o)}
            disabled={desactive || complet}
            aria-label="Joindre une photo ou un fichier"
            aria-haspopup="menu"
            aria-expanded={menuJoindre}
            title={complet ? `${MAX_PIECES} fichiers maximum` : 'Joindre une photo ou un fichier'}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              menuJoindre ? 'bg-orange-50 text-[#FC7701]' : 'text-gray-500 hover:bg-gray-100 hover:text-[#011023]'
            }`}
          >
            <Paperclip size={19} />
          </button>
          {menuJoindre && (
            <div role="menu" className="absolute bottom-12 left-0 z-20 w-52 rounded-2xl border border-gray-100 bg-white shadow-lg p-1.5">
              <ElementMenu icone={<IconeImage size={17} />} libelle="Photos" detail="Galerie ou fichiers" onClick={() => choixPhotos.current?.click()} />
              {tactile && (
                <ElementMenu icone={<Camera size={17} />} libelle="Appareil photo" detail="Prendre une photo" onClick={() => choixCamera.current?.click()} />
              )}
              <ElementMenu icone={<FileText size={17} />} libelle="Document" detail="PDF, Word, Excel, texte" onClick={() => choixDocuments.current?.click()} />
            </div>
          )}
          <input ref={choixPhotos} type="file" accept={ACCEPT_PHOTOS} multiple hidden onChange={surChoixFichiers} />
          <input ref={choixCamera} type="file" accept={ACCEPT_PHOTOS} capture="environment" hidden onChange={surChoixFichiers} />
          <input ref={choixDocuments} type="file" accept={ACCEPT_DOCUMENTS} multiple hidden onChange={surChoixFichiers} />
        </div>

        {/* Texte + bouton stickers dans le champ */}
        <div className="relative flex-1 min-w-0">
          <textarea
            ref={champ}
            value={texte}
            onChange={(e) => { setTexte(e.target.value.slice(0, LONGUEUR_MAX)); onSaisie(); }}
            onKeyDown={surTouche}
            onPaste={surCollage}
            rows={1}
            disabled={desactive}
            placeholder={pieces.length ? 'Ajoutez une légende…' : 'Écrivez votre message…'}
            aria-label="Votre message"
            className="block w-full resize-none pl-4 pr-11 py-2.5 rounded-2xl bg-gray-50 border border-gray-200 text-sm leading-relaxed focus:outline-none focus:bg-white focus:border-[#FC7701] focus:ring-2 focus:ring-[#FC7701]/15 max-h-40"
          />
          <button
            type="button"
            data-ouvre-stickers
            onClick={() => setPanneauOuvert((o) => !o)}
            disabled={desactive}
            aria-label="Stickers et émojis"
            aria-expanded={panneauOuvert}
            className={`absolute right-1.5 bottom-1.5 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 ${
              panneauOuvert ? 'text-[#FC7701] bg-orange-50' : 'text-gray-400 hover:text-[#FC7701]'
            }`}
          >
            <Smile size={19} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => envoyer()}
          disabled={!peutEnvoyer}
          aria-label="Envoyer"
          className="w-11 h-11 rounded-full bg-[#FC7701] hover:bg-[#e06900] text-white flex items-center justify-center shrink-0 transition-all disabled:opacity-40 disabled:cursor-not-allowed enabled:hover:scale-105 cursor-pointer"
        >
          {enCours ? <Loader2 size={18} className="animate-spin" /> : <SendHorizonal size={18} />}
        </button>
      </div>
      {texte.length > LONGUEUR_MAX * 0.9 && <p className="text-[11px] text-right text-gray-400">{texte.length}/{LONGUEUR_MAX}</p>}
    </div>
  );
}

function ElementMenu({ icone, libelle, detail, onClick }: { icone: React.ReactNode; libelle: string; detail: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-left hover:bg-gray-50 cursor-pointer"
    >
      <span className="w-8 h-8 rounded-full bg-orange-50 text-[#FC7701] flex items-center justify-center shrink-0">{icone}</span>
      <span>
        <span className="block text-sm font-semibold text-[#011023]">{libelle}</span>
        <span className="block text-[11px] text-gray-400">{detail}</span>
      </span>
    </button>
  );
}
