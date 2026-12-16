// Données des cartes de liste (exercices, examens, leçons) : repères (chapitre, niveau, nombre de
// questions, durée…), état de l'élève, ressenti des élèves, favori.
import { useEffect, useState } from 'react';
import type { ExerciseListItem, ExamListItem, Felt, LessonListItem, UserProgress } from '@/types/content';
import { exerciseContentAPI, examContentAPI, lessonContentAPI } from '@/lib/api';
import { hubPath, slugify } from '@/lib/api/hubApi';
import { useAuth } from '@/contexts/AuthContext';
import { useAuthModal } from '@/components/auth/AuthController';
import { t, dateLocale } from '@/i18n';

export type ListItem = ExerciseListItem | ExamListItem | LessonListItem;

/** Ce que les cartes lisent de la structure JSON d'un contenu (blocs d'exercice/examen, sections de leçon). */
export interface PreviewNode {
  id?: string;
  type?: string;
  title?: string;
  points?: number;
  content?: { html?: string };
  subQuestions?: PreviewNode[];
  subSections?: PreviewNode[];
}
export interface PreviewStructure { blocks?: PreviewNode[]; sections?: PreviewNode[] }
export const structureOf = (item: ListItem): PreviewStructure | undefined =>
  (item as { structure?: PreviewStructure }).structure;
export type ListKind = 'exercise' | 'lesson' | 'exam';

export const BASE_PATH: Record<ListKind, string> = { exercise: '/exercises', lesson: '/lessons', exam: '/exams' };
export const TYPE_LABEL: Record<ListKind, string> = { exercise: 'Exercice', lesson: 'Leçon', exam: 'Examen' };

// Tons adoucis du site (vert / ambre / brique).
export const DIFFICULTY: Record<string, { label: string; dot: string; text: string; bg: string }> = {
  easy:   { label: 'Facile',    dot: '#2f8a57', text: '#15633c', bg: '#eaf3ed' },
  medium: { label: 'Moyen',     dot: '#c9962e', text: '#9a6e1c', bg: '#faf3e2' },
  hard:   { label: 'Difficile', dot: '#b4534b', text: '#a23b34', bg: '#fbecea' },
};

const nameOf = (x: unknown): string => (typeof x === 'string' ? x : (x as { name?: string } | undefined)?.name ?? '');

/** Niveau de la carte : celui de la page s'il fait partie des niveaux du contenu, sinon le premier. */
function cardLevel(item: ListItem, levelSlug?: string | null) {
  const levels = (item.class_levels ?? []).map((lv) => ({ id: lv.id, slug: lv.slug || (lv.name ? slugify(lv.name) : '') }))
    .filter((lv) => lv.slug);
  return (levelSlug && levels.find((lv) => lv.slug === levelSlug)) || levels[0] || null;
}

/** Chapitres du contenu, celui du niveau de la carte d'abord (un dossier qui existe à ce niveau). */
function chaptersFor(item: ListItem, levelSlug?: string | null) {
  const ch = item.chapters ?? [];
  const level = cardLevel(item, levelSlug);
  const i = level ? ch.findIndex((c) => c.levels?.includes(Number(level.id))) : -1;
  return i > 0 ? [ch[i], ...ch.slice(0, i), ...ch.slice(i + 1)] : ch;
}

/**
 * Numéro du contenu dans le niveau et le chapitre affichés sur la carte (15/11/2026) : chaque chapitre de chaque niveau
 * a sa numérotation (backend things/numeros.py). null : pas encore numéroté, ou sujet du Bac national.
 */
export function numeroOf(item: ListItem, levelSlug?: string | null): number | null {
  const nums = item.numeros ?? [];
  if (!nums.length) return null;
  const level = cardLevel(item, levelSlug);
  const lv = level ? Number(level.id) : null;
  const ch = chaptersFor(item, levelSlug)[0];
  const chId = ch ? Number(ch.id) : null;
  return (nums.find((n) => n.niveau === lv && n.chapitre === chId) ?? nums.find((n) => n.niveau === lv) ?? nums[0]).numero;
}

export function chapterLabel(item: ListItem, levelSlug?: string | null): string | null {
  const ch = chaptersFor(item, levelSlug);
  if (!ch.length) return null;
  return nameOf(ch[0]) + (ch.length > 1 ? ` +${ch.length - 1}` : '');
}

