/**
 * Palette de MiniMath (29/11/2026) : l'éditeur d'équations de Natsu (C:\Users\Natsu\Desktop\minimath, web/app.js,
 * construit comme MathType 7), repris dans le site. Mêmes groupes que MiniMath, en français, plus un onglet
 * « Programme » pour les notations du lycée marocain (ensembles, intervalles à la française, C_n^p, congruences…).
 *
 * Syntaxe d'insertion de MathLive : `#@` = la sélection (ou une case vide), `#?` = une case vide ; Tab passe à la
 * case suivante.
 */

export interface MiniMathItem {
  /** LaTeX inséré dans le champ (MathLive). */
  tex: string;
  /** Nom affiché au survol et lu par les lecteurs d'écran. */
  label: string;
}

export interface MiniMathGroup {
  id: string;
  title: string;
  items: MiniMathItem[];
}

const i = (tex: string, label: string): MiniMathItem => ({ tex, label });

const GREC: [string, string][] = [
  ['alpha', 'alpha'], ['beta', 'bêta'], ['gamma', 'gamma'], ['delta', 'delta'], ['varepsilon', 'epsilon'],
  ['theta', 'thêta'], ['lambda', 'lambda'], ['mu', 'mu'], ['pi', 'pi'], ['rho', 'rhô'], ['sigma', 'sigma'],
  ['varphi', 'phi'], ['omega', 'oméga'], ['Gamma', 'Gamma'], ['Delta', 'Delta'], ['Sigma', 'Sigma'],
  ['Phi', 'Phi'], ['Omega', 'Oméga'],
];

export const MINIMATH_PALETTE: MiniMathGroup[] = [
  {
    id: 'fractions',
    title: 'Fractions',
    items: [
      i('\\frac{#@}{#?}', 'Fraction'),
      i('#@/#?', 'Fraction sur une ligne'),
      i('\\sqrt{#@}', 'Racine carrée'),
      i('\\sqrt[#?]{#@}', 'Racine n-ième'),
      i('\\dfrac{#@}{#?}', 'Grande fraction'),
    ],
  },
  {
    id: 'scripts',
    title: 'Exposants',
    items: [
      i('#@^{#?}', 'Exposant'),
      i('#@_{#?}', 'Indice'),
      i('#@_{#?}^{#?}', 'Indice et exposant'),
      i("#@'", 'Prime (dérivée)'),
      i("#@''", 'Seconde'),
      i('e^{#?}', 'Exponentielle'),
    ],
  },
  {
    id: 'operateurs',
    title: 'Sommes et limites',
    items: [
      i('\\sum_{#?}^{#?}#?', 'Somme'),
      i('\\prod_{#?}^{#?}#?', 'Produit'),
      i('\\int_{#?}^{#?}#?\\,\\mathrm{d}x', 'Intégrale'),
      i('\\lim_{#?\\to #?}#?', 'Limite'),
      i('\\lim_{x\\to +\\infty}#?', 'Limite en +∞'),
      i('\\lim_{x\\to #?^{+}}#?', 'Limite à droite'),
    ],
  },
  {
    id: 'delimiteurs',
    title: 'Parenthèses',
    items: [
      i('\\left(#@\\right)', 'Parenthèses'),
      i('\\left[#@\\right]', 'Crochets'),
      i('\\left\\{#@\\right\\}', 'Accolades'),
      i('\\left|#@\\right|', 'Valeur absolue'),
      i('\\left\\|#@\\right\\|', 'Norme'),
      i('\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}', 'Matrice 2×2'),
      i('\\begin{cases}#?&#?\\\\#?&#?\\end{cases}', 'Système (accolade)'),
    ],
  },
  {
    id: 'accents',
    title: 'Accents',
    items: [
      i('\\overrightarrow{#@}', 'Vecteur'),
      i('\\vec{#@}', 'Petit vecteur'),
      i('\\overline{#@}', 'Barre (conjugué)'),
      i('\\hat{#@}', 'Chapeau (angle)'),
      i('\\widehat{#@}', 'Grand chapeau'),
      i('\\dot{#@}', 'Point'),
      i('\\tilde{#@}', 'Tilde'),
    ],
  },
  {
    id: 'grec',
    title: 'Grec',
    items: GREC.map(([cmd, nom]) => i(`\\${cmd}`, nom)),
  },
  {
    id: 'symboles',
    title: 'Symboles',
    items: [
      i('\\pm', 'Plus ou moins'), i('\\times', 'Fois'), i('\\div', 'Divisé'), i('\\cdot', 'Point (produit)'),
      i('\\le', 'Inférieur ou égal'), i('\\ge', 'Supérieur ou égal'), i('\\ne', 'Différent'), i('\\approx', 'Environ égal'),
      i('\\equiv', 'Congru'), i('\\infty', 'Infini'), i('\\to', 'Tend vers'), i('\\Rightarrow', 'Implique'),
      i('\\Leftrightarrow', 'Équivaut'), i('\\in', 'Appartient'), i('\\notin', 'N’appartient pas'), i('\\subset', 'Inclus'),
      i('\\cup', 'Union'), i('\\cap', 'Intersection'), i('\\emptyset', 'Ensemble vide'), i('\\forall', 'Pour tout'),
      i('\\exists', 'Il existe'), i('\\partial', 'Dérivée partielle'), i('\\perp', 'Perpendiculaire'), i('\\parallel', 'Parallèle'),
    ],
  },
  {
    id: 'programme',
    title: 'Programme',
    items: [
      i('\\mathbb{N}', 'Entiers naturels ℕ'), i('\\mathbb{Z}', 'Entiers relatifs ℤ'), i('\\mathbb{Q}', 'Rationnels ℚ'),
      i('\\mathbb{R}', 'Réels ℝ'), i('\\mathbb{C}', 'Complexes ℂ'), i('\\mathbb{R}^{*}_{+}', 'Réels strictement positifs'),
      i('\\left]#?\\,;#?\\right[', 'Intervalle ouvert'), i('\\left[#?\\,;#?\\right]', 'Intervalle fermé'),
      i('\\left[#?\\,;+\\infty\\right[', 'Intervalle [a ; +∞['),
      i('\\ln\\left(#@\\right)', 'Logarithme'), i('\\arctan\\left(#@\\right)', 'Arc tangente'),
      i('#?\\circ #?', 'Composée'), i('#@^{-1}', 'Réciproque'),
      i('\\left(u_{n}\\right)_{n\\ge #?}', 'Suite (u_n)'), i('u_{n+1}', 'Terme suivant'),
      i('\\mathrm{C}_{#?}^{#?}', 'Combinaisons C_n^p'), i('\\mathrm{A}_{#?}^{#?}', 'Arrangements A_n^p'),
      i('#? \\equiv #? \\ [#?]', 'Congruence'), i('#?\\mid #?', 'Divise'),
      i('\\overline{#@}', 'Conjugué'), i('\\arg\\left(#@\\right)', 'Argument'), i('e^{i#?}', 'Forme exponentielle'),
    ],
  },
];

/** Modèle → LaTeX des vignettes (KaTeX) : un carré gris par case (gris lisible sur fond clair comme sur fond sombre). */
export const paletteTex = (tex: string) => tex.replace(/#[@?]/g, '{\\color{#8a857c}\\square}');
