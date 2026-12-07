/**
 * Messagerie (13/11/2026, backend apps/messagerie) : messages privés, salles de travail, appels.
 * Seulement entre abonnés mutuels (règle de Natsu) : le serveur refuse le reste (403).
 */
import { api } from './apiClient';

export interface Membre {
  id: number;
  username: string;
  display_name?: string;
  avatar?: string | null;
  is_deleted?: boolean;
  role?: 'eleve' | 'prof' | 'equipe';
  level?: string | null;
  lu_jusqu_a?: string | null;
  /** Salle de travail : la question où il en est (ancre de la page du sujet). */
  question?: string;
}

export interface ContenuTag {
  id: number;
  type: 'exercise' | 'exam' | 'lesson';
  title: string;
  url: string;
  difficulty?: string;
  level?: string | null;
  chapter?: string | null;
}

export type TypeMessage = 'texte' | 'invitation' | 'appel' | 'systeme' | 'partage' | 'image' | 'vocal' | 'defi' | 'resultat';

/** Carte d'un partage (04/12/2026), construite par le serveur. */
export interface Partage {
  genre: 'contenu' | 'question' | 'theoreme' | 'astuce' | 'liste';
  contenu?: ContenuTag;
  numero?: string;
  extrait?: string;
  theoreme?: { id: number; nom: string; niveau: string | null; chapitre: string | null; url: string };
  astuce?: { slug: string; titre: string; resume: string; niveau: string; chapitre: string; url: string };
  /** Liste de révision (08/12/2026), figée à l'envoi : exercices et devoirs dans l'ordre. */
  liste?: { nom: string; description: string; nb: number; devoirs?: number; contenus: number[]; apercu: string[]; chapitres: string[] };
}

/** Défi entre amis : le défi du jour ou le quiz d'un chapitre. */
export interface DonneesDefi {
  genre: 'jour' | 'quiz';
  url: string;
  date?: string; titre?: string; theme?: string; difficulte?: string;
  chapitre?: { id: number; nom: string }; niveau?: { id: number; nom: string } | null; type?: 'cours' | 'approfondissement';
}

/** Résultat que l'élève choisit de partager (relu par le serveur dans ses données). */
export interface Resultat {
  genre: 'defi' | 'serie' | 'quiz';
  id: string | number;
  titre?: string; essais?: number; jours?: number; chapitre?: string; type?: string; score?: number; max?: number;
}

export interface Minuteur { debut: string; travail: number; pause: number; par: number }

export interface LigneDefi {
  user: number; etat: 'pas_encore' | 'en_cours' | 'fini'; cache?: boolean;
  trouve?: boolean; essais?: number; indices?: number; score?: number; max?: number;
}

export interface Message {
  id: number;
  conversation: number;
  auteur: number | null;
  type: TypeMessage;
  texte: string;
  donnees: {
    contenu?: ContenuTag;
    video?: boolean; duree?: number; personnes?: number; manque?: boolean;
    code?: 'ajout' | 'depart' | 'minuteur' | 'minuteur-fin'; membre?: string; travail?: number; pause?: number;
    /** Photo ou note vocale : lien signé (6 h), relatif à l'API. */
    url?: string; largeur?: number; hauteur?: number; mime?: string;
    /** Partage, défi, résultat : lus avec les types Partage, DonneesDefi, Resultat selon `type`. */
    genre?: string;
    numero?: string; extrait?: string; theoreme?: Partage['theoreme']; astuce?: Partage['astuce']; liste?: Partage['liste'];
    date?: string; titre?: string; theme?: string; difficulte?: string;
    chapitre?: { id: number; nom: string } | string; niveau?: { id: number; nom: string } | null; type?: string;
    essais?: number; jours?: number; score?: number; max?: number;
  };
  /** Réactions : genre → ids des membres. */
  reactions?: { bravo?: number[]; merci?: number[] };
  created_at: string;
  supprime: boolean;
  /** Envoi en cours (pas encore confirmé par le serveur). */
  client_id?: string;
  echec?: boolean;
}

export interface EtatAppel {
  id: number;
  conversation: number;
  video: boolean;
  debut: string;
  lance_par: number | null;
  presences: { id: number; user: number }[];
}

export interface Conversation {
  id: number;
  type: 'directe' | 'groupe';
  titre: string;
  titre_libre: string;
  membres: Membre[];
  contenu: ContenuTag | null;
  dernier_message: Message | null;
  dernier_message_at: string;
  non_lus: number;
  lecture_seule: string;
  createur: number | null;
  appel: EtatAppel | null;
  minuteur: Minuteur | null;
}

