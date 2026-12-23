// Niveaux qui ont des quiz, et les chapitres d'un niveau tels que la page les montre (23/12/2026). Le niveau de l'élève
// vient de Ma progression (tous ses chapitres, dans l'ordre du programme) ; les autres, de la taxonomie (seulement les
// chapitres qui ont un quiz).
import type { TaxonomyLevel } from './api';
import type { QuizChapters } from './useQuizChapters';
import { isFresh, quizKey, stageOf, takenOn, type ActiveQuiz, type QuizEnCours, type QuizStage, type QuizType } from './types';

type ByLevel = Record<string, Record<string, number>>;

/** Un des deux quiz d'un chapitre : où en est l'élève, et de quoi le lancer. */
export interface BoardStage extends QuizStage { enCours: QuizEnCours | null; quiz: ActiveQuiz }

/** Un chapitre de la page des quiz. `n` : son rang dans le programme (son niveau seulement). */
export interface BoardChapter { id: number; n?: number; name: string; theme: string | null; hub_url: string | null; cours: BoardStage; deep: BoardStage }

/** Ce quiz existe-t-il pour l'élève (prêt, déjà passé ou commencé) ? */
export const hasQuiz = (s: BoardStage) => s.ready > 0 || !!s.taken || !!s.enCours;
export const isIdle = (c: BoardChapter) => !hasQuiz(c.cours) && !hasQuiz(c.deep);

/** Niveaux qui ont au moins un quiz prêt, dans l'ordre du serveur (Tronc commun → 2ème Bac). `keep` : toujours gardé. */
export function levelsWithQuizzes(levels: TaxonomyLevel[], cours: ByLevel, deep: ByLevel, keep?: number | null) {
  return levels.map((l) => {
    const ready = (id: number) => (cours[String(l.id)]?.[String(id)] ?? 0) > 0 || (deep[String(l.id)]?.[String(id)] ?? 0) > 0;
    const seen = new Set<number>();
    const chapters = l.subjects.flatMap((s) => s.chapters.map((c) => ({ ...c, subject: s.name })))
      .filter((c) => ready(c.id) && !seen.has(c.id) && (seen.add(c.id), true));
    return { id: l.id, name: l.name, chapters };
  }).filter((l) => l.chapters.length > 0 || l.id === keep);
}
export type QuizLevel = ReturnType<typeof levelsWithQuizzes>[number];

/** Les chapitres du niveau de l'élève. */
export const ownBoard = (data: QuizChapters, enCours: Record<string, QuizEnCours>): BoardChapter[] => {
  const lv = data.level?.id ?? null;
  return data.chapters.map((c, i) => {
    const stage = (type: QuizType): BoardStage => ({
      ...pickStage(stageOf(c, type)), enCours: enCours[quizKey(lv, c.id, type)] ?? null,
      quiz: { id: c.id, name: c.name, subject: c.subject ?? c.subfield, hub_url: c.hub_url, levelId: lv, type },
    });
    return { id: c.id, n: i + 1, name: c.name, theme: c.subfield, hub_url: c.hub_url, cours: stage('cours'), deep: stage('approfondissement') };
  });
};
const pickStage = ({ ready, taken, fresh }: QuizStage): QuizStage => ({ ready, taken, fresh });

/** Les chapitres d'un autre niveau (professeur : de n'importe quel niveau). */
export const otherBoard = (level: QuizLevel, data: QuizChapters, enCours: Record<string, QuizEnCours>): BoardChapter[] =>
  level.chapters.map((c) => {
    const stage = (type: QuizType): BoardStage => {
      const key = quizKey(level.id, c.id, type);
      const taken = takenOn(data.mine, c.id, level.id, undefined, type);
      return {
        ready: (type === 'cours' ? data.availableAll : data.deepAll)[String(level.id)]?.[String(c.id)] ?? 0,
        taken, fresh: isFresh(data.fresh[key], taken), enCours: enCours[key] ?? null,
        quiz: { id: c.id, name: c.name, subject: c.subject, hub_url: taken?.hub_url ?? null, levelId: level.id, type },
      };
    };
    const cours = stage('cours'), deep = stage('approfondissement');
    return { id: c.id, name: c.name, theme: null, hub_url: cours.taken?.hub_url ?? deep.taken?.hub_url ?? null, cours, deep };
  });

/** Le quiz à proposer d'abord : le passage commencé le plus récent, sinon `next` (le conseil de la page), sinon le
 *  premier jamais passé, sinon le premier. */
export function suggested(board: BoardChapter[], next?: { chapter: { id: number }; type: QuizType } | null) {
  const open = board.flatMap((c) => [c.cours, c.deep]).filter((s) => s.enCours)
    .sort((a, b) => b.enCours!.maj.localeCompare(a.enCours!.maj))[0];
  if (open) return { id: open.quiz.id, type: open.quiz.type ?? 'cours' };
  if (next && board.some((c) => c.id === next.chapter.id)) return { id: next.chapter.id, type: next.type };
  const todo = board.find((c) => c.cours.ready > 0 && !c.cours.taken) ?? board.find((c) => c.deep.ready > 0 && !c.deep.taken)
    ?? board.find((c) => !isIdle(c));
  return todo ? { id: todo.id, type: (todo.cours.ready > 0 && !todo.cours.taken ? 'cours' : 'approfondissement') as QuizType } : null;
}
