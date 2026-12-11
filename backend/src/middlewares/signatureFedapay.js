import crypto from 'crypto';
import env from '../config/env.js';

/**
 * Vérifie la signature des notifications (webhooks) FedaPay.
 *
 * En-tête `X-FEDAPAY-SIGNATURE: t=<horodatage>,s=<signature>` :
 * signature = HMAC-SHA256( `${t}.${corps brut}` , FEDAPAY_WEBHOOK_SECRET ).
 * Refuse aussi les notifications de plus de 5 minutes (rejeu).
 *
 * Sans FEDAPAY_WEBHOOK_SECRET, la vérification est sautée : chaque paiement est de
 * toute façon revérifié auprès de l'API FedaPay avant d'être pris en compte.
 * Nécessite le corps brut (req.corpsBrut), conservé par le parseur JSON du webhook.
 */
const TOLERANCE_S = 5 * 60;

const egaliteSure = (a, b) => {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

export function verifierSignatureFedapay(req, res, next) {
  const secret = env.fedapay.secretWebhook;
  if (!secret) return next();

  const entete = String(req.get('x-fedapay-signature') ?? '');
  const parties = Object.fromEntries(
    entete.split(',').map((p) => p.trim().split('=')).filter((p) => p.length === 2),
  );
  const horodatage = Number(parties.t);
  const signatures = entete.split(',').map((p) => p.trim()).filter((p) => p.startsWith('s=')).map((p) => p.slice(2));

  if (!req.corpsBrut || !Number.isInteger(horodatage) || !signatures.length) {
    return res.status(400).json({ success: false, message: 'Signature absente.' });
  }
  if (Math.abs(Date.now() / 1000 - horodatage) > TOLERANCE_S) {
    return res.status(400).json({ success: false, message: 'Notification expirée.' });
  }

  const attendue = crypto.createHmac('sha256', secret)
    .update(`${horodatage}.${req.corpsBrut.toString('utf8')}`)
    .digest('hex');

  if (!signatures.some((s) => egaliteSure(s, attendue))) {
    return res.status(400).json({ success: false, message: 'Signature invalide.' });
  }
  return next();
}
