/**
 * Éditeur de contenu (refonte du 04/12/2026, Natsu : « la vue formulaire, il faut descendre beaucoup ; ajouter une
 * question la crée à la fin ») : la feuille au centre, l'élément cliqué se modifie dans le panneau de droite.
 *
 * Ici : la sélection (quel élément de la structure est ouvert dans le panneau) et les opérations sur la structure
 * (insérer APRÈS l'élément choisi, déplacer, supprimer), partagées par la feuille, son panneau et la barre d'outils.
 * Mêmes champs JSON que le reste du site : blocks (section | context | question) › subQuestions ; leçon : sections ›
 * subSections.
 */
import type { ExerciseBlock, SubQuestionBlock } from '@/components/content/editor/FlexibleExerciseEditor';
import type { SectionBlock, SubSectionBlock } from '@/components/content/editor/FlexibleLessonEditor';
import type { ContentBlock } from '@/types/content';

/** Élément ouvert : un bloc (ou une partie de leçon), éventuellement une de ses sous-questions (sous-parties). */
export type Selection = { id: string; sub?: string } | null;
export type Ajout = 'question' | 'sub' | 'context' | 'section';

export const newId = () => Math.random().toString(36).slice(2, 9);
const vide = (): ContentBlock => ({ type: 'text', html: '' });
export const filled = (b?: ContentBlock) => !!b?.html && b.html.replace(/<[^>]*>/g, '').trim().length > 0;
export const lettre = (i: number) => String.fromCharCode(97 + (i % 26));

/** « Exercice 2 » écrit par l'éditeur suit sa place ; un titre libre (« Partie A », « Problème ») n'est pas touché. */
function renumeroter(blocks: ExerciseBlock[]): ExerciseBlock[] {
  let n = 0;
  return blocks.map((b) => {
    if (b.type !== 'section') return b;
    n += 1;
    const titre = (b.content?.html || '').replace(/<[^>]*>/g, '').trim();
    return /^Exercice\s+\d+$/i.test(titre) && titre !== `Exercice ${n}` ? { ...b, content: { type: 'text', html: `Exercice ${n}` } } : b;
  });
}

const indexDe = (blocks: ExerciseBlock[], id: string) => blocks.findIndex((b) => b.id === id);

/**
 * Ajoute un élément juste après la sélection (au début si rien n'est choisi et `debut`, sinon à la fin).
 * Renvoie la nouvelle structure et la sélection du nouvel élément (le curseur y va).
 */
export function inserer(blocks: ExerciseBlock[], apres: Selection, quoi: Ajout, debut = false): { blocks: ExerciseBlock[]; sel: Selection } {
  if (quoi === 'sub') {
    const i = apres ? indexDe(blocks, apres.id) : -1;
    const b = i >= 0 ? blocks[i] : undefined;
    if (!b || b.type !== 'question') return { blocks, sel: apres };
    const subs = b.subQuestions || [];
    const k = apres?.sub ? subs.findIndex((s) => s.id === apres.sub) + 1 : subs.length;
    const sq: SubQuestionBlock = { id: newId(), content: vide() };
    // Première sous-question : l'énoncé reste celui de la question ; barème, indication et solution passent aux sous-questions.
    const premiere = !subs.length ? { points: b.points, hint: b.hint, solution: b.solution, meta: b.meta } : {};
    const next = [...subs.slice(0, k), { ...sq, ...premiere }, ...subs.slice(k)];
    const nb: ExerciseBlock = { ...b, subQuestions: next, ...(subs.length ? {} : { points: undefined, hint: undefined, solution: undefined, meta: undefined }) };
    return { blocks: blocks.map((x, j) => (j === i ? nb : x)), sel: { id: b.id, sub: sq.id } };
  }
  const nouveau: ExerciseBlock = quoi === 'section'
    ? { id: newId(), type: 'section', content: { type: 'text', html: 'Exercice 1' } }
    : { id: newId(), type: quoi, content: vide(), subQuestions: [] };
  const i = apres ? indexDe(blocks, apres.id) : -1;
  const at = i >= 0 ? i + 1 : debut ? 0 : blocks.length;
  const next = [...blocks.slice(0, at), nouveau, ...blocks.slice(at)];
  // Un nouvel exercice : la question qui le suit vient avec lui (on n'écrit pas un exercice vide).
  const avecQuestion = quoi === 'section' ? [...next.slice(0, at + 1), { id: newId(), type: 'question' as const, content: vide(), subQuestions: [] }, ...next.slice(at + 1)] : next;
  return { blocks: renumeroter(avecQuestion), sel: { id: quoi === 'section' ? avecQuestion[at + 1].id : nouveau.id } };
}

