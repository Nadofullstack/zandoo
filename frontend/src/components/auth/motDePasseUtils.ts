/** Règle de mot de passe identique à celle du serveur. */
export const motDePasseValide = (v: string) => v.length >= 8 && /[A-Z]/.test(v) && /[a-z]/.test(v) && /\d/.test(v);

export const MESSAGE_REGLE_MOT_DE_PASSE =
  'Le mot de passe doit contenir au moins 8 caractères, dont une majuscule, une minuscule et un chiffre.';
