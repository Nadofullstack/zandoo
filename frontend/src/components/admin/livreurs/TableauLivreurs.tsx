import { useState } from 'react';
import { Eye, Trash2, Loader2, CheckCircle2 } from 'lucide-react';
import type { Livreur } from '../../../types/admin';
import BadgeStatutLivreur from './BadgeStatutLivreur';
import ModalConfirmation from '../modal/ModalConfirmation';
import ModalDetailLivreur from './ModalDetailLivreur';

interface Props {
  livreurs: Livreur[];
  chargementAction: string | null;
  onSupprimer: (id: string) => void;
}

const LIBELLE_VEHICULE: Record<string, string> = {
  moto:        'Moto',
  velo:        'Vélo',
  voiture:     'Voiture',
  camionnette: 'Camionnette',
  autre:       'Autre',
};

function AvatarLivreur({ livreur }: { livreur: Livreur }) {
  if (livreur.utilisateur?.avatar) {
    return (
      <img
        src={livreur.utilisateur.avatar}
        alt={livreur.utilisateur.fullName}
        className="w-9 h-9 rounded-full object-cover border border-gray-200 shrink-0"
      />
    );
  }
  const initiales = (livreur.utilisateur?.fullName ?? 'LV')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="w-9 h-9 rounded-full bg-cyan-100 flex items-center justify-center shrink-0">
      <span className="text-xs font-bold text-cyan-700">{initiales}</span>
    </div>
  );
}

