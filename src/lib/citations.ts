// Citer une question dans un commentaire (20/12/2026, Natsu : « ajouter la possibilité de citer une question
// particulière »). La citation est un encadré en tête du message, enregistré dans son HTML :
//   <blockquote data-question="q2.sq1"><p><strong>Question 2.1</strong></p><p>Énoncé… $f(x)$…</p></blockquote>
// Le serveur garde le HTML tel quel ; l'affichage passe par sanitizeHtml (DOMPurify garde blockquote et data-*).
// Les commentaires étant dans un autre onglet que l'énoncé, l'encadré recopie le début de la question : on le
// lit sans changer d'onglet, et un clic ramène à la question (ContentComments → ContentDetail).
import { questionNumbering } from './reportTargets';

export interface QuestionCitable {
  path: string;
  /** « Question 2.1 », ou « Exercice 2 · Question 2.1 » dans un devoir en plusieurs exercices. */
  label: string;
  /** Début de l'énoncé en texte, formules `$…$` gardées entières. */
  extrait: string;
}

const LONGUEUR = 220;

/** Texte d'un bout de HTML (formules `$…$` gardées : elles sont du texte dans les contenus). */
function texte(html?: string): string {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  doc.querySelectorAll('img, figure, table').forEach((n) => n.remove());
  doc.querySelectorAll('p, li, br, div').forEach((n) => n.append(' '));
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

/** Coupe sans casser une formule : jamais au milieu d'un `$…$`. */
export function couper(s: string, max = LONGUEUR): string {
  if (s.length <= max) return s;
  let fin = s.lastIndexOf(' ', max);
  if (fin < max * 0.6) fin = max;
  const ouverts = (s.slice(0, fin).match(/\$/g) || []).length;
  if (ouverts % 2) {
    const ferme = s.indexOf('$', fin);
    if (ferme < 0 || ferme > max + 120) {
      fin = s.lastIndexOf('$', fin - 1);
      if (fin <= 0) return '';
    } else {
      fin = ferme + 1;
    }
  }
  return `${s.slice(0, fin).trimEnd()}…`;
}

/** Les questions d'un exercice ou d'un devoir, avec la numérotation vue à l'écran. Leçon : aucune. */
export function questionsCitables(structure: unknown): QuestionCitable[] {
  const textes = new Map<string, string>();
  for (const b of (structure as { blocks?: { id?: string; type?: string; content?: { html?: string }; subQuestions?: { id?: string; content?: { html?: string } }[] }[] })?.blocks || []) {
    if (!b?.id || b.type !== 'question') continue;
    const question = texte(b.content?.html);
    textes.set(b.id, question);
    // Sous-question : son texte à elle, sinon celui de la question.
    for (const sq of b.subQuestions || []) if (sq?.id) textes.set(`${b.id}.${sq.id}`, texte(sq.content?.html) || question);
  }
  const numeros = questionNumbering(structure);
  const parties = new Set(numeros.map((q) => q.part).filter(Boolean));
  return numeros.map((q) => ({
    path: q.path,
    label: `${parties.size > 1 && q.part ? `${q.part} · ` : ''}Question ${q.num}`,
    extrait: couper(textes.get(q.path) || ''),
  }));
}

const echapper = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** HTML enregistré de la citation. */
export function citationHtml(q: QuestionCitable): string {
  return `<blockquote data-question="${echapper(q.path)}"><p><strong>${echapper(q.label)}</strong></p>`
    + `${q.extrait ? `<p>${echapper(q.extrait)}</p>` : ''}</blockquote>`;
}

/** Citation enregistrée → question (pour la montrer dans le champ quand on modifie le message). */
export function lireCitation(html: string | null): QuestionCitable | null {
  if (!html) return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const bloc = doc.querySelector('blockquote[data-question]');
  if (!bloc) return null;
  const [titre, ...reste] = Array.from(bloc.querySelectorAll('p'));
  return { path: bloc.getAttribute('data-question') || '', label: titre?.textContent?.trim() || '', extrait: reste.map((p) => p.textContent).join(' ').trim() };
}

const EN_TETE =/^\s*<blockquote data-question="([^"]*)">[\s\S]*?<\/blockquote>/;

/** Sépare la citation (en tête du message) du reste : l'éditeur ne garde pas les encadrés, on la remet à l'envoi. */
export function separerCitation(body: string): { citation: string | null; path: string | null; reste: string } {
  const m = EN_TETE.exec(body || '');
  if (!m) return { citation: null, path: null, reste: body || '' };
  return { citation: m[0].trim(), path: m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'), reste: body.slice(m[0].length) };
}
