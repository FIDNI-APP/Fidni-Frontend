/**
 * Un contenu du site (exercice, devoir, leçon) devenu un document de « Mes documents » (03/12/2026, « Faire une
 * copie ») : le prof le modifie comme dans Word, choisit son en-tête et l'imprime.
 *
 * Même écriture que celle que « Publier sur FIDNI » sait relire (pages/documents/publishDraft) : un titre
 * « Exercice 2 (5 pts) » par partie, « 1) » devant une question, « a) » devant une sous-question, le barème
 * « (1 pt) » en fin de question. Formules en `$…$`, images par leur adresse : rien ne change dans le HTML.
 */
import type { ExerciseBlock, SubQuestionBlock } from '@/components/content/editor/FlexibleExerciseEditor';
import type { SectionBlock } from '@/components/content/editor/FlexibleLessonEditor';
import { formatPoints } from '@/components/paper/paperBlocks';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = (html?: string) => (html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const filled = (html?: string) => !!plain(html) || /<img/i.test(html || '');

/** « 1) » devant le premier paragraphe, « (1 pt) » à la fin du dernier. */
function numbered(label: string, html: string | undefined, points?: number) {
  let h = (html || '').trim() || '<p></p>';
  const lead = `<strong>${esc(label)}</strong> `;
  h = /^<p(\s[^>]*)?>/i.test(h) ? h.replace(/^<p(\s[^>]*)?>/i, (m) => m + lead) : `<p>${lead}</p>${h}`;
  if (points) {
    const pts = ` (${formatPoints(points)})`;
    h = /<\/p>\s*$/i.test(h) ? h.replace(/<\/p>\s*$/i, `${pts}</p>`) : `${h}<p>${pts.trim()}</p>`;
  }
  return h;
}

const letter = (i: number) => String.fromCharCode(97 + (i % 26));

export function exerciseToHtml(blocks: ExerciseBlock[], withSolutions: boolean): string {
  const out: string[] = [];
  const key: string[] = [];
  let part = 0;
  let q = 0;
  let partTitle = '';
  const sols = (label: string, x: { hint?: { html?: string }; solution?: { html?: string } }) => {
    if (!withSolutions || !filled(x.solution?.html)) return;
    key.push(numbered(label, x.solution?.html));
  };
  for (const b of blocks) {
    if (b.type === 'section') {
      part += 1;
      q = 0;
      partTitle = plain(b.content?.html) || `Exercice ${part}`;
      out.push(`<h2>${esc(partTitle)}${b.points ? ` (${formatPoints(b.points)})` : ''}</h2>`);
      if (withSolutions) key.push(`<h3>${esc(partTitle)}</h3>`);
      continue;
    }
    if (b.type === 'context') {
      if (filled(b.content?.html)) out.push(b.content?.html || '');
      continue;
    }
    q += 1;
    const subs: SubQuestionBlock[] = b.subQuestions || [];
    out.push(numbered(`${q})`, b.content?.html, subs.length ? undefined : b.points));
    if (!subs.length) sols(`${q})`, b);
    subs.forEach((sq, k) => {
      out.push(numbered(`${letter(k)})`, sq.content?.html, sq.points));
      sols(`${q}.${letter(k)})`, sq);
    });
  }
  if (withSolutions && key.some((k) => !k.startsWith('<h3>'))) {
    // Titres de parties sans aucune solution dessous : retirés.
    const cleaned = key.filter((k, i) => !(k.startsWith('<h3>') && (i === key.length - 1 || key[i + 1].startsWith('<h3>'))));
    out.push('<hr>', '<h2>Corrigé</h2>', ...cleaned);
  }
  return out.join('');
}

export function lessonToHtml(sections: SectionBlock[]): string {
  const out: string[] = [];
  sections.forEach((s, i) => {
    out.push(`<h2>${ROMAN[i] || i + 1}. ${esc(s.title || '')}</h2>`);
    if (filled(s.content?.html)) out.push(s.content.html || '');
    (s.subSections || []).forEach((ss, k) => {
      out.push(`<h3>${k + 1}. ${esc(ss.title || '')}</h3>`);
      if (filled(ss.content?.html)) out.push(ss.content.html || '');
    });
  });
  return out.join('');
}

/** Le contenu a-t-il au moins une solution (pour proposer « Garder le corrigé ») ? */
export function hasAnySolution(blocks: ExerciseBlock[]): boolean {
  return blocks.some((b) => filled(b.solution?.html) || (b.subQuestions || []).some((sq) => filled(sq.solution?.html)));
}
