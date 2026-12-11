import Article from '../../models/Article.js';
import { lirePagination } from '../../utils/pagination.js';
import { adresseVisiteur, creerDedoublonneur } from '../../utils/dedoublonneur.js';

const lectureNouvelle = creerDedoublonneur({ dureeMs: 6 * 60 * 60 * 1000 });

/**
 * Blog public (aucune authentification).
 *   GET /api/acheteur/articles          — articles publiés, du plus récent au plus ancien
 *   GET /api/acheteur/articles/:slug    — un article publié (+ articles liés)
 *
 * Un article n'est visible que s'il est « publié » ET que sa date de publication
 * est atteinte : une date future programme la mise en ligne.
 * Les brouillons, archives et l'identité de l'administrateur auteur ne sortent jamais.
 */

const CATEGORIES = ['actualite', 'conseil', 'mise_a_jour', 'autre'];
const CHAMPS_CARTE = 'titre slug resume imageCouverture categorieEditoriale tags publieAt';

const filtrePublie = () => ({ statut: 'publie', publieAt: { $ne: null, $lte: new Date() } });

/** Temps de lecture estimé (≈ 200 mots/min) */
const minutesDeLecture = (contenu = '') => Math.max(1, Math.round((contenu.trim().split(/\s+/).length || 0) / 200));

export const getArticlesPublies = async (req, res) => {
  try {
    const { page, limite, saut } = lirePagination(req.query, { defaut: 9, max: 24 });
    const filtre = filtrePublie();

    if (typeof req.query.categorie === 'string' && CATEGORIES.includes(req.query.categorie)) {
      filtre.categorieEditoriale = req.query.categorie;
    }
    if (typeof req.query.tag === 'string' && /^[\p{L}\p{N} _-]{1,40}$/u.test(req.query.tag)) {
      filtre.tags = req.query.tag.trim().toLowerCase();
    }

    const [articles, total] = await Promise.all([
      Article.find(filtre).select(CHAMPS_CARTE).sort({ publieAt: -1, _id: -1 }).skip(saut).limit(limite).lean(),
      Article.countDocuments(filtre),
    ]);

    return res.status(200).json({
      success: true,
      data: { articles, pagination: { total, page, limite, totalPages: Math.ceil(total / limite) } },
    });
  } catch (erreur) {
    console.error('Erreur getArticlesPublies:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

export const getArticlePublie = async (req, res) => {
  try {
    const slug = String(req.params.slug).toLowerCase();
    if (!/^[a-z0-9-]{1,120}$/.test(slug)) {
      return res.status(404).json({ success: false, message: 'Article introuvable.' });
    }

    const article = await Article.findOne({ ...filtrePublie(), slug })
      .select(`${CHAMPS_CARTE} contenu metaTitre metaDescription updatedAt`)
      .lean();
    if (!article) return res.status(404).json({ success: false, message: 'Article introuvable.' });

    /* Une lecture par visiteur et par article toutes les 6 h (les rechargements
       et les scripts ne gonflent pas le compteur). Incrément atomique, sans attendre. */
    if (lectureNouvelle(`${adresseVisiteur(req)}:${article._id}`)) {
      Article.updateOne({ _id: article._id }, { $inc: { vues: 1 } }, { timestamps: false }).catch(() => {});
    }

    /* À lire aussi : même catégorie d'abord, complété par les plus récents */
    const memeCategorie = await Article.find({ ...filtrePublie(), _id: { $ne: article._id }, categorieEditoriale: article.categorieEditoriale })
      .select(CHAMPS_CARTE).sort({ publieAt: -1 }).limit(3).lean();
    const complement = memeCategorie.length < 3
      ? await Article.find({ ...filtrePublie(), _id: { $nin: [article._id, ...memeCategorie.map((a) => a._id)] } })
        .select(CHAMPS_CARTE).sort({ publieAt: -1 }).limit(3 - memeCategorie.length).lean()
      : [];

    return res.status(200).json({
      success: true,
      data: {
        article: { ...article, minutesLecture: minutesDeLecture(article.contenu) },
        similaires: [...memeCategorie, ...complement],
      },
    });
  } catch (erreur) {
    console.error('Erreur getArticlePublie:', erreur);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};
