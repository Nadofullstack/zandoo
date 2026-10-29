import {
  Shirt, Footprints, Smartphone, Laptop, Tv, Apple, Sparkles, Gem, Sofa, Dumbbell,
  ToyBrick, BookOpen, ShoppingBag, Car, HeartPulse, Sprout, Headphones, Camera,
  Refrigerator, PawPrint, Baby, Watch, Hammer, Utensils, Briefcase, Gamepad2,
  Printer, Shapes,
  type LucideIcon,
} from 'lucide-react';

/**
 * Icône au trait associée à une catégorie, déduite de son nom.
 * Les règles les plus spécifiques sont placées en premier
 * (ex. « chaussure » avant « vêtement », « montre » avant « bijou »).
 */
const REGLES: { mots: string[]; icone: LucideIcon }[] = [
  { mots: ['chaussure', 'sandale', 'basket', 'sneaker', 'botte'], icone: Footprints },
  { mots: ['montre'], icone: Watch },
  { mots: ['bijou', 'lunette', 'collier', 'bague', 'bracelet'], icone: Gem },
  { mots: ['sport', 'fitness', 'loisir', 'plein air', 'gym'], icone: Dumbbell },
  { mots: ['vetement', 'mode', 'habit', 'robe', 'pagne', 'tissu', 'textile'], icone: Shirt },
  { mots: ['telephone', 'smartphone', 'mobile'], icone: Smartphone },
  { mots: ['ordinateur', 'informatique', 'laptop', 'tablette', 'pc'], icone: Laptop },
  { mots: ['audio', 'casque', 'enceinte', 'musique', 'electronique'], icone: Headphones },
  { mots: ['television', 'tv', 'ecran'], icone: Tv },
  { mots: ['photo', 'camera', 'appareil'], icone: Camera },
  { mots: ['jeu video', 'console', 'gaming'], icone: Gamepad2 },
  { mots: ['electromenager', 'refrigerateur', 'congelateur', 'climatiseur'], icone: Refrigerator },
  { mots: ['cuisine', 'ustensile', 'vaisselle'], icone: Utensils },
  { mots: ['alimentation', 'epicerie', 'boisson', 'nourriture', 'aliment'], icone: Apple },
  { mots: ['beaute', 'cosmetique', 'parfum', 'maquillage', 'soin'], icone: Sparkles },
  { mots: ['maison', 'meuble', 'decoration', 'interieur', 'literie'], icone: Sofa },
  { mots: ['jardin', 'plante', 'agriculture', 'fleur'], icone: Sprout },
  { mots: ['bebe', 'puericulture', 'maternite'], icone: Baby },
  { mots: ['jouet', 'enfant', 'jeux'], icone: ToyBrick },
  { mots: ['livre', 'papeterie', 'scolaire', 'fourniture'], icone: BookOpen },
  { mots: ['emballage', 'impression', 'imprimerie'], icone: Printer },
  { mots: ['bagage', 'sac', 'valise', 'etui', 'maroquinerie'], icone: ShoppingBag },
  { mots: ['bureau', 'professionnel', 'entreprise'], icone: Briefcase },
  { mots: ['auto', 'voiture', 'moto', 'vehicule', 'piece'], icone: Car },
  { mots: ['sante', 'pharmacie', 'hygiene', 'medical'], icone: HeartPulse },
  { mots: ['outil', 'bricolage', 'quincaillerie', 'construction'], icone: Hammer },
  { mots: ['animal', 'animaux', 'chien', 'chat'], icone: PawPrint },
];

/** Rubrique « Catégories pour vous » du panneau */
export const ID_POUR_VOUS = 'pour-vous';

/* Retire les accents : décomposition NFD puis suppression des diacritiques (U+0300 à U+036F) */
const DIACRITIQUES = new RegExp('[\\u0300-\\u036f]', 'g');

const normaliser = (texte: string) =>
  texte.toLowerCase().normalize('NFD').replace(DIACRITIQUES, '');

export function iconeCategorie(nom: string): LucideIcon {
  const n = normaliser(nom);
  return REGLES.find(({ mots }) => mots.some((m) => n.includes(m)))?.icone ?? Shapes;
}

/** Recherche insensible à la casse et aux accents */
export function correspond(nom: string, requete: string): boolean {
  return normaliser(nom).includes(normaliser(requete.trim()));
}
