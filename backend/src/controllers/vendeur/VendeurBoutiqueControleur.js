import Vendeur from '../../models/Vendeur.js';
import Produit from '../../models/Produit.js';
import { getParametres } from '../../services/parametresService.js';
import { PAYS, codePaysDepuis, deviseDuPays } from '../../config/referentiel.js';

/**
 * GET /api/vendeur/boutique
 * Retourne les infos de la boutique du vendeur connecté.
 */
export const getBoutique = async (req, res) => {
  try {
    /* Les notes internes de l'administration ne sont pas destinées au vendeur */
    const vendeur = await Vendeur.findOne({ utilisateur: req.user._id }).select('-notesAdmin').lean();

    if (!vendeur) {
      return res.status(404).json({ success: false, message: 'Boutique introuvable.' });
    }

    return res.status(200).json({ success: true, data: { vendeur } });
  } catch (erreur) {
    console.error('Erreur getBoutique:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/**
 * PATCH /api/vendeur/boutique
 * Met à jour les informations de la boutique (logo, bannière, description, etc.).
 */
export const mettreAJourBoutique = async (req, res) => {
  try {
    const corps = req.body ?? {};
    const champs = [
      'logo', 'banniere', 'descriptionBoutique',
      'nomEntreprise', 'secteurActivite',
      'emailContact', 'telephoneContact',
    ];

    const miseAJour = {};
    for (const champ of champs) {
      if (corps[champ] === undefined) continue;
      /* Texte uniquement : un objet ou un tableau n'a rien à faire dans ces champs */
      if (corps[champ] !== null && typeof corps[champ] !== 'string') {
        return res.status(422).json({ success: false, message: `Champ « ${champ} » invalide.` });
      }
      miseAJour[champ] = corps[champ] === null ? null : corps[champ].trim();
    }

    /* Adresse : champs connus uniquement, pays parmi les pays ouverts, code ISO recalculé
       ici (findOneAndUpdate ne déclenche pas les hooks du modèle) */
    if (corps.adresse && typeof corps.adresse === 'object') {
      const texte = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
      const { rue, ville, pays } = corps.adresse;
      if (rue !== undefined)   miseAJour['adresse.rue']   = texte(rue, 200) ?? '';
      if (ville !== undefined) miseAJour['adresse.ville'] = texte(ville, 100) ?? '';
      if (pays !== undefined) {
        const codePays = codePaysDepuis(texte(pays, 60));
        const { paysActifs } = await getParametres();
        if (!codePays || !paysActifs.includes(codePays)) {
          return res.status(422).json({
            success: false,
            message: `Pays non disponible. Pays ouverts : ${paysActifs.map((c) => PAYS[c]?.nom).join(', ')}.`,
          });
        }
        /* Les prix sont dans la devise du pays : changer pour un pays d'une autre devise
           avec des produits en ligne afficherait de faux prix (pas de conversion, option A) */
        const actuel = await Vendeur.findOne({ utilisateur: req.user._id }).select('_id adresse.codePays').lean();
        if (actuel && deviseDuPays(actuel.adresse?.codePays) !== deviseDuPays(codePays)) {
          const nbProduits = await Produit.countDocuments({ vendeur: actuel._id });
          if (nbProduits > 0) {
            return res.status(422).json({
              success: false,
              message: `${PAYS[codePays].nom} utilise une autre devise (${deviseDuPays(codePays)}) : impossible de déplacer une boutique qui a déjà des produits. Contactez l'équipe ZANDOO.`,
            });
          }
        }
        miseAJour['adresse.pays'] = PAYS[codePays].nom;
        miseAJour['adresse.codePays'] = codePays;
      }
    }

    const vendeur = await Vendeur.findOneAndUpdate(
      { utilisateur: req.user._id },
      { $set: miseAJour },
      {  returnDocument: "after", runValidators: true }
    ).select('-notesAdmin').lean();

    if (!vendeur) {
      return res.status(404).json({ success: false, message: 'Boutique introuvable.' });
    }

    return res.status(200).json({
      success: true,
      message: 'Boutique mise à jour.',
      data: { vendeur },
    });
  } catch (erreur) {
    /* Ex. logo/bannière hors de notre Cloudinary, e-mail invalide : 422 lisible, pas 500 */
    if (erreur?.name === 'ValidationError') {
      const message = Object.values(erreur.errors ?? {})[0]?.message ?? 'Données invalides.';
      return res.status(422).json({ success: false, message });
    }
    console.error('Erreur mettreAJourBoutique:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};