export const messagerieApi = {
  conversations: () => api.get('/messagerie/conversations/').then((r) => r.data.results as Conversation[]),
  conversation: (id: number) => api.get(`/messagerie/conversations/${id}/`).then((r) => r.data as Conversation),
  /** Une personne : la conversation directe (créée au besoin) ; plusieurs, ou un sujet : un groupe. */
  creer: (membres: string[], opts: { titre?: string; contenu?: number; groupe?: boolean } = {}) =>
    api.post('/messagerie/conversations/', { membres, ...opts }).then((r) => r.data as Conversation),
  renommer: (id: number, titre: string) => api.patch(`/messagerie/conversations/${id}/`, { titre }).then((r) => r.data as Conversation),
  messages: (id: number, avant?: number) =>
    api.get(`/messagerie/conversations/${id}/messages/`, { params: avant ? { avant } : {} })
      .then((r) => r.data as { results: Message[]; suite: boolean }),
  ecrire: (id: number, texte: string, clientId: string) =>
    api.post(`/messagerie/conversations/${id}/messages/`, { texte, client_id: clientId }).then((r) => r.data as Message),
  supprimer: (messageId: number) => api.delete(`/messagerie/messages/${messageId}/`),
  signaler: (messageId: number, motif: string) => api.post(`/messagerie/messages/${messageId}/signaler/`, { motif }),
  lu: (id: number) => api.post(`/messagerie/conversations/${id}/lu/`),
  ajouter: (id: number, membres: string[]) =>
    api.post(`/messagerie/conversations/${id}/membres/`, { membres }).then((r) => r.data as Conversation),
  quitter: (id: number) => api.post(`/messagerie/conversations/${id}/quitter/`),
  inviter: (id: number, contenu: number) => api.post(`/messagerie/conversations/${id}/inviter/`, { contenu }).then((r) => r.data as Message),
  nonLus: () => api.get('/messagerie/non-lus/').then((r) => (r.data.count as number) || 0),
  contacts: (q = '') => api.get('/messagerie/contacts/', { params: q ? { q } : {} }).then((r) => r.data.results as Membre[]),
  avec: (username: string) =>
    api.get(`/messagerie/avec/${encodeURIComponent(username)}/`).then((r) => r.data as { id: number | null; peut_ecrire: boolean }),
  /** Photo (image) ou note vocale (vocal, durée en secondes). */
  fichier: (id: number, genre: 'image' | 'vocal', fichier: Blob, opts: { texte?: string; duree?: number; nom?: string } = {}) => {
    const f = new FormData();
    f.append('genre', genre);
    f.append('fichier', fichier, opts.nom || (genre === 'image' ? 'photo.jpg' : 'note'));
    if (opts.texte) f.append('texte', opts.texte);
    if (opts.duree) f.append('duree', String(opts.duree));
    return api.post(`/messagerie/conversations/${id}/fichier/`, f, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data as Message);
  },
  partager: (id: number, p: { genre: Partage['genre']; id: number | string; ancre?: string; texte?: string }) =>
    api.post(`/messagerie/conversations/${id}/partager/`, p).then((r) => r.data as Message),
  defi: (id: number, p: { genre: 'jour' } | { genre: 'quiz'; chapitre: number; niveau?: number; type?: string }) =>
    api.post(`/messagerie/conversations/${id}/defi/`, p).then((r) => r.data as Message),
  /** Liste de révision reçue : ses exercices en cartes complètes (impression). */
  listeRecue: (messageId: number) => api.get(`/messagerie/messages/${messageId}/liste/`)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .then((r) => r.data as { id: number; nom: string; description: string; items: any[] }),
  /** Ajoute la liste reçue à ses listes de révision (copie à soi ; `deja` : déjà ajoutée). */
  ajouterListe: (messageId: number) => api.post(`/messagerie/messages/${messageId}/liste/ajouter/`)
    .then((r) => r.data as { id: number; name: string; deja: boolean }),
  resultatsDefi: (messageId: number) =>
    api.get(`/messagerie/messages/${messageId}/defi/`).then((r) => r.data as { resultats: LigneDefi[]; moi_fini: boolean }),
  mesResultats: () => api.get('/messagerie/mes-resultats/')
    .then((r) => r.data as { results: Resultat[]; quiz: { id: number; nom: string; niveau: number }[] }),
  partagerResultat: (id: number, r: Resultat) =>
    api.post(`/messagerie/conversations/${id}/resultat/`, { genre: r.genre, id: r.id }).then((x) => x.data as Message),
  reagir: (messageId: number, genre: 'bravo' | 'merci') =>
    api.post(`/messagerie/messages/${messageId}/reaction/`, { genre }).then((r) => r.data as { pose: boolean }),
  minuteur: (id: number, action: 'lancer' | 'arreter', travail = 25, pause = 5) =>
    api.post(`/messagerie/conversations/${id}/minuteur/`, { action, travail, pause }).then((r) => r.data.minuteur as Minuteur | null),
  ticket: () => api.post('/messagerie/ticket/').then((r) => r.data.ticket as string),
  ice: () => api.get('/messagerie/ice/').then((r) => (r.data.iceServers || []) as RTCIceServer[]),
};

/** Message d'erreur du serveur (« Vous devez vous suivre tous les deux… »), sinon un texte générique. */
export function raisonRefus(e: unknown, defaut: string): string {
  const d = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
  return typeof d === 'string' && d ? d : defaut;
}

/** Adresse complète d'une photo ou d'une note vocale (lien signé relatif à l'API). */
export function lienFichier(url?: string): string {
  if (!url) return '';
  return `${String(api.defaults.baseURL || '').replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
}

/** Défi entre amis (04/12/2026, backend apps/messagerie/amis.py) : Membres › Défis. */
export interface DefiAmis {
  id: number;
  titre: string;
  donnees: DonneesDefi & { date?: string };
  created_at: string;
  lanceur: number;
  membres: Membre[];
  resultats: LigneDefi[];
  moi_fini: boolean;
  /** Défi du jour d'un jour passé : on ne peut plus le faire. */
  termine: boolean;
}

/** Entre amis, sans messagerie (04/12/2026) : tout arrive par la cloche des amis choisis (abonnés mutuels). */
export const amisApi = {
  envoyer: (a: string[], p: { genre: 'contenu' | 'question' | 'liste'; id: number; ancre?: string }) =>
    api.post('/amis/envoyer/', { a, ...p }).then((r) => r.data.envoyes as number),
  defis: () => api.get('/amis/defis/')
    .then((r) => r.data as { results: DefiAmis[]; quiz: { id: number; nom: string; niveau: number }[] }),
  defier: (a: string[], p: { genre: 'jour' } | { genre: 'quiz'; chapitre: number; niveau?: number; type?: string }) =>
    api.post('/amis/defis/', { a, ...p }).then((r) => r.data as DefiAmis),
};