/** Monte (-1) ou descend (+1) l'élément choisi : un bloc parmi les blocs, une sous-question dans sa question. */
export function deplacer(blocks: ExerciseBlock[], sel: Selection, d: -1 | 1): ExerciseBlock[] {
  if (!sel) return blocks;
  const i = indexDe(blocks, sel.id);
  if (i < 0) return blocks;
  if (sel.sub) {
    const subs = [...(blocks[i].subQuestions || [])];
    const k = subs.findIndex((s) => s.id === sel.sub);
    if (k < 0 || k + d < 0 || k + d >= subs.length) return blocks;
    [subs[k], subs[k + d]] = [subs[k + d], subs[k]];
    return blocks.map((x, j) => (j === i ? { ...x, subQuestions: subs } : x));
  }
  if (i + d < 0 || i + d >= blocks.length) return blocks;
  const n = [...blocks];
  [n[i], n[i + d]] = [n[i + d], n[i]];
  return renumeroter(n);
}

export function peutDeplacer(blocks: ExerciseBlock[], sel: Selection, d: -1 | 1): boolean {
  if (!sel) return false;
  const i = indexDe(blocks, sel.id);
  if (i < 0) return false;
  if (sel.sub) {
    const subs = blocks[i].subQuestions || [];
    const k = subs.findIndex((s) => s.id === sel.sub);
    return k >= 0 && k + d >= 0 && k + d < subs.length;
  }
  return i + d >= 0 && i + d < blocks.length;
}

/** Supprime l'élément choisi ; renvoie aussi l'élément à sélectionner ensuite (le précédent). */
export function supprimer(blocks: ExerciseBlock[], sel: Selection): { blocks: ExerciseBlock[]; sel: Selection } {
  if (!sel) return { blocks, sel };
  const i = indexDe(blocks, sel.id);
  if (i < 0) return { blocks, sel: null };
  if (sel.sub) {
    const subs = blocks[i].subQuestions || [];
    const k = subs.findIndex((s) => s.id === sel.sub);
    const reste = subs.filter((s) => s.id !== sel.sub);
    // Plus aucune sous-question : la question reprend le barème, l'indication et la solution de la dernière.
    const seule = !reste.length && subs[k] ? { points: subs[k].points, hint: subs[k].hint, solution: subs[k].solution, meta: subs[k].meta } : {};
    const nb = { ...blocks[i], subQuestions: reste, ...seule };
    return { blocks: blocks.map((x, j) => (j === i ? nb : x)), sel: reste.length ? { id: sel.id, sub: reste[Math.max(0, k - 1)].id } : { id: sel.id } };
  }
  const reste = blocks.filter((_, j) => j !== i);
  return { blocks: renumeroter(reste), sel: reste.length ? { id: reste[Math.max(0, i - 1)].id } : null };
}

/** Rien à perdre : un élément vide se supprime sans confirmation. */
export function aDuContenu(blocks: ExerciseBlock[], sel: Selection): boolean {
  if (!sel) return false;
  const b = blocks.find((x) => x.id === sel.id);
  if (!b) return false;
  if (sel.sub) {
    const sq = b.subQuestions?.find((s) => s.id === sel.sub);
    return !!sq && (filled(sq.content) || filled(sq.solution) || filled(sq.hint));
  }
  return b.type !== 'section' && (filled(b.content) || filled(b.solution) || !!b.subQuestions?.length);
}

// ─────────────────────────────── Numérotation (celle de la feuille et du site)

