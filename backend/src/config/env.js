import dotenv from "dotenv";

dotenv.config();

const required = [
  "MONGO_URI",
  "JWT_SECRET",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASS",
  /* Sans Cloudinary, tous les envois de photos échoueraient après le démarrage */
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
];

const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  throw new Error(
    `Variables d'environnement manquantes : ${missing.join(", ")}`
  );
}

/* ── Contrôles de robustesse ──────────────────────────────────────────────
   En production, un secret JWT court ou d'exemple permettrait de forger des
   jetons (et donc de se connecter en tant que n'importe qui, admin compris). */
const enProduction = process.env.NODE_ENV === "production";
const SECRETS_EXEMPLE = ["@123", "secret", "changeme", "your_jwt_secret"];

if (process.env.JWT_SECRET.length < 32 || SECRETS_EXEMPLE.includes(process.env.JWT_SECRET)) {
  const message = "JWT_SECRET trop faible : utilisez au moins 32 caractères aléatoires " +
    "(ex. : node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\").";
  if (enProduction) throw new Error(message);
  console.warn(`⚠️  ${message}`);
}

/* Les liens envoyés par e-mail (activation, réinitialisation) pointent vers CLIENT_URL :
   absente en production, ils pointeraient vers localhost. */
if (enProduction && !/^https:\/\//.test(process.env.CLIENT_URL ?? "")) {
  throw new Error("CLIENT_URL doit être définie en production et commencer par https://");
}

/**
 * Nombre de proxys de confiance devant l'API (Render, Nginx, Cloudflare…).
 * Indispensable pour que req.ip soit l'adresse réelle du visiteur (limiteurs de débit).
 * 0 = aucun proxy (développement local). Ne jamais mettre « true » : un client
 * pourrait alors falsifier son adresse via l'en-tête X-Forwarded-For.
 */
const trustProxy = Number.parseInt(process.env.TRUST_PROXY ?? "0", 10);

/**
 * Attribut SameSite du cookie de session.
 *  - strict (défaut) : front et API sur le même site (zandoo.bj + api.zandoo.bj).
 *  - none : front et API sur des sites différents (déploiement de test
 *    xxx.vercel.app + xxx.onrender.com). Exige HTTPS ; l'origine des requêtes
 *    d'écriture est alors contrôlée dans server.js (protection CSRF).
 */
const cookieSameSite = ["strict", "lax", "none"].includes(process.env.COOKIE_SAMESITE)
  ? process.env.COOKIE_SAMESITE
  : "strict";

const env = Object.freeze({
  server: {
    port: Number(process.env.PORT) || 5000,
    nodeEnv: process.env.NODE_ENV || "development",
    clientUrl: process.env.CLIENT_URL,
    trustProxy: Number.isInteger(trustProxy) && trustProxy > 0 ? trustProxy : 0,
    cookieSameSite,
  },

  database: {
    mongoUri: process.env.MONGO_URI,
  },

  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || "24h",
  },

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  },


  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },

  /**
   * Paiement en ligne FedaPay (facultatif : sans clé, le module reste désactivable
   * mais ne peut pas être activé). FEDAPAY_ENV = sandbox (tests) ou live (réel).
   */
  fedapay: {
    secretKey: process.env.FEDAPAY_SECRET_KEY || "",
    environnement: process.env.FEDAPAY_ENV === "live" ? "live" : "sandbox",
    /* Clé secrète du webhook (tableau de bord FedaPay → Webhooks) : vérifie que
       les notifications viennent bien de FedaPay */
    secretWebhook: process.env.FEDAPAY_WEBHOOK_SECRET || "",
  },
});

if (enProduction && env.fedapay.secretKey && !env.fedapay.secretWebhook) {
  console.warn("⚠️  FEDAPAY_WEBHOOK_SECRET absente : les notifications FedaPay ne sont pas authentifiées " +
    "(chaque paiement reste revérifié auprès de FedaPay, mais le webhook peut être sollicité par n'importe qui).");
}

if (env.fedapay.secretKey) {
  const cleLive = env.fedapay.secretKey.startsWith("sk_live");
  if (cleLive !== (env.fedapay.environnement === "live")) {
    console.warn("⚠️  FEDAPAY_SECRET_KEY et FEDAPAY_ENV ne correspondent pas (clé de test en live ou l'inverse).");
  }
}

export default env;
