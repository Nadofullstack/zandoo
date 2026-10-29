import { useState } from 'react';
import { Eye, UserCheck, Ban, Trash2, Loader2, Mail, CheckCircle2 } from 'lucide-react';
import type { LivreurVendeur } from '../../../types/vendeur/livreur';
import BadgeStatutLivreur from './BadgeStatutLivreur';
import ModalConfirmation from '../../admin/modal/ModalConfirmation';
import ModalDetailLivreur from './ModalDetailLivreur';

interface Props {
  livreurs: LivreurVendeur[];
  chargementAction: string | null;
  onActiver: (id: string, raison?: string) => void;
  onSuspendre: (id: string, raison?: string) => void;
  onSupprimer: (id: string) => void;
  onRenvoyerInvitation: (id: string) => void;
}

type TypeModal = 'activer' | 'suspendre' | 'supprimer' | 'renvoi';

interface EtatModal {
  ouvert: boolean;
  type: TypeModal;
  id: string;
  nom: string;
}

const MODAL_INIT: EtatModal = { ouvert: false, type: 'activer', id: '', nom: '' };

const LIBELLE_VEHICULE: Record<string, string> = {
  moto:        'Moto',
  velo:        'Vélo',
  voiture:     'Voiture',
  camionnette: 'Camionnette',
  autre:       'Autre',
};

