import Commande from '../../models/Commande.js';
import { notifierStatutCommande } from '../../services/notificationService.js';
import Vendeur from '../../models/Vendeur.js';
import { motifRecherche } from '../../utils/recherche.js';
import { lirePagination } from '../../utils/pagination.js';
import { envoyerChangementStatutAcheteur } from '../../services/emailService.js';
import { annulerCommande as annulerCommandeService, ErreurCommande, STATUTS_ANNULABLES_VENDEUR } from '../../services/commandeService.js';

/**
 * Une commande à payer en ligne n'est transmise à la boutique qu'une fois payée :
 * avant, elle reste invisible (le vendeur ne doit pas préparer un colis non réglé).
 */
export const VISIBLE_PAR_VENDEUR = {
  $nor: [{ 'paiement.methode': 'en_ligne', 'paiement.statut': { $ne: 'paye' } }],
};

/* ─────────────────────────────────────────────────────────────────────────────
   Helper — récupère l'_id Vendeur de l'utilisateur connecté (approuvé)
───────────────────────────────────────────────────────────────────────────── */
async function getVendeurApprouve(userId) {
  const vendeur = await Vendeur.findOne({ utilisateur: userId, statut: 'approuve' }).select('_id').lean();
  return vendeur?._id ?? null;
}

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/vendeur/commandes
   Liste paginée des commandes de la boutique du vendeur connecté.
   Une commande = un vendeur → on filtre par { vendeur: vendeurId }.
