// Formule des commentaires, simplifiée (20/12/2026, Natsu : « améliorer l'éditeur de formules dans les commentaires
// pour le simplifier »). Avant : un champ de code LaTeX, un aperçu, six familles de symboles et des modèles. Les élèves
// ne savent pas écrire du LaTeX. Maintenant : un champ visuel (MathLive) où l'on tape comme sur une calculatrice
// (`1/2` fait une fraction, `x^2` un carré, `sqrt` une racine ; sur téléphone, un clavier de maths s'ouvre) et une
// seule rangée de boutons, ceux qui servent le plus. La formule s'insère dans la ligne, en `$…$` comme avant.
// MathLive (~800 Ko) est chargé à l'ouverture ; s'il ne se charge pas, l'ancien formulaire (`secours`) prend la place.
import React, { useEffect, useRef, useState } from 'react';
import katex from 'katex';
import { Loader2, Trash2, X } from 'lucide-react';
import type { MathfieldElement } from 'mathlive';
import { loadMathLive, toStoredLatex } from './word/mathlive';
import './formuleSimple.css';

/** `#?` : case à remplir ; `#@` : ce qui est juste avant le curseur (x devient x²). */
const BOUTONS: { label: string; tex: string; apercu: string }[] = [
  { label: 'Fraction', tex: '\\frac{#@}{#?}', apercu: '\\frac{a}{b}' },
  { label: 'Puissance', tex: '#@^{#?}', apercu: 'x^{n}' },
  { label: 'Indice', tex: '#@_{#?}', apercu: 'u_{n}' },
  { label: 'Racine carrée', tex: '\\sqrt{#?}', apercu: '\\sqrt{x}' },
  { label: 'Valeur absolue', tex: '\\left|#?\\right|', apercu: '|x|' },
  { label: 'Limite', tex: '\\lim_{x\\to #?}', apercu: '\\lim' },
  { label: 'Infini', tex: '\\infty', apercu: '\\infty' },
  { label: 'Pi', tex: '\\pi', apercu: '\\pi' },
  { label: 'Logarithme', tex: '\\ln\\left(#?\\right)', apercu: '\\ln' },
  { label: 'Exponentielle', tex: 'e^{#?}', apercu: 'e^{x}' },
  { label: 'Inférieur ou égal', tex: '\\leq ', apercu: '\\leq' },
  { label: 'Supérieur ou égal', tex: '\\geq ', apercu: '\\geq' },
  { label: 'Différent', tex: '\\neq ', apercu: '\\neq' },
  { label: 'Appartient', tex: '\\in ', apercu: '\\in' },
  { label: 'Réels', tex: '\\mathbb{R}', apercu: '\\mathbb{R}' },
  { label: 'Intégrale', tex: '\\int_{#?}^{#?}#?\\,\\mathrm{d}x', apercu: '\\int' },
  { label: 'Somme', tex: '\\sum_{k=#?}^{#?}#?', apercu: '\\sum' },
];

const apercus = new Map<string, string>();
const apercu = (tex: string) => {
  let html = apercus.get(tex);
  if (html === undefined) {
    html = katex.renderToString(tex, { throwOnError: false, strict: false, output: 'html' });
    apercus.set(tex, html);
  }
  return html;
};

const garderFocus = (e: React.MouseEvent) => e.preventDefault();

