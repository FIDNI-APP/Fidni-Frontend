// Pages par niveau et par chapitre (« hubs ») : /exercises/niveau/2eme-bac-sm[/limites-et-continuite].
// Textes et liens fournis par le backend (apps/caracteristics/hubs.py), identiques à la page
// pré-remplie que lisent les moteurs de recherche (config/seo.py).
import { api } from './apiClient';

export interface HubChapter { id: number; name: string; slug: string; count: number; url: string }
/** Dossier de chapitre (10/10/2026) : TOUS les chapitres du niveau, `count` = 0 pour un dossier vide ;
 *  `mine` (élève connecté) = contenus du chapitre qu'il a terminés. */
export interface HubFolder extends HubChapter {
  subfield: string | null;
  mine?: { done: number; success: number };
  /** Rang dans le programme officiel du niveau (les dossiers arrivent déjà dans cet ordre). */
  ordre?: number;
  /** Mots d'un ancien dossier absorbé par celui-ci (« Théorème des accroissements finis »), affichés discrètement. */
  aussi?: string[];
}
export interface HubInfo {
  /** Ancienne adresse de chapitre (programme officiel du 11/10/2026) : seul champ renvoyé, la page à ouvrir. */
  redirect?: string;
  section: 'exercises' | 'lessons' | 'exams';
  type: 'exercise' | 'lesson' | 'exam';
  url: string;
  level: { id: number; name: string; slug: string; url: string };
  chapter: { id: number; name: string; slug: string } | null;
  count: number;
  indexable: boolean;
  title: string;
  description: string;
  h1: string;
  intro: string;
  chapters: HubChapter[];
  /** Absents d'un serveur plus ancien. */
  folders?: HubFolder[];
  /** Contenus du niveau rangés dans aucun de ses chapitres (dossier « Sans chapitre »). */
  unfiled?: number;
  subject?: string | null;
  related: { section: string; label: string; count: number; url: string }[];
  /** Page d'un chapitre : ce que dit le programme officiel (hubs.programme_public) ; null sinon. */
  programme?: HubProgramme | null;
  /** Devoirs d'un niveau rangés par semestre puis par numéro (16/11/2026) ; null hors de la page d'un niveau des devoirs. */
  devoirs?: HubDevoirGroup[] | null;
  /** Dossier « Devoir surveillé n° 2 du semestre 1 » ouvert ; null sinon. */
  devoir?: HubDevoir | null;
}

export interface HubDevoirFolder {
  slug: string;
  url: string;
  /** « Devoir surveillé n° 2 », « Autres devoirs ». */
  name: string;
  numero: number | null;
  count: number;
  mine?: { done: number; success: number };
}

export interface HubDevoirGroup {
  semestre: number;
  folders: HubDevoirFolder[];
}

export interface HubDevoir {
  slug: string;
  semestre: number;
  numero: number | null;
  name: string;
  /** Chapitres des devoirs du dossier (filtre Chapitre), dans l'ordre du programme. */
  chapters: { id: number; name: string; slug: string; count: number; subfield: string | null }[];
}

/** Programme d'un chapitre ; `reperes` (1ère Bac SM) : repères indicatifs, le document officiel ne donnant que les titres. */
export interface HubProgramme {
  periode: string | null;
  heures: number | null;
  contenus: string[];
  capacites: string[];
  reperes: string[];
  theoremes: string[];
  hors_programme: string[];
}

export type HubSection = 'exercises' | 'lessons' | 'exams';

/** Dossier de niveau d'une rubrique (GET /api/hubs/niveaux/). */
export interface LevelFolder {
  id: number; name: string; slug: string; url: string;
  count: number; chapters_total: number; chapters_filled: number;
}
export interface LevelFolders { section: HubSection; type: string; subject: string | null; label: string; levels: LevelFolder[] }

/** Dossier d'une année du Bac national (GET /api/hubs/nationaux/) ; year = null : sujets sans année. */
export interface YearFolder { year: number | null; count: number; levels: string[] }
/** Filière du Bac national (15/12/2026) : niveau, sujets et années (la plus récente d'abord, null = sans année). */
export interface NationalFiliere {
  id: number;
  name: string;
  slug: string;
  count: number;
  years: { year: number | null; count: number }[];
}
export interface YearFolders {
  subject: string | null;
  years: YearFolder[];
  /** Absent d'un serveur plus ancien. */
  filieres?: NationalFiliere[];
}

export const getLevelFolders = async (section: HubSection) =>
  (await api.get('/hubs/niveaux/', { params: { section } })).data as LevelFolders;

export const getNationalYears = async () => (await api.get('/hubs/nationaux/')).data as YearFolders;

// Bac national gardé 5 min dans l'onglet : passer d'une filière à l'autre ou revenir au choix ne recharge rien.
let nationauxMemo: { at: number; data: YearFolders } | null = null;
export const peekNationalYears = () => (nationauxMemo && Date.now() - nationauxMemo.at < 5 * 60_000 ? nationauxMemo.data : null);
export const getNationalYearsCached = async () => {
  const hit = peekNationalYears();
  if (hit) return hit;
  const data = await getNationalYears();
  nationauxMemo = { at: Date.now(), data };
  return data;
};

/** Adresse du dossier d'une année du Bac national (« aucune » : sujets sans année). */
export const yearPath = (year: number | null) => `/exams/nationaux/${year ?? 'aucune'}`;

/** Page d'une filière du Bac national : /exams/nationaux/2eme-bac-sm. */
export const filierePath = (slug: string) => `/exams/nationaux/${slug}`;

export const getHub = async (section: string, level: string, chapter?: string) =>
  (await api.get('/hubs/', { params: { section, level, chapter: chapter || undefined } })).data as HubInfo;

/** Adresse du hub d'un niveau (et d'un chapitre) dans une rubrique. */
export const hubPath = (section: string, levelSlug: string, chapterSlug?: string) =>
  `/${section}/niveau/${levelSlug}${chapterSlug ? `/${chapterSlug}` : ''}`;

/** Même résultat que hubs.slug du back (« 2ème Bac SM » → « 2eme-bac-sm ») : django slugify, le « / » séparant
 *  deux mots (« 2ème Bac PC/SVT » → « 2eme-bac-pc-svt »). */
export const slugify = (s: string) =>
  s.replace(/\//g, ' ').normalize('NFKD').replace(/[^\p{ASCII}]/gu, '').toLowerCase()
    .replace(/[^\w\s-]/g, '').replace(/[-\s]+/g, '-').replace(/^[-_]+|[-_]+$/g, '');

interface ProfileLike {
  profile?: {
    user_type?: string;
    class_level?: number | string | { id: string | number; name: string } | null;
    class_level_name?: string | null;
  } | null;
}

/** Niveau indiqué par l'élève dans son profil (id et slug de sa page), null pour un prof ou sans niveau. */
export function profileLevel(user: ProfileLike | null | undefined): { id: string; name: string; slug: string } | null {
  const p = user?.profile;
  if (!p || p.user_type === 'teacher' || p.class_level == null || p.class_level === '') return null;
  const lv = p.class_level;
  const id = typeof lv === 'object' ? String(lv.id) : String(lv);
  const name = p.class_level_name || (typeof lv === 'object' ? lv.name : '') || '';
  const slug = name ? slugify(name) : '';
  return id && slug ? { id, name, slug } : null;
}
