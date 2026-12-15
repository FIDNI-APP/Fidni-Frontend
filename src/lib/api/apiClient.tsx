// src/lib/api/apiClient.tsx
import axios from 'axios';

const ACCESS_KEY = 'token';
const REFRESH_KEY = 'refresh_token';

// Create the API instance without setting the Authorization header initially
// VITE_API_URL (facultatif) : une API locale pour tester sans toucher la production
// (ex. VITE_API_URL=http://localhost:8000/api npm run dev). Absente ou vide : l'API de fidni.fr.
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'https://api.fidni.fr/api',
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

export function storeTokens(access: string, refresh?: string) {
  localStorage.setItem(ACCESS_KEY, access);
  if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  delete api.defaults.headers.common['Authorization'];
}

/**
 * Identifiant de cet appareil (20/11/2026, backend users/bans.py) : un nombre au hasard gardé dans le navigateur,
 * envoyé avec chaque requête. Quand l'équipe bannit un compte, ses appareils ne peuvent plus créer de compte. Rien
 * d'autre n'est lu sur l'appareil. Stockage indisponible (navigation privée stricte) : pas d'en-tête.
 */
const APPAREIL_KEY = 'fidni:appareil';
export function appareilId(): string | null {
  try {
    let id = localStorage.getItem(APPAREIL_KEY);
    if (!id || !/^[A-Za-z0-9-]{16,64}$/.test(id)) {
      id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
      localStorage.setItem(APPAREIL_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

/** Émis quand la session ne peut plus être renouvelée : l'AuthContext repasse en visiteur. */
export const SESSION_EXPIRED_EVENT = 'fidni:session-expired';

// Add a request interceptor to dynamically check and add the token
api.interceptors.request.use(
  config => {
    // Get the token from localStorage on each request
    const token = localStorage.getItem(ACCESS_KEY);
    const appareil = appareilId();
    if (appareil) config.headers['X-Fidni-Appareil'] = appareil;

    // Only add the Authorization header if token exists
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else {
      // Remove Authorization header if no token exists
      delete config.headers.Authorization;
    }

    return config;
  },
  error => {
    return Promise.reject(error);
  }
);

function appareilHeaders(): Record<string, string> {
  const id = appareilId();
  return id ? { 'X-Fidni-Appareil': id } : {};
}

let refreshing: Promise<string | null> | null = null;

/**
 * Le serveur n'a pas pu répondre au renouvellement (15/12/2026, Natsu : des élèves déconnectés après les mises en
 * ligne) : pas de réseau, serveur qui redémarre pendant une mise en ligne (502, 503, 504), trop de demandes depuis
 * la même IP (429 : un lycée, un opérateur mobile). La session n'est PAS terminée : on garde les jetons.
 */
export class SessionIndisponible extends Error {
  constructor() { super('session-indisponible'); this.name = 'SessionIndisponible'; }
}

/** Refus définitif : le serveur a lu le jeton et le refuse (expiré, révoqué, invalide). */
function refusDefinitif(err: unknown): boolean {
  const status = (err as { response?: { status?: number } })?.response?.status;
  return status === 400 || status === 401 || status === 403;
}

/** Erreur passagère d'une requête (pas une réponse du serveur sur le fond) : réseau, 5xx, 429, ou renouvellement
 *  impossible pour l'instant. Une telle erreur ne doit jamais faire repasser l'élève en visiteur. */
export function erreurPassagere(err: unknown): boolean {
  const e = err as { response?: { status?: number }; sessionIndisponible?: boolean } | null;
  if (!e) return false;
  if (e.sessionIndisponible) return true;
  const status = e.response?.status;
  return status === undefined || status === 429 || status >= 500;
}

// Pauses entre deux essais de renouvellement (≈ 45 s en tout) : une mise en ligne coupe le serveur moins longtemps.
const PAUSES_RENOUVELLEMENT = [1000, 2500, 5000, 10000, 25000];
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Refus du renouvellement : un autre onglet a peut-être renouvelé juste avant avec le même jeton (chaque jeton de
 * rafraîchissement ne sert qu'une fois depuis le 07/11/2026). Si un jeton neuf apparaît dans le stockage, on le
 * prend ; sinon la session est bien terminée.
 */
async function renouveleAilleurs(utilise: string): Promise<string | null> {
  for (let i = 0; i < 4; i++) {
    const actuel = localStorage.getItem(REFRESH_KEY);
    if (actuel && actuel !== utilise) return localStorage.getItem(ACCESS_KEY);
    await new Promise((r) => setTimeout(r, 400));
  }
  return null;
}

async function renouveler(): Promise<string | null> {
  for (let essai = 0; ; essai++) {
    const refresh = localStorage.getItem(REFRESH_KEY);
    if (!refresh) return null;
    try {
      const r = await axios.post(`${api.defaults.baseURL}/token/refresh/`, { refresh }, { headers: appareilHeaders(), timeout: 15000 });
      storeTokens(r.data.access, r.data.refresh);
      return r.data.access as string;
    } catch (err) {
      // Un autre onglet a renouvelé pendant ce temps : son jeton sert.
      const actuel = localStorage.getItem(REFRESH_KEY);
      if (actuel && actuel !== refresh) return localStorage.getItem(ACCESS_KEY);
      if (refusDefinitif(err)) return renouveleAilleurs(refresh);
      // Serveur injoignable ou occupé : on réessaie, puis on abandonne SANS fermer la session.
      if (essai >= PAUSES_RENOUVELLEMENT.length) throw new SessionIndisponible();
      await attendre(PAUSES_RENOUVELLEMENT[essai]);
    }
  }
}

/**
 * Renouvelle le jeton d'accès (valable 1 h) avec le jeton de rafraîchissement (14 jours).
 * Plusieurs requêtes qui échouent en même temps partagent un seul renouvellement.
 * Renvoie null si la session est vraiment terminée ; lève SessionIndisponible si le serveur ne répond pas.
 */
export function refreshAccessToken(): Promise<string | null> {
  if (!refreshing) {
    refreshing = renouveler().finally(() => { refreshing = null; });
  }
  return refreshing;
}

// 401 = jeton expiré ou invalide : on le renouvelle en silence, puis on rejoue la requête.
// Un 403 (« pas le droit ») ne touche PAS à la session : avant, il déconnectait l'élève.
api.interceptors.response.use(
  response => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 &&
        originalRequest?.headers?.Authorization &&
        !originalRequest._retry) {
      originalRequest._retry = true;

      let fresh: string | null;
      try {
        fresh = await refreshAccessToken();
      } catch {
        // Serveur injoignable : l'élève reste connecté, cette requête échoue simplement (la suivante réessaiera).
        error.sessionIndisponible = true;
        return Promise.reject(error);
      }
      if (fresh) {
        originalRequest.headers.Authorization = `Bearer ${fresh}`;
        return api(originalRequest);
      }

      // Session terminée : on repasse en visiteur et on rejoue sans jeton (lecture publique).
      clearTokens();
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
      delete originalRequest.headers.Authorization;
      return api(originalRequest);
    }

    return Promise.reject(error);
  }
);
