// src/contexts/AuthContext.tsx
import React, { createContext, useState, useEffect, useContext } from 'react';
import { User } from '@/types';
import { getCurrentUser, login as apiLogin, logout as apiLogout, register as apiRegister } from '@/lib/api';
import { loginWithGoogle as apiLoginWithGoogle, type GoogleLoginResult, type SignupConsents } from '@/lib/api/authApi';
import { SESSION_EXPIRED_EVENT } from '@/lib/api/apiClient';



interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  /** Connexion avec Google (jeton d'identité) ; `consents` pour créer un compte. Renvoie aussi `created`. */
  loginWithGoogle: (credential: string, consents?: SignupConsents) => Promise<GoogleLoginResult>;
  logout: () => Promise<void>;
  /** Inscription sans connexion : { detail: 'verification_email_sent' | 'verification_email_failed', email }. */
  register: (username: string, email: string, password: string, consents: SignupConsents) => Promise<{ detail?: string; email?: string }>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

/** Comme useAuth, sans exiger le fournisseur (composants réutilisés hors de l'application : éditeurs, aperçus). */
export const useAuthOptional = () => useContext(AuthContext);

/**
 * Dernier profil connu, gardé dans ce navigateur (15/12/2026, Natsu : des élèves se croyaient déconnectés après une
 * mise en ligne). Pendant qu'une mise en ligne redémarre le serveur, /auth/user/ ne répond pas : avant, le site
 * affichait alors l'élève en visiteur alors que sa session était intacte. Effacé à la déconnexion et quand la
 * session est vraiment terminée.
 */
const MOI_KEY = 'fidni:moi';
function lireMoi(): User | null {
  try {
    const v = localStorage.getItem(MOI_KEY);
    return v && localStorage.getItem('token') ? { ...JSON.parse(v), isAuthenticated: true } : null;
  } catch { return null; }
}
function garderMoi(u: User | null) {
  try {
    if (u) localStorage.setItem(MOI_KEY, JSON.stringify(u)); else localStorage.removeItem(MOI_KEY);
  } catch { /* stockage indisponible */ }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUserState] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const setUser = (u: User | null) => { setUserState(u); garderMoi(u); };
  const connecte = (data: Omit<User, 'isAuthenticated'>) => setUser({ ...data, isAuthenticated: true } as User);

  /** 'ok' : réponse du serveur (connecté ou non) ; 'passager' : serveur injoignable, l'élève reste connecté. */
  const chargerMoi = async (): Promise<'ok' | 'passager'> => {
    try {
      const userData = await getCurrentUser();
      if (userData) connecte(userData); else setUser(null);
      return 'ok';
    } catch {
      // Mise en ligne en cours ou réseau coupé : on garde le profil affiché (ou le dernier connu).
      setUserState((prev) => prev ?? lireMoi());
      return 'passager';
    }
  };
  const refreshUser = async () => { await chargerMoi(); };

  // Session impossible à renouveler (jeton refusé par le serveur) : on repasse en visiteur.
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  // Au démarrage : le profil. Serveur injoignable : on réessaie (2 s, 4 s, 8 s… jusqu'à 30 s d'écart) sans jamais
  // déconnecter ; après deux essais, la page s'affiche avec le dernier profil connu.
  useEffect(() => {
    let annule = false;
    let minuteur: number | undefined;
    const essayer = async (n: number) => {
      const r = await chargerMoi();
      if (annule) return;
      if (r === 'ok' || !localStorage.getItem('token')) { setIsLoading(false); return; }
      if (n >= 1) setIsLoading(false);
      minuteur = window.setTimeout(() => { void essayer(n + 1); }, Math.min(30000, 2000 * 2 ** n));
    };
    setIsLoading(true);
    void essayer(0);
    return () => { annule = true; window.clearTimeout(minuteur); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (identifier: string, password: string) => {
    setIsLoading(true);
    try {
      const data = await apiLogin(identifier, password);
      // La connexion renvoie déjà le profil : pas besoin d'une seconde requête.
      if (data?.user) connecte(data.user);
      else await refreshUser();
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithGoogle = async (credential: string, consents?: SignupConsents) => {
    // Pas de isLoading ici : un refus « consent_required » est attendu et ne doit pas faire clignoter l'app.
    const data = await apiLoginWithGoogle(credential, consents);
    if (data?.user) connecte(data.user);
    else await refreshUser();
    return data;
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await apiLogout();
    } finally {
      setUser(null);
      setIsLoading(false);
    }
  };
  
  const register = async (username: string, email: string, password: string, consents: SignupConsents) => {
    setIsLoading(true);
    try {
      // No auto-login: the account is created inactive and must confirm its
      // email first. The caller shows a "check your inbox" screen.
      const response = await apiRegister(username, email, password, consents);
      return response;
    } finally {
      setIsLoading(false);
    }
  };
  
  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        loginWithGoogle,
        logout,
        register,
        refreshUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};