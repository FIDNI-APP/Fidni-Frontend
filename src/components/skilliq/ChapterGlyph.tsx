// Le symbole d'un chapitre (23/12/2026) : lim, f′, uₙ, ∫… en police LaTeX, pour reconnaître un chapitre d'un coup
// d'œil dans la liste des quiz. Cherché dans le nom du chapitre (sans accents) ; à défaut, sa première lettre.
import React, { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

/** Ordre important : « Limites d'une fonction » avant « Généralités sur les fonctions ». */
const GLYPHS: [string, string][] = [
  ['limite', '\\lim'], ['etude des fonctions', 'f^{\\prime}'], ['derivation', 'f^{\\prime}'], ['suites', 'u_n'],
  ['primitives', 'F'], ['logarithm', '\\ln'], ['exponentiel', 'e^{x}'], ['differentiel', 'y^{\\prime}'],
  ['complexes', 'z'], ['integral', '\\int'], ['arithmetique dans ℕ', '\\mathbb{N}'], ['arithmetique', '\\mathbb{Z}'],
  ['structures', '\\ast'], ['espaces vectoriels', '\\mathbb{E}'], ['probabilites', '\\mathbb{P}'], ['denombrement', 'n!'],
  ['statistiques', '\\bar{x}'], ['logique', '\\Rightarrow'], ['ensembles et applications', '\\in'], ['ensembles de nombres', '\\mathbb{R}'],
  ['barycentre', 'G'], ['trigonom', '\\cos'], ['rotation', '\\theta'], ['produit vectoriel', '\\wedge'],
  ['produit scalaire', '\\vec{u}{\\cdot}\\vec{v}'], ['vectoriel', '\\vec{u}'], ['vecteurs', '\\vec{u}'], ['projection', '\\perp'],
  ['ordre dans', '\\leqslant'], ['droite', '(D)'], ['polynomes', 'P(x)'], ['equations', '\\Delta'], ['transformations', '\\mapsto'],
  ['geometrie', '\\mathcal{P}'], ['fonctions', 'f'],
];

const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const texOf = (name: string) => GLYPHS.find(([key]) => plain(name).includes(plain(key)))?.[1] ?? `\\text{${name.charAt(0)}}`;

export const ChapterGlyph: React.FC<{ name: string; className?: string }> = ({ name, className = '' }) => {
  const html = useMemo(() => katex.renderToString(texOf(name), { throwOnError: false, strict: false, output: 'html' }), [name]);
  return <span aria-hidden className={className} dangerouslySetInnerHTML={{ __html: html }} />;
};
