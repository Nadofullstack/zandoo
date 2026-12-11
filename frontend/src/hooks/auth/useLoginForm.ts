import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { loginUser, type ApiServiceError } from '../../services/auth/authService';

export interface LoginFormState {
  identifier: string;
  password: string;
  remember: boolean;
}

export interface LoginErrors {
  identifier?: string;
  password?: string;
  global?: string;
}

const INITIAL: LoginFormState = { identifier: '', password: '', remember: false };

export function useLoginForm() {
  const navigate = useNavigate();
  const location = useLocation();
  /* Page protégée demandée avant la connexion (posée par les gardes de route) */
  const etat = location.state as { from?: string; redirectAfterLogin?: string } | null;
  const origine = etat?.from ?? etat?.redirectAfterLogin;
  const retourInterne = origine?.startsWith('/') && !origine.startsWith('//') ? origine : null;
  const [form, setForm] = useState<LoginFormState>(INITIAL);
  const [errors, setErrors] = useState<LoginErrors>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
    setErrors((prev) => ({ ...prev, [name]: undefined, global: undefined }));
  }

  function validate(): LoginErrors {
    const errs: LoginErrors = {};
    const email = form.identifier.trim();
    if (!email) errs.identifier = "L'adresse e-mail est requise.";
    else if (!/^\S+@\S+\.\S+$/.test(email)) errs.identifier = 'Adresse e-mail invalide.';
    if (!form.password) errs.password = 'Le mot de passe est requis.';
    return errs;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const clientErrors = validate();
    if (Object.keys(clientErrors).length > 0) { setErrors(clientErrors); return; }

    setIsLoading(true);
    setErrors({});

    try {
      const reponse = await loginUser(form.identifier.trim(), form.password);
      setIsSuccess(true);

      /* Redirection selon le rôle — délai court pour afficher le message succès */
      const role = reponse.data?.user?.role;
      setTimeout(() => {
        if (role === 'admin') {
          navigate('/admin');
        } else if (role === 'livreur') {
          navigate('/livreur/tableau-de-bord');
        } else {
          navigate(retourInterne ?? '/', { replace: true });
        }
      }, 1200);
    } catch (err) {
      const apiErr = err as ApiServiceError;
      if (apiErr.errors?.length) {
        const fieldErrors: LoginErrors = {};
        for (const fe of apiErr.errors) {
          (fieldErrors as Record<string, string>)[fe.field] = fe.message;
        }
        setErrors(fieldErrors);
      } else {
        setErrors({ global: apiErr.message });
      }
    } finally {
      setIsLoading(false);
    }
  }

  return { form, errors, isLoading, isSuccess, handleChange, handleSubmit };
}