function AvatarLivreur({ livreur }: { livreur: LivreurVendeur }) {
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
  onActiver,
  onSuspendre,
  onSupprimer,
  onRenvoyerInvitation,
}: Props) {
  const [modal, setModal]               = useState<EtatModal>(MODAL_INIT);
  const [livreurDetailId, setLivreurDetailId] = useState<string | null>(null);

  const ouvrir = (type: TypeModal, l: LivreurVendeur) =>
    setModal({ ouvert: true, type, id: l._id, nom: l.utilisateur?.fullName ?? '—' });
  const fermer = () => setModal(MODAL_INIT);

  const handleConfirmer = (raison?: string) => {
    if (modal.type === 'activer')   onActiver(modal.id, raison);
    if (modal.type === 'suspendre') onSuspendre(modal.id, raison);
    if (modal.type === 'supprimer') onSupprimer(modal.id);
    if (modal.type === 'renvoi')    onRenvoyerInvitation(modal.id);
    fermer();
  };

  if (livreurs.length === 0) {
    return (
      <p className="text-center py-16 text-sm text-[#74777d]">
        Aucun livreur trouvé pour ces critères.
      </p>
    );
  }

  return (
    <>
      {/* Mobile et tablette : cartes (8 colonnes ne tiennent qu'à partir de xl) */}
      <ul className="xl:hidden grid gap-3 md:grid-cols-2" aria-label="Liste de mes livreurs">
        {livreurs.map((l) => {
          const enCours = chargementAction === l._id;
          const nom = l.utilisateur?.fullName ?? 'ce livreur';
          return (
            <li key={l._id} className="rounded-xl border border-gray-200 bg-white p-3.5 flex flex-col">
              <div className="flex items-start gap-3">
                <AvatarLivreur livreur={l} />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-primary text-sm truncate">{l.utilisateur?.fullName ?? '—'}</p>
                  <p className="text-xs text-[#74777d] truncate">{l.utilisateur?.email ?? '—'}</p>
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
                <span className="text-xs text-[#74777d]">
                  Ajouté le {new Date(l.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                </span>
                <div className="flex items-center shrink-0">
                  {enCours ? <Loader2 size={17} className="animate-spin text-accent" /> : (
                    <>
                      <button onClick={() => setLivreurDetailId(l._id)} aria-label={`Voir les détails de ${nom}`}
                        className="p-2 rounded-lg text-primary hover:bg-primary/10"><Eye size={17} /></button>
                      {l.statut === 'suspendu' ? (
                        <button onClick={() => ouvrir('activer', l)} aria-label={`Activer ${nom}`}
                          className="p-2 rounded-lg text-green-600 hover:bg-green-50"><UserCheck size={17} /></button>
                      ) : (
                        <button onClick={() => ouvrir('suspendre', l)} aria-label={`Suspendre ${nom}`}
                          className="p-2 rounded-lg text-orange-500 hover:bg-orange-50"><Ban size={17} /></button>
                      )}
                      {!l.profilComplete && (
                        <button onClick={() => ouvrir('renvoi', l)} aria-label={`Renvoyer l'invitation à ${nom}`}
                          className="p-2 rounded-lg text-blue-500 hover:bg-blue-50"><Mail size={17} /></button>
                      )}
                      <button onClick={() => ouvrir('supprimer', l)} aria-label={`Supprimer ${nom}`}
                        className="p-2 rounded-lg text-red-500 hover:bg-red-50"><Trash2 size={17} /></button>
                    </>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="hidden xl:block overflow-x-auto rounded-xl border border-gray-200">
        <table className="w-full text-sm" aria-label="Liste de mes livreurs">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              {['Livreur', 'Contact', 'Véhicule', 'Ville', 'Profil', 'Statut', 'Ajouté le', 'Actions'].map((h) => (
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

                  {/* Profil */}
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
                  <td className="px-4 py-3.5"><BadgeStatutLivreur statut={l.statut} /></td>

                  {/* Date */}
                  <td className="px-4 py-3.5 text-xs text-[#74777d] whitespace-nowrap">
                    {new Date(l.createdAt).toLocaleDateString('fr-FR', {
                      day: '2-digit', month: 'short', year: 'numeric',
                    })}
                  </td>

                  {/* Actions */}
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-1">
                      {enCours ? (
                        <Loader2 size={17} className="animate-spin text-accent" />
                      ) : (
                        <>
                          <button onClick={() => setLivreurDetailId(l._id)} title="Voir les détails"
                            className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-colors">
                            <Eye size={16} />
                          </button>
                          {l.statut === 'suspendu' && (
                            <button onClick={() => ouvrir('activer', l)} title="Activer"
                              className="p-1.5 rounded-lg text-green-600 hover:bg-green-50 transition-colors">
                              <UserCheck size={16} />
                            </button>
                          )}
                          {l.statut !== 'suspendu' && (
                            <button onClick={() => ouvrir('suspendre', l)} title="Suspendre"
                              className="p-1.5 rounded-lg text-orange-500 hover:bg-orange-50 transition-colors">
                              <Ban size={16} />
                            </button>
                          )}
                          {!l.profilComplete && (
                            <button onClick={() => ouvrir('renvoi', l)} title="Renvoyer l'invitation"
                              className="p-1.5 rounded-lg text-blue-500 hover:bg-blue-50 transition-colors">
                              <Mail size={16} />
                            </button>
                          )}
                          <button onClick={() => ouvrir('supprimer', l)} title="Supprimer"
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors">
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

      <ModalConfirmation
        ouvert={modal.ouvert}
        titre={
          modal.type === 'activer'   ? 'Activer ce livreur ?'      :
          modal.type === 'suspendre' ? 'Suspendre ce livreur ?'    :
          modal.type === 'renvoi'    ? "Renvoyer l'invitation ?"   :
                                       'Supprimer définitivement ?'
        }
        description={
          modal.type === 'activer'   ? `« ${modal.nom} » pourra à nouveau livrer.`                                                                          :
          modal.type === 'suspendre' ? `« ${modal.nom} » ne pourra plus accéder à la plateforme.`                                                            :
          modal.type === 'renvoi'    ? `Un nouvel email d'invitation sera envoyé à « ${modal.nom} » avec un nouveau mot de passe temporaire.`               :
                                       `Le compte de « ${modal.nom} » sera supprimé définitivement. Cette action est irréversible.`
        }
        labelConfirmer={
          modal.type === 'activer'   ? 'Activer'   :
          modal.type === 'suspendre' ? 'Suspendre' :
          modal.type === 'renvoi'    ? 'Renvoyer'  :
                                       'Supprimer'
        }
        variante={
          modal.type === 'activer' ? 'success' :
          modal.type === 'renvoi'  ? 'warning'  :
                                      'danger'
        }
        avecRaison={modal.type === 'suspendre'}
        labelRaison="Raison de la suspension (optionnel)"
        chargement={!!chargementAction}
        onConfirmer={handleConfirmer}
        onAnnuler={fermer}
      />

      <ModalDetailLivreur
        livreurId={livreurDetailId}
        onFermer={() => setLivreurDetailId(null)}
      />
    </>
  );
}
