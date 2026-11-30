/**
 * Racines carrées et flèches de KaTeX à l'impression (01/12/2026, Natsu : « sur la feuille imprimée, il n'y a que le
 * début de la racine, pas le grand trait »).
 *
 * KaTeX dessine le trait d'une racine (et la tige d'une flèche de vecteur, \overrightarrow) comme un tracé de 400 em de
 * long (400 000 unités), dont un parent en overflow: hidden ne montre que la partie utile. À l'écran et dans le PDF,
 * c'est invisible ; mais 400 em à 11 pt font plus de 1,5 m : beaucoup de pilotes d'imprimante (coordonnées sur 16 bits)
 * jettent le segment qui dépasse, et seul le crochet de la racine sort sur le papier.
 *
 * Juste avant l'impression (« Imprimer » comme « Enregistrer au format PDF »), chaque tracé de ce type est ramené à sa
 * largeur réelle : mêmes formes, mais aucune coordonnée géante. Après l'impression, on remet l'original (l'écran peut
 * changer de largeur ensuite). Formes ancrées à gauche (racines, flèches vers la gauche) et à droite (flèches vers la
 * droite, vecteurs) ; celles du milieu (accolades) restent telles quelles.
 */

const LARGEUR_KATEX = 400000; // largeur du viewBox des tracés étirables de KaTeX
const GEANT = 300000; // au-delà : coordonnée de la longue partie cachée

interface Original { width: string; viewBox: string; d: string[] }
const originaux = new Map<SVGSVGElement, Original>();

/** Ramène les nombres géants d'un tracé : n → signe(n) × (|n| − décalage). */
export function raccourcirTrace(d: string, decalage: number): string {
  return d.replace(/-?\d+(?:\.\d+)?/g, (s) => {
    const n = Number(s);
    if (!Number.isFinite(n) || Math.abs(n) < GEANT) return s;
    const r = Math.sign(n) * (Math.abs(n) - decalage);
    return String(Math.round(r * 100) / 100);
  });
}

function ajuster(svg: SVGSVGElement) {
  const align = svg.getAttribute('preserveAspectRatio') || '';
  if (!align.startsWith('xMinYMin') && !align.startsWith('xMaxYMin')) return;
  const vb = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
  if (vb.length !== 4 || vb[2] !== LARGEUR_KATEX) return;
  const parent = svg.parentElement;
  const taillePolice = parseFloat(getComputedStyle(svg).fontSize);
  const largeurPx = parent?.getBoundingClientRect().width ?? 0;
  if (!(largeurPx > 0) || !(taillePolice > 0)) return;
  // Largeur visible en unités du viewBox (1 em = 1000), avec une petite marge.
  const unites = Math.min(LARGEUR_KATEX, Math.ceil((largeurPx / taillePolice) * 1000) + 20);
  const decalage = LARGEUR_KATEX - unites;
  if (decalage <= 0) return;
  const chemins = [...svg.querySelectorAll('path')];
  originaux.set(svg, { width: svg.getAttribute('width') || '', viewBox: svg.getAttribute('viewBox') || '', d: chemins.map((p) => p.getAttribute('d') || '') });
  chemins.forEach((p) => p.setAttribute('d', raccourcirTrace(p.getAttribute('d') || '', decalage)));
  svg.setAttribute('viewBox', `0 0 ${unites} ${vb[3]}`);
  svg.setAttribute('width', `${unites / 1000}em`);
}

/** Avant l'impression : tracés à leur largeur réelle. */
export function preparerImpression(racine: ParentNode = document) {
  // Les feuilles hors écran (content-visibility: auto, PagedSheet) n'ont pas de mise en page : on les mesure visibles.
  document.documentElement.classList.add('fd-mesure-impression');
  try {
    racine.querySelectorAll<SVGSVGElement>('.katex svg[width="400em"]').forEach((svg) => {
      try { ajuster(svg); } catch { /* une formule mal mesurée garde son dessin d'origine */ }
    });
  } finally {
    document.documentElement.classList.remove('fd-mesure-impression');
  }
}

/** Après l'impression : dessins d'origine. */
export function finirImpression() {
  originaux.forEach((o, svg) => {
    svg.setAttribute('width', o.width);
    svg.setAttribute('viewBox', o.viewBox);
    svg.querySelectorAll('path').forEach((p, i) => { if (o.d[i] !== undefined) p.setAttribute('d', o.d[i]); });
  });
  originaux.clear();
}

let installe = false;
/** À appeler une fois au démarrage : vaut pour toutes les pages (feuilles PDF, contenus, cahiers…). */
export function installerImpressionKatex() {
  if (installe || typeof window === 'undefined') return;
  installe = true;
  window.addEventListener('beforeprint', () => preparerImpression());
  window.addEventListener('afterprint', finirImpression);
}
