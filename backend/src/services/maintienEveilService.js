/**
 * Maintien en éveil (plan gratuit Render).
 *
 * Render met en veille un service gratuit après 15 min sans requête entrante :
 * premier chargement très lent, messagerie temps réel coupée, tâches planifiées
 * (expiration des commandes, abonnements) arrêtées.
 *
 * Le serveur s'appelle lui-même toutes les 10 min via son URL PUBLIQUE : la requête
 * repasse par le proxy de Render et compte donc comme du trafic entrant.
 *
 * Limite : si le service s'endort malgré tout (redéploiement, redémarrage), ce
 * minuteur s'arrête avec lui. Un moniteur externe (UptimeRobot sur /api/health)
 * reste nécessaire pour le réveiller.
 *
 * Activé uniquement si RENDER_EXTERNAL_URL existe (fournie automatiquement par
 * Render), donc jamais en local. MAINTIEN_EVEIL=false pour le couper (plan payant).
 */

const INTERVALLE_MS = 10 * 60 * 1000;

export function demarrerMaintienEveil() {
  const urlPublique = process.env.RENDER_EXTERNAL_URL;
  if (!urlPublique || process.env.MAINTIEN_EVEIL === 'false') return;

  const cible = `${urlPublique.replace(/\/$/, '')}/api/health`;

  const minuterie = setInterval(async () => {
    try {
      const reponse = await fetch(cible, { signal: AbortSignal.timeout(30_000) });
      if (!reponse.ok) console.warn(`Maintien en éveil : ${cible} a répondu ${reponse.status}`);
    } catch (erreur) {
      console.warn('Maintien en éveil : échec du ping', erreur.message);
    }
  }, INTERVALLE_MS);
  minuterie.unref?.();

  console.log(`⏰ Maintien en éveil actif : ping de ${cible} toutes les 10 min`);
}
