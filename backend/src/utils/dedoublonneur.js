/**
 * Dédoublonneur en mémoire : « est-ce la première fois que l'on voit cette clé
 * pendant la période ? ». Sert à ne compter qu'une fois une vue ou un clic par
 * visiteur (ex. clé = `${ip}:${idPublicite}`), sans jamais renvoyer d'erreur.
 *
 * La taille est bornée : au-delà de `tailleMax` clés, les plus anciennes sont
 * oubliées (un afflux de requêtes ne peut pas saturer la mémoire).
 * Instance unique : avec plusieurs serveurs, utiliser Redis (même interface).
 *
 * @param {object} options
 * @param {number} options.dureeMs     - Durée pendant laquelle une clé reste « déjà vue »
 * @param {number} [options.tailleMax] - Nombre maximal de clés mémorisées
 * @returns {(cle: string) => boolean} true la première fois, false ensuite
 */
export function creerDedoublonneur({ dureeMs, tailleMax = 50_000 }) {
  const vues = new Map(); // clé → expiration (ordre d'insertion = ordre d'ancienneté)

  const nettoyage = setInterval(() => {
    const maintenant = Date.now();
    for (const [k, expiration] of vues) {
      if (expiration > maintenant) break; // les suivantes sont plus récentes
      vues.delete(k);
    }
  }, Math.min(dureeMs, 10 * 60 * 1000));
  nettoyage.unref?.();

  return (cle) => {
    const maintenant = Date.now();
    const expiration = vues.get(cle);
    if (expiration && expiration > maintenant) return false;

    vues.delete(cle); // réinsertion en fin de Map (la plus récente)
    vues.set(cle, maintenant + dureeMs);
    while (vues.size > tailleMax) vues.delete(vues.keys().next().value);
    return true;
  };
}

/** Adresse du visiteur (fiable si TRUST_PROXY est bien réglé) */
export const adresseVisiteur = (req) => req.ip || req.socket?.remoteAddress || 'inconnu';
