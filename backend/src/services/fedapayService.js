import env from '../config/env.js';

/**
 * Client minimal de l'API REST FedaPay (https://docs.fedapay.com).
 *
 * Volontairement sans SDK : trois appels suffisent (créer une transaction,
 * obtenir le lien de paiement, relire une transaction). La clé secrète ne
 * quitte jamais le serveur.
 *
 * Règle de sécurité : le statut d'un paiement n'est JAMAIS pris dans l'URL de
 * retour ni dans le corps d'un webhook ; il est toujours relu ici, auprès de
 * l'API, avec notre clé secrète (recommandation de la documentation FedaPay).
 */

const URL_API = {
  sandbox: 'https://sandbox-api.fedapay.com/v1',
  live:    'https://api.fedapay.com/v1',
};

/** Statuts FedaPay d'une transaction */
export const STATUTS_FEDAPAY = ['pending', 'approved', 'declined', 'canceled', 'refunded', 'transferred', 'expired'];

export class ErreurFedapay extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = 'ErreurFedapay';
    this.statusCode = statusCode;
  }
}

export const fedapayConfigure = () => Boolean(env.fedapay.secretKey);

async function appeler(methode, chemin, corps) {
  if (!fedapayConfigure()) throw new ErreurFedapay('Le paiement en ligne n\'est pas configuré.', 503);

  let reponse;
  try {
    reponse = await fetch(`${URL_API[env.fedapay.environnement]}${chemin}`, {
      method: methode,
      headers: {
        Authorization:  `Bearer ${env.fedapay.secretKey}`,
        'Content-Type': 'application/json',
        Accept:         'application/json',
      },
      body: corps ? JSON.stringify(corps) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch (erreur) {
    console.error(`FedaPay ${methode} ${chemin} injoignable :`, erreur.message);
    throw new ErreurFedapay('Le service de paiement est momentanément indisponible. Réessayez dans quelques instants.');
  }

  const texte = await reponse.text();
  let donnees = null;
  try { donnees = texte ? JSON.parse(texte) : null; } catch { /* réponse non JSON */ }

  if (!reponse.ok) {
    /* Détail technique dans les journaux uniquement (jamais renvoyé au client) */
    console.error(`FedaPay ${methode} ${chemin} → HTTP ${reponse.status} :`, texte.slice(0, 500));
    throw new ErreurFedapay('Le service de paiement a refusé la demande. Réessayez ou choisissez le paiement à la livraison.');
  }
  return donnees;
}

/**
 * Les réponses FedaPay peuvent envelopper l'objet (« v1/transaction ») ou le
 * renvoyer directement : on accepte les deux formes.
 */
function extraireTransaction(donnees) {
  const t = donnees?.['v1/transaction'] ?? donnees?.transaction ?? donnees;
  if (!t || typeof t !== 'object' || t.id == null) {
    throw new ErreurFedapay('Réponse inattendue du service de paiement.');
  }
  return t;
}

/** Normalise ce dont l'application a besoin */
const resumer = (t) => ({
  id:         String(t.id),
  reference:  t.reference ?? '',
  statut:     STATUTS_FEDAPAY.includes(t.status) ? t.status : 'pending',
  montant:    Number(t.amount) || 0,
  referenceMarchand: t.merchant_reference ?? null,
  approuveeAt: t.approved_at ? new Date(t.approved_at) : null,
});

/**
 * Crée une transaction et renvoie le lien de la page de paiement FedaPay.
 *
 * @param {object} p
 * @param {number} p.montant           entier, en XOF
 * @param {string} p.description
 * @param {string} p.urlRetour         page du site où FedaPay renvoie l'acheteur (?id=…&status=…)
 * @param {string} p.referenceMarchand identifiant unique côté ZANDOO
 * @param {object} [p.client]          { email, prenom, nom }
 * @returns {Promise<{ transaction: object, urlPaiement: string }>}
 */
export async function creerTransaction({ montant, description, urlRetour, referenceMarchand, client, metadonnees }) {
  const corps = {
    description:        description.slice(0, 200),
    amount:             Math.round(montant),
    currency:           { iso: 'XOF' },
    callback_url:       urlRetour,
    merchant_reference: referenceMarchand,
    custom_metadata:    metadonnees ?? {},
  };
  if (client?.email) {
    corps.customer = {
      email:     client.email,
      firstname: client.prenom || client.nom || 'Client',
      lastname:  client.nom || client.prenom || 'ZANDOO',
    };
  }

  const transaction = resumer(extraireTransaction(await appeler('POST', '/transactions', corps)));

  const jeton = await appeler('POST', `/transactions/${encodeURIComponent(transaction.id)}/token`);
  const urlPaiement = jeton?.url ?? jeton?.['v1/token']?.url;
  if (!urlPaiement) throw new ErreurFedapay('Lien de paiement indisponible.');

  return { transaction, urlPaiement };
}

/** Relit une transaction auprès de FedaPay (source de vérité du statut) */
export async function lireTransaction(id) {
  if (!/^\d{1,20}$/.test(String(id))) throw new ErreurFedapay('Identifiant de transaction invalide.', 400);
  return resumer(extraireTransaction(await appeler('GET', `/transactions/${id}`)));
}