export interface Repere { label: string; court: string; partie?: string }

/** « Question 2. b) », « Texte d'introduction », « Exercice 1 » pour l'élément choisi. */
export function repere(blocks: ExerciseBlock[], sel: Selection): Repere | null {
  if (!sel) return null;
  let q = 0;
  let partie: string | undefined;
  for (const b of blocks) {
    if (b.type === 'section') {
      q = 0;
      partie = (b.content?.html || '').replace(/<[^>]*>/g, '').trim() || 'Exercice';
      if (b.id === sel.id) return { label: partie, court: partie };
      continue;
    }
    if (b.type === 'context') {
      if (b.id === sel.id) return { label: 'Texte d’introduction', court: 'Texte', partie };
      continue;
    }
    q += 1;
    if (b.id !== sel.id) continue;
    if (sel.sub) {
      const k = (b.subQuestions || []).findIndex((s) => s.id === sel.sub);
      return { label: `Question ${q}. ${lettre(k)})`, court: `${q}. ${lettre(k)})`, partie };
    }
    return { label: `Question ${q}`, court: `${q}.`, partie };
  }
  return null;
}

// ─────────────────────────────── Leçon : parties et sous-parties

export function insererLecon(sections: SectionBlock[], apres: Selection, quoi: 'section' | 'sub'): { sections: SectionBlock[]; sel: Selection } {
  const i = apres ? sections.findIndex((s) => s.id === apres.id) : -1;
  if (quoi === 'sub') {
    if (i < 0) return { sections, sel: apres };
    const s = sections[i];
    const subs = s.subSections || [];
    const k = apres?.sub ? subs.findIndex((x) => x.id === apres.sub) + 1 : subs.length;
    const ss: SubSectionBlock = { id: newId(), title: '', content: vide() };
    const ns = { ...s, subSections: [...subs.slice(0, k), ss, ...subs.slice(k)] };
    return { sections: sections.map((x, j) => (j === i ? ns : x)), sel: { id: s.id, sub: ss.id } };
  }
  const nouvelle: SectionBlock = { id: newId(), title: '', content: vide(), subSections: [] } as SectionBlock;
  const at = i >= 0 ? i + 1 : sections.length;
  return { sections: [...sections.slice(0, at), nouvelle, ...sections.slice(at)], sel: { id: nouvelle.id } };
}

export function deplacerLecon(sections: SectionBlock[], sel: Selection, d: -1 | 1): SectionBlock[] {
  if (!sel) return sections;
  const i = sections.findIndex((s) => s.id === sel.id);
  if (i < 0) return sections;
  if (sel.sub) {
    const subs = [...(sections[i].subSections || [])];
    const k = subs.findIndex((x) => x.id === sel.sub);
    if (k < 0 || k + d < 0 || k + d >= subs.length) return sections;
    [subs[k], subs[k + d]] = [subs[k + d], subs[k]];
    return sections.map((x, j) => (j === i ? { ...x, subSections: subs } : x));
  }
  if (i + d < 0 || i + d >= sections.length) return sections;
  const n = [...sections];
  [n[i], n[i + d]] = [n[i + d], n[i]];
  return n;
}

export function supprimerLecon(sections: SectionBlock[], sel: Selection): { sections: SectionBlock[]; sel: Selection } {
  if (!sel) return { sections, sel };
  const i = sections.findIndex((s) => s.id === sel.id);
  if (i < 0) return { sections, sel: null };
  if (sel.sub) {
    const subs = sections[i].subSections || [];
    const k = subs.findIndex((x) => x.id === sel.sub);
    const reste = subs.filter((x) => x.id !== sel.sub);
    return { sections: sections.map((x, j) => (j === i ? { ...x, subSections: reste } : x)), sel: reste.length ? { id: sel.id, sub: reste[Math.max(0, k - 1)].id } : { id: sel.id } };
  }
  const reste = sections.filter((_, j) => j !== i);
  return { sections: reste, sel: reste.length ? { id: reste[Math.max(0, i - 1)].id } : null };
}