export const FormuleSimple: React.FC<{
  mode: 'insert' | 'edit';
  latex: string;
  onSubmit: (latex: string) => void;
  onCancel: () => void;
  onDelete?: () => void;
  /** Ancien formulaire (code LaTeX), si MathLive ne se charge pas. */
  secours: React.ReactNode;
}> = ({ mode, latex: initial, onSubmit, onCancel, onDelete, secours }) => {
  const edit = mode === 'edit';
  const host = useRef<HTMLDivElement>(null);
  const champ = useRef<MathfieldElement | null>(null);
  const [etat, setEtat] = useState<'chargement' | 'pret' | 'erreur'>('chargement');
  const [latex, setLatex] = useState(initial);
  const valider = useRef(() => {});
  const annuler = useRef(onCancel);
  annuler.current = onCancel;
  valider.current = () => {
    const tex = toStoredLatex(champ.current?.getValue('latex-without-placeholders') ?? latex);
    if (tex) onSubmit(tex);
  };

  useEffect(() => {
    let vivant = true;
    loadMathLive().then((MF) => {
      if (!vivant || !host.current) return;
      const mf = new MF();
      mf.className = 'fs-champ';
      mf.defaultMode = 'math';
      mf.smartFence = false; // ]0 ; 1[ se tape tel quel
      mf.mathVirtualKeyboardPolicy = 'auto';
      mf.popoverPolicy = 'off';
      mf.setAttribute('aria-label', 'Formule');
      mf.setAttribute('placeholder', '\\text{Tape ta formule}');
      mf.value = initial;
      mf.addEventListener('input', () => setLatex(toStoredLatex(mf.getValue('latex-without-placeholders'))));
      mf.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); valider.current(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); annuler.current(); }
      }, { capture: true });
      host.current.appendChild(mf);
      champ.current = mf;
      setEtat('pret');
      // Après l'affichage : le panneau vient d'apparaître, le focus y échouerait tout de suite.
      requestAnimationFrame(() => { mf.focus(); mf.executeCommand('moveToMathfieldEnd'); });
    }).catch(() => { if (vivant) setEtat('erreur'); });
    return () => { vivant = false; champ.current?.remove(); champ.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (etat === 'erreur') return <>{secours}</>;

  const inserer = (tex: string) => {
    const mf = champ.current;
    if (!mf) return;
    mf.insert(tex, { selectionMode: 'placeholder', format: 'latex', focus: true });
    setLatex(toStoredLatex(mf.getValue('latex-without-placeholders')));
  };

  return (
    <div className={edit ? 'p-3' : 'px-3 pb-3 pt-2.5'}>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">{edit ? 'Modifier la formule' : 'Formule'}</span>
        <button type="button" onClick={onCancel} aria-label="Fermer" title="Fermer (Échap)"
          className="-me-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-faint hover:bg-[#f2f1ee] hover:text-ink">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div ref={host} className="mt-2">
        {etat === 'chargement' && (
          <div className="flex min-h-[52px] items-center justify-center rounded-xl border border-line bg-white text-ink-faint">
            <Loader2 className="h-4 w-4 animate-spin" aria-label="Chargement" />
          </div>
        )}
      </div>
      <p className="mt-1.5 text-[12px] text-ink-faint">
        Tape <code className="rounded bg-[#f2f1ee] px-1 font-mono text-[11.5px] text-ink-soft">1/2</code> pour une fraction,{' '}
        <code className="rounded bg-[#f2f1ee] px-1 font-mono text-[11.5px] text-ink-soft">x^2</code> pour un carré.
      </p>

      <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Symboles">
        {BOUTONS.map((b) => (
          <button key={b.label} type="button" title={b.label} aria-label={b.label} onMouseDown={garderFocus}
            onClick={() => inserer(b.tex)} disabled={etat !== 'pret'}
            className="fs-touche inline-flex h-9 min-w-[40px] items-center justify-center rounded-lg border border-line bg-white px-2 text-ink transition-colors hover:border-brand hover:bg-brand-soft disabled:opacity-40">
            <span dangerouslySetInnerHTML={{ __html: apercu(b.apercu) }} />
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-2">
        {edit && onDelete && (
          <button type="button" onClick={onDelete}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12.5px] font-semibold text-[#a23b34] hover:bg-[#fbecea]">
            <Trash2 className="h-3.5 w-3.5" /> Supprimer
          </button>
        )}
        <div className="ms-auto flex items-center gap-2">
          <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-ink-soft hover:bg-[#f2f1ee]">
            Annuler
          </button>
          <button type="button" onClick={() => valider.current()} disabled={!latex}
            className="rounded-lg bg-brand px-3.5 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-40">
            {edit ? 'Mettre à jour' : 'Insérer'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FormuleSimple;
