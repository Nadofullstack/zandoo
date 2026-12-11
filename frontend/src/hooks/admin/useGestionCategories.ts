import { useState, useEffect, useCallback } from 'react';
import type { Categorie, ModificationCategorie } from '../../types/admin';
import {
  getCategories,
  modifierCategorie as apiModifier,
  supprimerCategorie as apiSupprimer,
} from '../../services/admin/adminCategorieService';

interface EtatHook {
  categories: Categorie[];
  chargement: boolean;
  erreur: string | null;
  recharger: () => void;
  /** Modifie puis recharge l'arbre ; renvoie le message du serveur (lève une erreur en cas d'échec) */
  modifier: (id: string, donnees: ModificationCategorie) => Promise<string>;
  /** Active / désactive avec mise à jour immédiate de l'affichage (annulée si le serveur refuse) */
  basculerActive: (categorie: Categorie) => Promise<string>;
  supprimer: (id: string) => Promise<string>;
}

/** Applique `maj` à la catégorie `id`, qu'elle soit racine ou sous-catégorie */
const majDansArbre = (arbre: Categorie[], id: string, maj: (c: Categorie) => Categorie): Categorie[] =>
  arbre.map((c) => (c._id === id
    ? maj(c)
    : { ...c, sousCategories: c.sousCategories?.map((s) => (s._id === id ? maj(s) : s)) }));

export function useGestionCategories(): EtatHook {
  const [categories, setCategories] = useState<Categorie[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [compteur, setCompteur] = useState(0);

  const recharger = useCallback(() => setCompteur((n) => n + 1), []);

  useEffect(() => {
    let annule = false;
    const charger = async () => {
      /* Rechargement après une action : on garde l'affichage, sans squelette */
      if (compteur === 0) setChargement(true);
      setErreur(null);
      try {
        const rep = await getCategories();
        if (!annule) setCategories(rep.data.categories);
      } catch (err) {
        if (!annule) setErreur(err instanceof Error ? err.message : 'Erreur de chargement.');
      } finally {
        if (!annule) setChargement(false);
      }
    };
    charger();
    return () => { annule = true; };
  }, [compteur]);

  const modifier = useCallback(async (id: string, donnees: ModificationCategorie) => {
    const { message } = await apiModifier(id, donnees);
    recharger();
    return message;
  }, [recharger]);

  const basculerActive = useCallback(async (categorie: Categorie) => {
    const active = !categorie.active;
    /* Désactiver une principale désactive aussi ses sous-catégories (règle du serveur) */
    setCategories((arbre) => majDansArbre(arbre, categorie._id, (c) => ({
      ...c,
      active,
      sousCategories: !active ? c.sousCategories?.map((s) => ({ ...s, active: false })) : c.sousCategories,
    })));
    try {
      const { message } = await apiModifier(categorie._id, { active });
      recharger();
      return message;
    } catch (e) {
      recharger(); // retour à l'état réel
      throw e;
    }
  }, [recharger]);

  const supprimer = useCallback(async (id: string) => {
    const { message } = await apiSupprimer(id);
    recharger();
    return message;
  }, [recharger]);

  return { categories, chargement, erreur, recharger, modifier, basculerActive, supprimer };
}
