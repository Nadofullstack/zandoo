import type { ReactNode } from 'react';

/**
 * Rendu d'un Markdown simple en éléments React — sans jamais injecter de HTML.
 *
 * Pris en charge :
 *   ## Titre, ### Sous-titre
 *   **gras**, *italique*
 *   - liste à puces, 1. liste numérotée
 *   > citation
 *   [texte](https://lien)  — liens http(s) uniquement, ouverts dans un nouvel onglet
 *   ligne vide = nouveau paragraphe
 *
 * Tout le reste (y compris d'éventuelles balises HTML) s'affiche comme du texte :
 * aucun risque d'injection de script, même si le contenu provient d'un tiers.
 */

const MOTIF_EN_LIGNE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\([^)\s]+\))/g;

function lienSur(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

function enLigne(texte: string, cle: string): ReactNode[] {
  return texte.split(MOTIF_EN_LIGNE).filter(Boolean).map((morceau, i) => {
    const k = `${cle}-${i}`;
    if (morceau.startsWith('**') && morceau.endsWith('**') && morceau.length > 4) {
      return <strong key={k} className="font-bold">{morceau.slice(2, -2)}</strong>;
    }
    if (morceau.startsWith('*') && morceau.endsWith('*') && morceau.length > 2) {
      return <em key={k}>{morceau.slice(1, -1)}</em>;
    }
    const lien = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(morceau);
    if (lien) {
      const url = lienSur(lien[2]);
      return url
        ? <a key={k} href={url} target="_blank" rel="noopener noreferrer nofollow" className="text-accent font-semibold underline underline-offset-2">{lien[1]}</a>
        : <span key={k}>{lien[1]}</span>;
    }
    return <span key={k}>{morceau}</span>;
  });
}

export function rendreMarkdown(source: string): ReactNode[] {
  const blocs: ReactNode[] = [];
  const lignes = source.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;

  while (i < lignes.length) {
    const ligne = lignes[i];
    const cle = `b${i}`;

    if (!ligne.trim()) { i += 1; continue; }

    const titre = /^(#{2,3})\s+(.+)$/.exec(ligne);
    if (titre) {
      blocs.push(titre[1].length === 2
        ? <h2 key={cle} className="text-xl font-extrabold text-primary mt-6 mb-2">{enLigne(titre[2], cle)}</h2>
        : <h3 key={cle} className="text-lg font-bold text-primary mt-5 mb-1.5">{enLigne(titre[2], cle)}</h3>);
      i += 1;
      continue;
    }

    if (/^\s*[-*]\s+/.test(ligne) || /^\s*\d+[.)]\s+/.test(ligne)) {
      const numerotee = /^\s*\d+[.)]\s+/.test(ligne);
      const motif = numerotee ? /^\s*\d+[.)]\s+/ : /^\s*[-*]\s+/;
      const elements: ReactNode[] = [];
      while (i < lignes.length && motif.test(lignes[i])) {
        elements.push(<li key={`${cle}-${i}`}>{enLigne(lignes[i].replace(motif, ''), `${cle}-${i}`)}</li>);
        i += 1;
      }
      blocs.push(numerotee
        ? <ol key={cle} className="list-decimal pl-6 my-3 space-y-1">{elements}</ol>
        : <ul key={cle} className="list-disc pl-6 my-3 space-y-1">{elements}</ul>);
      continue;
    }

    if (ligne.startsWith('>')) {
      const citation: string[] = [];
      while (i < lignes.length && lignes[i].startsWith('>')) {
        citation.push(lignes[i].replace(/^>\s?/, ''));
        i += 1;
      }
      blocs.push(
        <blockquote key={cle} className="border-l-4 border-accent/60 bg-orange-50/50 pl-4 py-2 my-3 italic text-gray-700">
          {enLigne(citation.join(' '), cle)}
        </blockquote>,
      );
      continue;
    }

    /* Paragraphe : lignes consécutives jusqu'à une ligne vide ou un autre bloc */
    const paragraphe: string[] = [];
    while (
      i < lignes.length && lignes[i].trim()
      && !/^(#{2,3})\s+/.test(lignes[i]) && !/^\s*([-*]|\d+[.)])\s+/.test(lignes[i]) && !lignes[i].startsWith('>')
    ) {
      paragraphe.push(lignes[i]);
      i += 1;
    }
    /* Ligne qui ressemble à un bloc sans en être un (ex. « ## » seul) : texte simple */
    if (!paragraphe.length) {
      paragraphe.push(lignes[i]);
      i += 1;
    }
    blocs.push(
      <p key={cle} className="my-3 leading-relaxed">
        {paragraphe.flatMap((l, j) => (j === 0 ? enLigne(l, `${cle}-${j}`) : [<br key={`${cle}-br${j}`} />, ...enLigne(l, `${cle}-${j}`)]))}
      </p>,
    );
  }

  return blocs;
}

/** Nombre de mots et temps de lecture estimé (≈ 200 mots/min) */
export function statistiquesTexte(source: string) {
  const mots = source.trim() ? source.trim().split(/\s+/).length : 0;
  return { mots, minutes: Math.max(1, Math.round(mots / 200)) };
}
