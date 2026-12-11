import { useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import type { FormuleAbonnement } from '../../../types/abonnement';

interface Ligne {
  code: string;
  nom: string;
  description: string;
  prixMensuel: string;
  /** Vide = illimité */
  limiteProduits: string;
  actif: boolean;
  nouvelle?: boolean;
}

const versLigne = (f: FormuleAbonnement): Ligne => ({
  code: f.code, nom: f.nom, description: f.description ?? '',
  prixMensuel: String(f.prixMensuel), limiteProduits: f.limiteProduits === null ? '' : String(f.limiteProduits), actif: f.actif,
});

const versFormule = (l: Ligne): FormuleAbonnement => ({
  code: l.code.trim().toLowerCase(), nom: l.nom.trim(), description: l.description.trim(),
  prixMensuel: Number(l.prixMensuel), limiteProduits: l.limiteProduits.trim() === '' ? null : Number(l.limiteProduits), actif: l.actif,
});

const codeDepuisNom = (nom: string) =>
  nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);

/**
 * Édition des formules d'abonnement vendeur (enregistrées ensemble).
 * La formule « gratuit » est obligatoire : seuls son nom, sa description et sa limite changent.
 * Le code d'une formule existante n'est pas modifiable (il est référencé par les boutiques).
 * Le parent remonte le composant (prop `key`) après chaque enregistrement pour repartir de la version serveur.
 */
export default function EditeurFormules({ formules, delaiGraceJours, symbole, abonnes, enregistrement, onEnregistrer }: {
  formules: FormuleAbonnement[];
  delaiGraceJours: number;
  symbole: string;
  /** Boutiques abonnées par code de formule */
  abonnes: Record<string, number>;
  enregistrement: boolean;
  onEnregistrer: (formules: FormuleAbonnement[], delaiGraceJours: number) => void;
}) {
  const [lignes, setLignes] = useState<Ligne[]>(() => formules.map(versLigne));
  const [grace, setGrace] = useState(String(delaiGraceJours));

  const maj = (i: number, champ: Partial<Ligne>) =>
    setLignes((ls) => ls.map((l, j) => {
      if (j !== i) return l;
      const suivante = { ...l, ...champ };
      if (l.nouvelle && champ.nom !== undefined) suivante.code = codeDepuisNom(champ.nom);
      return suivante;
    }));

  const ajouter = () => setLignes((ls) => [...ls, { code: '', nom: '', description: '', prixMensuel: '', limiteProduits: '', actif: true, nouvelle: true }]);
  const retirer = (i: number) => setLignes((ls) => ls.filter((_, j) => j !== i));

  const modifie = JSON.stringify(lignes.map(versFormule)) !== JSON.stringify(formules.map((f) => versFormule(versLigne(f))))
    || grace !== String(delaiGraceJours);

  const champ = 'w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-accent';

  return (
    <form onSubmit={(e) => { e.preventDefault(); onEnregistrer(lignes.map(versFormule), Number(grace)); }}>
      <div className="overflow-x-auto -mx-1">
        <table className="w-full text-sm min-w-[720px]">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-[#74777d]">
              <th className="px-1 pb-2 font-semibold">Nom</th>
              <th className="px-1 pb-2 font-semibold">Description</th>
              <th className="px-1 pb-2 font-semibold w-32">Prix / mois ({symbole})</th>
              <th className="px-1 pb-2 font-semibold w-32">Produits max</th>
              <th className="px-1 pb-2 font-semibold w-20 text-center">En vente</th>
              <th className="px-1 pb-2 font-semibold w-20 text-center">Abonnés</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody className="align-top">
            {lignes.map((l, i) => {
              const gratuite = l.code === 'gratuit';
              const nb = abonnes[l.code] ?? 0;
              return (
                <tr key={l.nouvelle ? `n-${i}` : l.code} className="border-t border-gray-100">
                  <td className="px-1 py-2">
                    <input value={l.nom} onChange={(e) => maj(i, { nom: e.target.value })} maxLength={40} required className={champ} aria-label="Nom de la formule" />
                    <span className="block text-[10px] text-[#74777d] mt-0.5 font-mono">{l.code || '—'}</span>
                  </td>
                  <td className="px-1 py-2">
                    <input value={l.description} onChange={(e) => maj(i, { description: e.target.value })} maxLength={200} className={champ} aria-label="Description" />
                  </td>
                  <td className="px-1 py-2">
                    <input type="number" min={gratuite ? 0 : 1} step={1} value={gratuite ? '0' : l.prixMensuel} disabled={gratuite} required
                      onChange={(e) => maj(i, { prixMensuel: e.target.value })} className={`${champ} disabled:bg-gray-50`} aria-label="Prix mensuel" />
                  </td>
                  <td className="px-1 py-2">
                    <input type="number" min={1} step={1} value={l.limiteProduits} placeholder="Illimité"
                      onChange={(e) => maj(i, { limiteProduits: e.target.value })} className={champ} aria-label="Nombre maximum de produits" />
                  </td>
                  <td className="px-1 py-2 text-center">
                    <input type="checkbox" checked={l.actif} disabled={gratuite} onChange={(e) => maj(i, { actif: e.target.checked })}
                      className="mt-2 w-4 h-4 accent-[#FC7701]" aria-label="Formule proposée à la vente" />
                  </td>
                  <td className="px-1 py-2 text-center tabular-nums text-[#74777d] pt-3.5">{gratuite ? '—' : nb}</td>
                  <td className="px-1 py-2">
                    {!gratuite && (
                      <button type="button" onClick={() => retirer(i)} disabled={nb > 0}
                        title={nb > 0 ? 'Des boutiques ont cette formule : décochez « En vente » plutôt' : 'Supprimer la formule'}
                        className="mt-1 p-1.5 rounded-lg text-red-500 hover:bg-red-50 disabled:opacity-30 disabled:cursor-not-allowed">
                        <Trash2 size={15} />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 pt-4 border-t border-gray-100 flex flex-wrap items-end gap-3">
        <button type="button" onClick={ajouter} disabled={lignes.length >= 10}
          className="h-[38px] px-3 rounded-xl border border-gray-200 text-sm font-semibold text-primary inline-flex items-center gap-1.5 disabled:opacity-40">
          <Plus size={14} /> Ajouter une formule
        </button>
        <label className="ml-auto">
          <span className="block text-xs font-semibold text-[#74777d] mb-1">Délai de grâce après échéance (jours)</span>
          <input type="number" min={0} max={30} step={1} value={grace} onChange={(e) => setGrace(e.target.value)} className={`${champ} w-40`} />
        </label>
        <button type="submit" disabled={!modifie || enregistrement}
          className="h-[38px] px-4 rounded-xl bg-primary text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center gap-1.5">
          {enregistrement && <Loader2 size={14} className="animate-spin" />} Enregistrer les formules
        </button>
      </div>
      <p className="text-[11px] text-[#74777d] mt-3 leading-relaxed">
        Une modification de prix vaut pour les prochains paiements : ce qui a déjà été payé ne change pas.
        Baisser une limite ne retire aucun produit en ligne : la nouvelle limite bloque seulement les nouvelles publications, puis s'applique au prochain renouvellement ou à l'échéance.
      </p>
    </form>
  );
}