/**
 * Page du chapitre de la carte (/exercises/niveau/2eme-bac-sm/limites-et-continuite). `levelSlug` : le niveau
 * de la page affichée, s'il fait partie de ceux du contenu ; sinon le premier niveau du contenu.
 */
export function chapterHref(item: ListItem, kind: ListKind, levelSlug?: string | null): string | null {
  const ch = chaptersFor(item, levelSlug)[0];
  if (!ch?.name) return null;
  const level = cardLevel(item, levelSlug);
  if (!level) return null;
  return hubPath(BASE_PATH[kind].slice(1), level.slug, ch.slug || slugify(ch.name));
}

export function levelLabel(item: ListItem): string | null {
  const lv = item.class_levels ?? [];
  if (!lv.length) return null;
  return nameOf(lv[0]) + (lv.length > 1 ? ` +${lv.length - 1}` : '');
}

/** HTML → texte brut (pour compter les mots d'une leçon). */
function flatten(html: string): string {
  return html
    .replace(/<(br|\/p|\/li|\/div|\/h\d)\s*\/?>/gi, ' ')
    .replace(/<img[^>]*>/gi, ' [figure] ')
    .replace(/<[^>]*>/g, '')
    .replace(/\$\$([\s\S]*?)\$\$/g, (_, m) => `$${m}$`)
    .replace(/\\dfrac/g, '\\frac')
    .replace(/\\displaystyle/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function durationLabel(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? (m ? t('{h} h {m}', { h, m: String(m).padStart(2, '0') }) : t('{h} h', { h })) : t('{m} min', { m });
}

/** Durée attendue « ≈ 25 min » (somme des meta.expected_seconds des questions, calculée par le serveur). */
export const expectedLabel = (item: ListItem): string | null => {
  const min = (item as { expected_minutes?: number | null }).expected_minutes;
  return min && min > 0 ? t('≈ {d}', { d: durationLabel(min) }) : null;
};

/** Repères chiffrés, tous tirés du contenu lui-même (rien d'estimé au hasard). */
export function facts(item: ListItem, kind: ListKind): string[] {
  const s = structureOf(item);
  const out: string[] = [];
  if (kind === 'lesson') {
    const n = Array.isArray(s?.sections) ? s.sections.length : 0;
    if (n) out.push(n > 1 ? t('{n} parties', { n }) : t('{n} partie', { n }));
    const words = Array.isArray(s?.sections)
      ? flatten(s.sections.map((x) => [x?.content?.html ?? '', ...(x?.subSections ?? []).map((y) => y?.content?.html ?? '')].join(' ')).join(' '))
        .split(' ').filter(Boolean).length
      : 0;
    if (words) out.push(t('{n} min de lecture', { n: Math.max(1, Math.round(words / 150)) }));
    return out;
  }
  if (kind === 'exam') {
    const exam = item as ExamListItem;
    // En mode Cartes la structure est tronquée : le nombre de parties vient du serveur quand il le donne.
    // Bac national : les exercices, pas leurs parties (« Exercice 1 — Partie I »).
    const parts = (exam.exercices?.length || undefined) ?? exam.section_count
      ?? (Array.isArray(s?.blocks) ? s.blocks.filter((b) => b?.type === 'section').length : 0);
    if (parts) out.push(parts > 1 ? t('{n} exercices', { n: parts }) : t('{n} exercice', { n: parts }));
    if (exam.total_points) out.push(t('{n} points', { n: exam.total_points }));
    const duration = exam.duration_minutes ? durationLabel(exam.duration_minutes) : expectedLabel(item);
    if (duration) out.push(duration);
    if (!parts && exam.item_count) out.push(exam.item_count > 1 ? t('{n} questions', { n: exam.item_count }) : t('{n} question', { n: exam.item_count }));
    return out;
  }
  const n = (item as ExerciseListItem).item_count;
  if (n) out.push(n > 1 ? t('{n} questions', { n }) : t('{n} question', { n }));
  const expected = expectedLabel(item);
  if (expected) out.push(expected);
  return out;
}

/** Questions déjà évaluées par l'élève (null : rien de commencé, ou visiteur). */
export function questionProgress(item: ListItem): UserProgress | null {
  const p = (item as { user_progress?: UserProgress | null }).user_progress;
  return p && p.total > 0 && p.assessed > 0 ? p : null;
}

/**
 * Où en est l'élève connecté (un visiteur n'a aucun de ces champs) : à repérer d'un coup d'œil dans une liste.
 * Le plus avancé l'emporte : réussi, à revoir, en cours (questions évaluées), déjà ouvert.
 */
export type CardState = 'success' | 'review' | 'started' | 'opened' | null;
export const cardState = (progress: Progress, started: UserProgress | null, viewed?: boolean | null): CardState =>
  progress === 'success' ? 'success' : progress === 'review' ? 'review' : started ? 'started' : viewed ? 'opened' : null;

/** Réussi : carte teintée de vert ; à revoir : teintée d'or ; déjà ouvert : grisée, au second plan (demande de Natsu) ;
 *  le reste est blanc, ce qui est à découvrir ressort le plus. `hover` : le filet se renforce au survol (carte
 *  entièrement cliquable). */
export const cardTone = (state: CardState, hover = false): string => {
  if (state === 'success') return `border-brand-line/70 bg-brand-soft/40 ${hover ? 'hover:border-brand-line' : ''}`;
  if (state === 'review') return `border-gold-line/70 bg-gold-soft/40 ${hover ? 'hover:border-gold-line' : ''}`;
  return `border-line ${state === 'opened' ? 'fd-carte-grisee' : 'bg-white'} ${hover ? 'hover:border-[#d6d2ca]' : ''}`;
};

/** Infobulle du ressenti : « 34 % des 22 élèves l'ont réussi · 9 avis ». */
export function feltTooltip(felt: Felt): string {
  const parts: string[] = [];
  if (felt.success_pct != null && felt.n > 0) {
    parts.push(felt.n === 1 ? t('{pct} % de réussite (1 élève)', { pct: felt.success_pct }) : t('{pct} % des {n} élèves l’ont réussi', { pct: felt.success_pct, n: felt.n }));
  }
  const { easier = 0, as_said = 0, harder = 0 } = felt.votes ?? {};
  const total = easier + as_said + harder;
  if (total > 0) {
    // Sans réussite mesurée, les avis sont toute l'explication : on les détaille.
    parts.push(felt.success_pct == null
      ? t('{total} avis : {harder} « plus dur », {as_said} « comme annoncé », {easier} « plus facile »', { total, harder, as_said, easier })
      : t('{total} avis', { total }));
  }
  return parts.join(' · ') || t('Ressenti des élèves');
}

/** Téléphone (sous 640 px, le « sm » de Tailwind) : suit les changements de taille. */
export function usePhone(): boolean {
  const query = '(max-width: 639px)';
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setPhone(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return phone;
}

export type Progress = 'success' | 'review' | null;
export const progressOf = (item: ListItem): Progress => (item.user_complete ?? null) as Progress;

/** Favori : état local + appel API, fenêtre de connexion pour un visiteur. */
export function useBookmark(item: ListItem, kind: ListKind) {
  const { isAuthenticated } = useAuth();
  const { openModal } = useAuthModal();
  const [saved, setSaved] = useState(Boolean(item.user_save));
  const [busy, setBusy] = useState(false);
  useEffect(() => setSaved(Boolean(item.user_save)), [item.user_save]);

  const toggle = async (e?: { preventDefault(): void; stopPropagation(): void }) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (!isAuthenticated) { openModal('favori'); return; }
    const api = kind === 'exam' ? examContentAPI : kind === 'lesson' ? lessonContentAPI : exerciseContentAPI;
    setBusy(true);
    try {
      if (saved) await api.unsave(String(item.id)); else await api.save(String(item.id));
      setSaved(!saved);
    } catch (err) {
      console.error('Favori', err);
    } finally {
      setBusy(false);
    }
  };
  return { saved, busy, toggle };
}

/** Date de rajout d'un contenu en clair : « aujourd'hui », « hier », « il y a 3 jours », « il y a 2 mois »… */
export function ilYa(iso?: string | null): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  const jours = Math.floor((Date.now() - ts) / 86400000);
  if (jours <= 0) return t('aujourd’hui');
  if (jours === 1) return t('hier');
  if (jours < 14) return t('il y a {n} jours', { n: jours });
  if (jours < 60) return t('il y a {n} semaines', { n: Math.round(jours / 7) });
  if (jours < 365) return t('il y a {n} mois', { n: Math.round(jours / 30) });
  const ans = Math.floor(jours / 365);
  return ans > 1 ? t('il y a {n} ans', { n: ans }) : t('il y a {n} an', { n: ans });
}

/** Date complète (infobulle de « il y a … »). */
export const dateLongue = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) : '');
