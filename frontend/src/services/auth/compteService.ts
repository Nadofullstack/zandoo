import api from '../api';

/**
 * Sécurité du compte : mot de passe oublié, changement de mot de passe,
 * vérification d'e-mail, déconnexion des autres appareils.
 * Chaque fonction renvoie le message à afficher à l'utilisateur.
 */

const message = (data: { message?: string }) => data.message ?? '';

export async function demanderReinitialisation(email: string): Promise<string> {
  const { data } = await api.post('/auth/mot-de-passe-oublie', { email });
  return message(data);
}

export async function reinitialiserMotDePasse(token: string, motDePasse: string): Promise<string> {
  const { data } = await api.post('/auth/reinitialiser-mot-de-passe', { token, motDePasse });
  return message(data);
}

export async function changerMotDePasse(motDePasseActuel: string, nouveauMotDePasse: string): Promise<string> {
  const { data } = await api.put('/auth/mot-de-passe', { motDePasseActuel, nouveauMotDePasse });
  return message(data);
}

export async function verifierEmail(token: string): Promise<string> {
  const { data } = await api.post('/auth/verifier-email', { token });
  return message(data);
}

export async function renvoyerVerification(): Promise<string> {
  const { data } = await api.post('/auth/verification-email');
  return message(data);
}

export async function deconnecterAutresAppareils(): Promise<string> {
  const { data } = await api.post('/auth/deconnexion-autres-appareils');
  return message(data);
}