───────────────────────────────────────────────────────────────────────────── */
export const getMesCommandes = async (req, res) => {
  try {
    const vendeurId = await getVendeurApprouve(req.user._id);
    if (!vendeurId) {
      return res.status(403).json({ success: false, message: 'Boutique non approuvée.' });
    }

    const {
      statut,
    } = req.query;
    const { page, limite, saut } = lirePagination(req.query, { defaut: 20 });

    const filtre = { vendeur: vendeurId, ...VISIBLE_PAR_VENDEUR };
    if (statut) filtre.statut = statut;
    const motif = motifRecherche(req.query.recherche);
    if (motif) filtre.numero = motif;

    const [commandes, total] = await Promise.all([
      Commande.find(filtre, { notesAdmin: 0, adresseFacturation: 0, historiqueStatut: 0 })
        .populate('acheteur', 'fullName email phone')
        .sort({ createdAt: -1 })
        .skip(saut)
        .limit(Number(limite))
        .lean(),
      Commande.countDocuments(filtre),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        commandes,
        pagination: {
          total,
          page:       Number(page),
          limite:     Number(limite),
          totalPages: Math.ceil(total / Number(limite)),
        },
      },
    });
  } catch (erreur) {
    console.error('Erreur getMesCommandes:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/vendeur/commandes/:id
   Détail d'une commande appartenant à la boutique du vendeur.
───────────────────────────────────────────────────────────────────────────── */
export const getCommandeParId = async (req, res) => {
  try {
    const vendeurId = await getVendeurApprouve(req.user._id);
    if (!vendeurId) {
      return res.status(403).json({ success: false, message: 'Boutique non approuvée.' });
    }

    const commande = await Commande.findOne({ _id: req.params.id, vendeur: vendeurId, ...VISIBLE_PAR_VENDEUR })
      .populate('acheteur', 'fullName email phone avatar')
      .populate('lignes.produit', 'nom reference photoCouverture slug')
      .populate('historiqueStatut.modifiePar', 'fullName email')
      .lean();

    if (!commande) {
      return res.status(404).json({ success: false, message: 'Commande introuvable.' });
    }

    return res.status(200).json({ success: true, data: { commande } });
  } catch (erreur) {
    console.error('Erreur getCommandeParId vendeur:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   PATCH /api/vendeur/commandes/:id/statut
   Le vendeur peut uniquement passer le statut à "en_preparation" ou "expediee".
   Transition autorisée : payee → en_preparation → expediee
───────────────────────────────────────────────────────────────────────────── */
export const marquerCommande = async (req, res) => {
  try {
    const vendeurId = await getVendeurApprouve(req.user._id);
    if (!vendeurId) {
      return res.status(403).json({ success: false, message: 'Boutique non approuvée.' });
    }

    const { statut, notesVendeur = '' } = req.body;

    const STATUTS_AUTORISES = ['en_preparation', 'expediee'];
    if (!STATUTS_AUTORISES.includes(statut)) {
      return res.status(422).json({
        success: false,
        message: `Statut non autorisé. Valeurs acceptées : ${STATUTS_AUTORISES.join(', ')}.`,
      });
    }

    const commande = await Commande.findOne({ _id: req.params.id, vendeur: vendeurId, ...VISIBLE_PAR_VENDEUR });
    if (!commande) {
      return res.status(404).json({ success: false, message: 'Commande introuvable.' });
    }

    /* Contrôle de la machine à états */
    const transitionsValides = {
      en_preparation: ['payee'],
      expediee:       ['en_preparation', 'payee'],
    };

    if (!transitionsValides[statut]?.includes(commande.statut)) {
      return res.status(422).json({
        success: false,
        message: `Transition invalide : "${commande.statut}" → "${statut}".`,
      });
    }

    const maintenant = new Date();
    commande.statut = statut;
    if (statut === 'en_preparation') commande.enPreparationAt = maintenant;
    if (statut === 'expediee')       commande.expedieeAt      = maintenant;

    if (notesVendeur.trim()) {
      commande.notesVendeur = notesVendeur.trim().slice(0, 500);
    }

    commande.historiqueStatut.push({
      statut,
      modifiePar: req.user._id,
      raison:     notesVendeur.trim().slice(0, 300),
      modifieAt:  maintenant,
    });

    await commande.save();

    const miseAJour = await Commande.findById(commande._id)
      .populate('acheteur', 'fullName email phone')
      .populate('lignes.produit', 'nom reference photoCouverture')
      .lean();

    /* Notification email acheteur — best-effort */
    if (miseAJour?.acheteur?.email) {
      const vendeur = await Vendeur.findById(commande.vendeur).select('nomEntreprise').lean();
      envoyerChangementStatutAcheteur({
        emailAcheteur: miseAJour.acheteur.email,
        acheteurNom:   miseAJour.acheteur.fullName,
        numero:        miseAJour.numero,
        statut,
        raison:        notesVendeur.trim() || undefined,
        vendeurNom:    vendeur?.nomEntreprise ?? 'Un vendeur',
      }).catch((err) => console.error('Email statut commande vendeur:', err.message));
    }

    /* Notification in-app acheteur */
    notifierStatutCommande({
      acheteur: miseAJour?.acheteur?._id, commandeId: commande._id, numero: commande.numero, statut,
    });

    return res.status(200).json({
      success: true,
      message: `Commande passée à "${statut}".`,
      data: { commande: miseAJour },
    });
  } catch (erreur) {
    console.error('Erreur marquerCommande:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   PATCH /api/vendeur/commandes/:id/annuler
   Le vendeur peut annuler une commande en statut "en_attente" ou "payee".
───────────────────────────────────────────────────────────────────────────── */
export const annulerCommande = async (req, res) => {
  try {
    const vendeurId = await getVendeurApprouve(req.user._id);
    if (!vendeurId) {
      return res.status(403).json({ success: false, message: 'Boutique non approuvée.' });
    }

    const { raison = '' } = req.body;

    /* Annulation + remise en stock atomiques (service partagé) */
    const commande = await annulerCommandeService({
      filtre:           { _id: req.params.id, vendeur: vendeurId, ...VISIBLE_PAR_VENDEUR },
      statutsAutorises: STATUTS_ANNULABLES_VENDEUR,
      auteurId:         req.user._id,
      raison,
    });

    const miseAJour = await Commande.findById(commande._id)
      .populate('acheteur', 'fullName email phone')
      .populate('lignes.produit', 'nom reference photoCouverture')
      .lean();

    /* Notification email acheteur — best-effort */
    if (miseAJour?.acheteur?.email) {
      const vendeur = await Vendeur.findById(commande.vendeur).select('nomEntreprise').lean();
      envoyerChangementStatutAcheteur({
        emailAcheteur: miseAJour.acheteur.email,
        acheteurNom:   miseAJour.acheteur.fullName,
        numero:        miseAJour.numero,
        statut:        'annulee',
        raison:        raison.trim() || undefined,
        vendeurNom:    vendeur?.nomEntreprise ?? 'Un vendeur',
      }).catch((err) => console.error('Email annulation commande vendeur:', err.message));
    }

    notifierStatutCommande({
      acheteur: miseAJour?.acheteur?._id, commandeId: commande._id, numero: commande.numero, statut: 'annulee',
    });

    return res.status(200).json({
      success: true,
      message: 'Commande annulée.',
      data: { commande: miseAJour },
    });
  } catch (erreur) {
    if (erreur instanceof ErreurCommande) {
      return res.status(erreur.status).json({ success: false, message: erreur.message });
    }
    console.error('Erreur annulerCommande vendeur:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   GET /api/vendeur/commandes/statistiques
   Statistiques rapides pour le tableau de bord vendeur.
───────────────────────────────────────────────────────────────────────────── */
export const getStatistiquesCommandes = async (req, res) => {
  try {
    const vendeurId = await getVendeurApprouve(req.user._id);
    if (!vendeurId) {
      return res.status(403).json({ success: false, message: 'Boutique non approuvée.' });
    }

    const base = { vendeur: vendeurId, ...VISIBLE_PAR_VENDEUR };

    const [enAttente, enPreparation, expediees, livrees, annulees, total, ca] = await Promise.all([
      Commande.countDocuments({ ...base, statut: 'en_attente' }),
      Commande.countDocuments({ ...base, statut: 'en_preparation' }),
      Commande.countDocuments({ ...base, statut: 'expediee' }),
      Commande.countDocuments({ ...base, statut: 'livree' }),
      Commande.countDocuments({ ...base, statut: 'annulee' }),
      Commande.countDocuments(base),
      Commande.aggregate([
        { $match: { ...base, statut: { $in: ['payee', 'expediee', 'livree'] } } },
        { $group: { _id: null, chiffreAffaires: { $sum: '$total' } } },
      ]),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        statistiques: {
          enAttente, enPreparation, expediees, livrees, annulees, total,
          chiffreAffaires: ca[0]?.chiffreAffaires ?? 0,
        },
      },
    });
  } catch (erreur) {
    console.error('Erreur getStatistiquesCommandes vendeur:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};