export default function TableauLivreurs({
  livreurs,
  chargementAction,
  onSupprimer,
}: Props) {
  const [suppressionId, setSuppressionId] = useState<{ id: string; nom: string } | null>(null);
  const [livreurDetailId, setLivreurDetailId] = useState<string | null>(null);

  if (livreurs.length === 0) {
    return (
      <p className="text-center py-16 text-sm text-[#74777d]">
        Aucun livreur trouvé pour ces critères.
      </p>
    );
  }

  return (
    <>
      {/* Mobile et tablette : cartes (9 colonnes ne tiennent qu'à partir de xl) */}
      <ul className="xl:hidden grid gap-3 md:grid-cols-2" aria-label="Liste des livreurs">
        {livreurs.map((l) => {
          const enCours = chargementAction === l._id;
          return (
            <li key={l._id} className="rounded-xl border border-gray-200 bg-white p-3.5 flex flex-col">
              <div className="flex items-start gap-3">
                <AvatarLivreur livreur={l} />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-primary text-sm truncate">{l.utilisateur?.fullName ?? '—'}</p>
                  <p className="text-xs text-[#74777d] truncate">{l.creerPar?.nomEntreprise ?? '—'}</p>
                </div>
                <BadgeStatutLivreur statut={l.statut} />
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 mt-3 text-xs">
                <div className="min-w-0"><dt className="text-[#74777d]">Téléphone</dt><dd className="text-primary truncate">{l.telephone || l.utilisateur?.phone || '—'}</dd></div>
                <div className="min-w-0"><dt className="text-[#74777d]">Ville</dt><dd className="text-primary truncate">{l.villeService || '—'}</dd></div>
                <div className="min-w-0"><dt className="text-[#74777d]">Véhicule</dt><dd className="text-primary truncate">{l.typeVehicule ? LIBELLE_VEHICULE[l.typeVehicule] : '—'}{l.numeroplaque ? ` · ${l.numeroplaque}` : ''}</dd></div>
                <div className="min-w-0"><dt className="text-[#74777d]">Profil</dt><dd className={l.profilComplete ? 'text-green-700 font-semibold' : 'text-[#74777d]'}>{l.profilComplete ? 'Complet' : 'Incomplet'}</dd></div>
              </dl>
              <div className="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-gray-100">
                <span className="text-xs text-[#74777d] truncate">{l.utilisateur?.email ?? '—'}</span>
                <div className="flex items-center shrink-0">
                  {enCours ? <Loader2 size={17} className="animate-spin text-accent" /> : (
                    <>
                      <button onClick={() => setLivreurDetailId(l._id)} aria-label={`Voir les détails de ${l.utilisateur?.fullName ?? 'ce livreur'}`} className="p-2 rounded-lg text-primary hover:bg-primary/10"><Eye size={17} /></button>
                      <button onClick={() => setSuppressionId({ id: l._id, nom: l.utilisateur?.fullName ?? '—' })} aria-label={`Supprimer ${l.utilisateur?.fullName ?? 'ce livreur'}`} className="p-2 rounded-lg text-red-500 hover:bg-red-50"><Trash2 size={17} /></button>
                    </>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="hidden xl:block overflow-x-auto rounded-xl border border-gray-200">
        <table className="w-full text-sm" aria-label="Liste des livreurs">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              {['Livreur', 'Boutique', 'Contact', 'Véhicule', 'Ville', 'Profil', 'Statut', 'Inscription', 'Actions'].map((h) => (
                <th
                  key={h}
                  className="text-left px-4 py-3 text-xs font-semibold text-[#74777d] uppercase tracking-wider whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {livreurs.map((l) => {
              const enCours = chargementAction === l._id;
              return (
                <tr key={l._id} className="hover:bg-gray-50/60 transition-colors">

                  {/* Livreur */}
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <AvatarLivreur livreur={l} />
                      <p className="font-semibold text-primary truncate max-w-[150px]">
                        {l.utilisateur?.fullName ?? '—'}
                      </p>
                    </div>
                  </td>

                  {/* Boutique du vendeur créateur */}
                  <td className="px-4 py-3.5 text-xs text-primary">
                    {l.creerPar?.nomEntreprise ?? '—'}
                  </td>

                  {/* Contact */}
                  <td className="px-4 py-3.5">
                    <p className="text-primary text-xs truncate max-w-[150px]">{l.utilisateur?.email ?? '—'}</p>
                    <p className="text-[#74777d] text-xs mt-0.5">{l.telephone || l.utilisateur?.phone || '—'}</p>
                  </td>

                  {/* Véhicule */}
                  <td className="px-4 py-3.5">
                    <p className="text-primary text-xs">{l.typeVehicule ? LIBELLE_VEHICULE[l.typeVehicule] : '—'}</p>
                    {l.numeroplaque && (
                      <p className="text-[#74777d] text-xs font-mono mt-0.5">{l.numeroplaque}</p>
                    )}
                  </td>

                  {/* Ville */}
                  <td className="px-4 py-3.5 text-xs text-primary">{l.villeService || '—'}</td>

                  {/* Profil complet */}
                  <td className="px-4 py-3.5">
                    {l.profilComplete ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700">
                        <CheckCircle2 size={13} aria-hidden="true" />Complet
                      </span>
                    ) : (
                      <span className="text-xs text-[#74777d]">Incomplet</span>
                    )}
                  </td>

                  {/* Statut */}
                  <td className="px-4 py-3.5">
                    <BadgeStatutLivreur statut={l.statut} />
                  </td>

                  {/* Inscription */}
                  <td className="px-4 py-3.5 text-xs text-[#74777d] whitespace-nowrap">
                    {new Date(l.createdAt).toLocaleDateString('fr-FR', {
                      day: '2-digit', month: 'short', year: 'numeric',
                    })}
                  </td>

                  {/* Actions : Voir + Supprimer uniquement */}
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-1">
                      {enCours ? (
                        <Loader2 size={17} className="animate-spin text-accent" />
                      ) : (
                        <>
                          <button
                            onClick={() => setLivreurDetailId(l._id)}
                            title="Voir les détails"
                            aria-label={`Voir les détails de ${l.utilisateur?.fullName ?? 'ce livreur'}`}
                            className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-colors"
                          >
                            <Eye size={16} />
                          </button>
                          <button
                            onClick={() =>
                              setSuppressionId({ id: l._id, nom: l.utilisateur?.fullName ?? '—' })
                            }
                            title="Supprimer"
                            aria-label={`Supprimer ${l.utilisateur?.fullName ?? 'ce livreur'}`}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 size={16} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal de confirmation de suppression */}
      <ModalConfirmation
        ouvert={!!suppressionId}
        titre="Supprimer ce livreur ?"
        description={`Le compte de « ${suppressionId?.nom ?? ''} » sera supprimé définitivement. Cette action est irréversible.`}
        labelConfirmer="Supprimer"
        variante="danger"
        avecRaison={false}
        chargement={!!chargementAction}
        onConfirmer={() => {
          if (suppressionId) onSupprimer(suppressionId.id);
          setSuppressionId(null);
        }}
        onAnnuler={() => setSuppressionId(null)}
      />

      {/* Modal de détails (lecture seule) */}
      <ModalDetailLivreur
        livreurId={livreurDetailId}
        onFermer={() => setLivreurDetailId(null)}
      />
    </>
  );
}
