/**
 * Solutions plus lisibles, côté affichage (29/11/2026, phase 1 du plan « solutions lisibles » validée par Natsu).
 *
 * - `encadrerReponse` : la dernière ligne « Donc … » d'une solution s'affiche dans un encadré vert « Réponse » (sur la
 *   page et dans le PDF). Rien à modifier dans les contenus : la conclusion est déjà la dernière phrase (fiches.py).
 * - `useRenvois` : « d'après 4.1 », « la question 2 » deviennent des liens qui font remonter à la question et la
 *   surlignent un instant.
 * - `useFormulesLarges` : une formule centrée plus large que l'écran défile déjà ; un fondu sur le bord montre qu'elle
 *   continue (et disparaît une fois au bout).
 */
import { useEffect } from 'react';
import { t } from '@/i18n';
import { questionNumbering } from '@/lib/reportTargets';

const CONCLUSION = /^(Donc|Ainsi|D[’']où|Finalement|En conclusion)\b/;

/** HTML d'une solution (stocké, avant KaTeX) → même HTML avec la dernière conclusion dans un encadré « Réponse ». */
export function encadrerReponse(html?: string): string {
  if (!html || typeof DOMParser === 'undefined' || html.includes('fd-reponse')) return html || '';
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return html;
  // Dernier bloc non vide de la solution
  let dernier: Element | null = root.lastElementChild;
  while (dernier && !dernier.textContent?.trim()) dernier = dernier.previousElementSibling;
  if (!dernier || dernier.tagName !== 'P' || !CONCLUSION.test(dernier.textContent!.trim())) return html;
  const boite = doc.createElement('div');
  boite.className = 'fd-reponse';
  const titre = doc.createElement('p');
  titre.className = 'fd-reponse-titre';
  titre.textContent = t('Réponse');
  dernier.replaceWith(boite);
  boite.append(titre, dernier);
  return root.innerHTML;
}

// ───────────────────────────── Renvois « d'après 4.1 »

/** « 4.a », « 4a », « 4)a », « 4.1 », « 4 » → « 4.1 » / « 4 ». */
function numero(brut: string): string {
  const m = /^(\d+)\s*(?:[.)]\s*)?(?:(\d+)|([a-e]))?$/.exec(brut.replace(/\s+/g, ''));
  if (!m) return brut;
  if (m[2]) return `${m[1]}.${m[2]}`;
  if (m[3]) return `${m[1]}.${m[3].charCodeAt(0) - 96}`;
  return m[1];
}

/**
 * Carte des renvois d'une structure : numéro affiché → id de la question. `plain` : « 4.1 », « 4 » (numérotation
 * locale) ; les parties d'un devoir (sections, dans l'ordre) donnent aussi « B4 », « B4.1 » (partie B, question 4).
 */
export function carteRenvois(structure: unknown, ancre: (path: string) => string, plain = true): Map<string, string> {
  const m = new Map<string, string>();
  const parties: (string | null)[] = [];
  for (const q of questionNumbering(structure)) {
    if (!parties.includes(q.part)) parties.push(q.part);
    const lettre = q.part ? String.fromCharCode(64 + parties.filter(Boolean).indexOf(q.part) + 1) : '';
    const base = q.num.split('.')[0];
    const cles = [...(plain ? [q.num, base] : []), ...(lettre ? [`${lettre}${q.num}`, `${lettre}${base}`] : [])];
    for (const c of cles) if (!m.has(c)) m.set(c, ancre(q.path)); // « question 4 » : sa première sous-question
  }
  return m;
}

// « d'après 4.1 », « d’après la question 2 », « (question 3.b) », « question B5 », « partie A (question 1) »
const RENVOI = /(d[’']apr[èe]s\s+(?:la\s+)?(?:question\s+)?|questions?\s+|cf\.\s*|partie\s+([A-H])\s*\(\s*question\s+)([A-H](?=\d))?(\d+(?:\s*\.\s*\d+|\s*[.)]?\s*[a-e](?![a-zà-ÿ]))?)/gi;

/**
 * Transforme les renvois du conteneur en liens. `cibles` : numéro affiché (« 4.1 », « 4 ») → id de la question
 * (ExerciseRenderer, questionAnchor). Ne touche pas aux formules ni aux liens existants ; idempotent.
 */
export function useRenvois(ref: React.RefObject<HTMLElement | null>, cibles: Map<string, string> | null, deps: unknown[]) {
  useEffect(() => {
    const root = ref.current;
    if (!root || !cibles || !cibles.size) return undefined;
    const traiter = () => {
    const marcheur = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => ((n.parentElement?.closest('.katex, a, .fd-reponse-titre')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const noeuds: Text[] = [];
    while (marcheur.nextNode()) noeuds.push(marcheur.currentNode as Text);
    for (const n of noeuds) {
      const texte = n.data;
      RENVOI.lastIndex = 0;
      if (!RENVOI.test(texte)) continue;
      RENVOI.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let fin = 0;
      for (let m = RENVOI.exec(texte); m; m = RENVOI.exec(texte)) {
        const lettre = (m[2] || m[3] || '').toUpperCase();
        const id = cibles.get(`${lettre}${numero(m[4])}`);
        if (!id) continue;
        // Lien sur « question 1 » en entier (cible plus grande au doigt) ; sur le seul numéro après « d'après ».
        const avecMot = /^questions?\s/i.test(m[1]);
        const debutNum = m.index + (avecMot ? 0 : m[1].length);
        const affiche = (avecMot ? m[1] : '') + (m[3] || '') + m[4];
        frag.append(texte.slice(fin, debutNum));
        const a = document.createElement('a');
        a.href = `#${id}`;
        a.className = 'fd-renvoi';
        a.dataset.cible = id;
        a.title = t('Revoir la question');
        a.textContent = affiche;
        frag.append(a);
        fin = debutNum + affiche.length;
      }
      if (fin === 0) continue;
      frag.append(texte.slice(fin));
      n.replaceWith(frag);
    }
    };
    // Le texte de la solution s'affiche parfois juste après (rendu différé) : on regarde de nouveau quand il arrive.
    traiter();
    let timer = 0;
    const obs = new MutationObserver(() => { window.clearTimeout(timer); timer = window.setTimeout(traiter, 60); });
    obs.observe(root, { childList: true, subtree: true });
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.('a.fd-renvoi') as HTMLAnchorElement | null;
      if (!a) return;
      const cible = document.getElementById(a.dataset.cible || '');
      if (!cible) return;
      e.preventDefault();
      cible.scrollIntoView({ block: 'center', behavior: 'smooth' });
      cible.classList.add('fd-cible');
      window.setTimeout(() => cible.classList.remove('fd-cible'), 2600);
    };
    root.addEventListener('click', onClick);
    return () => { obs.disconnect(); window.clearTimeout(timer); root.removeEventListener('click', onClick); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

// ───────────────────────────── Formules larges

/** Marque les formules centrées qui débordent (fondu sur le bord tant qu'il reste à voir). */
export function useFormulesLarges(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const maj = (el: HTMLElement) => {
      const deborde = el.scrollWidth > el.clientWidth + 2;
      el.classList.toggle('fd-deborde', deborde);
      el.classList.toggle('fd-debut', deborde && el.scrollLeft > 4);
      el.classList.toggle('fd-fin', deborde && el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
    };
    const tout = () => root.querySelectorAll<HTMLElement>('.math-display').forEach(maj);
    const onScroll = (e: Event) => { const el = e.target as HTMLElement; if (el.classList?.contains('math-display')) maj(el); };
    let timer = 0;
    const obs = new MutationObserver(() => { window.clearTimeout(timer); timer = window.setTimeout(tout, 150); });
    obs.observe(root, { childList: true, subtree: true });
    root.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', tout);
    tout();
    return () => {
      obs.disconnect();
      window.clearTimeout(timer);
      root.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', tout);
    };
  }, [ref]);
}
