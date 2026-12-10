import Produit, { NOM_INDEX_TEXTE } from '../models/Produit.js';
import Vendeur from '../models/Vendeur.js';
import { PAYS, PAYS_DEFAUT, codePaysDepuis } from './referentiel.js';

/**
 * Migrations légères exécutées au démarrage, idempotentes : sans effet
 * quand la base est déjà à jour.
 */

/**
 * Remplace l'ancien index texte des produits (anglais) par l'index français.
 * MongoDB n'accepte qu'un index texte par collection : l'ancien doit être
 * supprimé avant que le nouveau puisse être créé.
 * Pendant les quelques secondes de reconstruction, la recherche passe
 * automatiquement par le repli « recherche partielle ».
 */
async function migrerIndexRechercheProduits() {
  const index = await Produit.collection.indexes().catch(() => []);
  const anciens = index.filter((i) => i.key?._fts === 'text' && i.name !== NOM_INDEX_TEXTE);
  if (!anciens.length && index.some((i) => i.name === NOM_INDEX_TEXTE)) return;

  for (const ancien of anciens) {
    await Produit.collection.dropIndex(ancien.name);
    console.log(`🔁 Index de recherche « ${ancien.name} » supprimé (remplacé par la version française)`);
  }
  await Produit.createIndexes();
  console.log('✅ Index de recherche produits en français prêt');
}

/**
 * Boutiques créées avant la V2 : code pays ISO déduit du nom (« Bénin » → BJ).
 * Nom inconnu → BJ (seul pays ouvert en V1), signalé dans la console.
 */
async function migrerCodePaysBoutiques() {
  const sansCode = await Vendeur.find({ 'adresse.codePays': { $exists: false } }).select('adresse.pays').lean();
  if (!sansCode.length) return;

  const operations = sansCode.map((v) => {
    const code = codePaysDepuis(v.adresse?.pays) ?? PAYS_DEFAUT;
    if (!codePaysDepuis(v.adresse?.pays)) console.warn(`⚠️  Boutique ${v._id} : pays « ${v.adresse?.pays ?? ''} » inconnu, ${PAYS_DEFAUT} appliqué`);
    return { updateOne: { filter: { _id: v._id }, update: { $set: { 'adresse.codePays': code, 'adresse.pays': PAYS[code].nom } } } };
  });
  await Vendeur.bulkWrite(operations, { ordered: false });
  console.log(`✅ Code pays renseigné pour ${operations.length} boutique(s)`);
}

export async function executerMigrations() {
  const migrations = [
    ['index de recherche', migrerIndexRechercheProduits],
    ['code pays des boutiques', migrerCodePaysBoutiques],
  ];
  for (const [nom, migration] of migrations) {
    try {
      await migration();
    } catch (erreur) {
      /* Non bloquant : le site fonctionne (la recherche utilise le repli partiel…) */
      console.error(`⚠️  Migration « ${nom} » échouée :`, erreur.message);
    }
  }
}
