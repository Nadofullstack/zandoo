/**
 * Génère les icônes de l'application installable (PWA) à partir du pictogramme ZANDOO.
 * Usage : node scripts/generer-icones-pwa.mjs  (à relancer seulement si le logo change)
 */
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('..', import.meta.url));
const SOURCE = `${racine}src/assets/logozandoo.png`;
const FOND = '#011023';

/** Pictogramme centré sur fond bleu ZANDOO ; `marge` = part du côté laissée libre autour */
async function icone(taille, marge, sortie, { arrondi = false } = {}) {
  const cote = Math.round(taille * (1 - marge));
  const picto = await sharp(SOURCE).resize(cote, cote, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  let image = sharp({ create: { width: taille, height: taille, channels: 4, background: FOND } })
    .composite([{ input: picto, gravity: 'center' }]);
  if (arrondi) {
    const r = Math.round(taille * 0.22);
    const masque = Buffer.from(`<svg width="${taille}" height="${taille}"><rect width="${taille}" height="${taille}" rx="${r}" ry="${r}"/></svg>`);
    image = sharp(await image.png().toBuffer()).composite([{ input: masque, blend: 'dest-in' }]);
  }
  await image.png().toFile(`${racine}public/${sortie}`);
  console.log('✓', sortie);
}

await icone(192, 0.30, 'icons/icone-192.png');
await icone(512, 0.30, 'icons/icone-512.png');
// « maskable » : Android découpe l'icône en cercle/goutte → pictogramme dans la zone sûre (80 %)
await icone(512, 0.42, 'icons/icone-maskable-512.png');
await icone(180, 0.26, 'icons/apple-touch-icon.png');
await icone(64, 0.14, 'icons/favicon-64.png', { arrondi: true });
await icone(32, 0.10, 'icons/favicon-32.png', { arrondi: true });
