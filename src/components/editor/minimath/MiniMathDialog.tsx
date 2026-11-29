/**
 * MiniMath dans le site (29/11/2026) : la fenêtre d'équation de l'éditeur de Natsu (C:\Users\Natsu\Desktop\minimath,
 * « construit comme MathType 7 »), pour écrire une formule en grand avant de la poser dans le texte.
 *
 * - Palette par onglets (celle de MiniMath, en français, + « Programme »), un grand champ MathLive, l'aperçu tel que
 *   les élèves le verront (KaTeX, le rendu du site), le code LaTeX à la demande.
 * - « Copier pour Word » : le MathML de l'équation dans le presse-papiers ; Word le colle en équation modifiable
 *   (comme le « Copy for Word » de MiniMath dans le navigateur).
 * - Réservée aux administrateurs (lib/features.ts › canUseMiniMath) ; elle s'ouvre seulement sur demande (bouton
 *   « MiniMath ») : l'équation dans la ligne et ses galeries ne changent pas.
 *
 * Clavier : Entrée = valider, Maj+Entrée = nouvelle ligne (système, matrice), Tab = case suivante, Échap = fermer.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ClipboardCopy, Code2, X } from 'lucide-react';
import type { MathfieldElement } from 'mathlive';
import { loadMathLive, toStoredLatex } from '../word/mathlive';
import { katexHtml, Tex } from '../word/RibbonParts';
import { MINIMATH_PALETTE, paletteTex } from './palette';
import './minimath.css';

export interface MiniMathValue { latex: string; display: boolean }

interface Props {
  /** Formule de départ (modification) ; vide pour une nouvelle formule. */
  initial?: MiniMathValue;
  mode: 'insert' | 'edit';
  onSubmit: (value: MiniMathValue) => void;
  onClose: () => void;
}

const keep = (e: React.MouseEvent) => e.preventDefault();

/** MathML complet (balise <math> et espace de noms) : MathLive ne donne que l'intérieur. */
function wordMathML(mf: MathfieldElement, display: boolean) {
  const inner = mf.getValue('math-ml');
  return `<math xmlns="http://www.w3.org/1998/Math/MathML" display="${display ? 'block' : 'inline'}">${inner}</math>`;
}

const MiniMathDialog: React.FC<Props> = ({ initial, mode, onSubmit, onClose }) => {
  const host = useRef<HTMLDivElement>(null);
  const mfRef = useRef<MathfieldElement | null>(null);
  const [latex, setLatex] = useState(initial?.latex ?? '');
  const [display, setDisplay] = useState(initial?.display ?? false);
  const [group, setGroup] = useState(0);
  const [showCode, setShowCode] = useState(false);
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const [ready, setReady] = useState<boolean | 'erreur'>(false);

  // Rappels toujours à jour, lus par les écouteurs du champ (posés une seule fois).
  const submitRef = useRef<() => void>(() => {});
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const submit = useCallback(() => {
    const value = toStoredLatex(mfRef.current?.getValue('latex-without-placeholders') ?? latex);
    if (!value) { setStatus({ text: 'Écrivez d’abord une formule.', ok: false }); mfRef.current?.focus(); return; }
    onSubmit({ latex: value, display });
  }, [display, latex, onSubmit]);
  submitRef.current = submit;

  useEffect(() => {
    let alive = true;
    loadMathLive().then((MF) => {
      if (!alive || !host.current) return;
      const mf = new MF();
      mf.className = 'mm-field';
      mf.defaultMode = 'math';
      mf.smartFence = false; // intervalles à la française : ]0 ; 1[ se tape tel quel
      mf.mathVirtualKeyboardPolicy = 'auto';
      mf.popoverPolicy = 'auto';
      mf.setAttribute('aria-label', 'Équation');
      mf.value = initial?.latex ?? '';
      mf.addEventListener('input', () => setLatex(toStoredLatex(mf.getValue('latex-without-placeholders'))));
      mf.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.shiftKey) {
          e.preventDefault(); e.stopPropagation();
          mf.executeCommand('addRowAfter');
        } else if (e.key === 'Enter') {
          e.preventDefault(); e.stopPropagation();
          submitRef.current();
        } else if (e.key === 'Escape') {
          e.preventDefault(); e.stopPropagation();
          closeRef.current();
        }
      }, { capture: true });
      host.current.appendChild(mf);
      mfRef.current = mf;
      setReady(true);
      mf.focus();
      mf.executeCommand('moveToMathfieldEnd');
    }).catch(() => { if (alive) setReady('erreur'); });
    return () => { alive = false; mfRef.current?.remove(); mfRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Échap hors du champ (boutons, code LaTeX).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const insertTemplate = (tex: string) => {
    const mf = mfRef.current;
    if (!mf) return;
    mf.insert(tex, { selectionMode: 'placeholder', format: 'latex', focus: true });
    setLatex(toStoredLatex(mf.getValue('latex-without-placeholders')));
  };

  const onCode = (value: string) => {
    setLatex(value);
    mfRef.current?.setValue(value, { silenceNotifications: true });
  };

  const copy = async (what: 'word' | 'latex') => {
    const mf = mfRef.current;
    if (!mf || !latex.trim()) { setStatus({ text: 'Écrivez d’abord une formule.', ok: false }); return; }
    try {
      // Word transforme le MathML collé en équation modifiable ; pas de HTML (Word le préférerait et collerait du balisage).
      await navigator.clipboard.writeText(what === 'word' ? wordMathML(mf, display) : latex);
      setStatus({ text: what === 'word' ? 'Copiée. Dans Word, collez avec Ctrl+V : l’équation reste modifiable.' : 'Code LaTeX copié.', ok: true });
    } catch {
      setStatus({ text: 'Le navigateur a refusé le presse-papiers. Réessayez.', ok: false });
    }
    mf.focus();
  };

  const preview = latex.trim() ? katexHtml(latex, display) : '';
  const previewError = preview.includes('katex-error');
  const tab = MINIMATH_PALETTE[group];

  return createPortal(
    <div className="fd-opaque fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-[rgba(20,18,16,.34)] p-2 pt-[6vh] sm:p-4 sm:pt-[8vh]">
      <div role="dialog" aria-modal="true" aria-labelledby="mm-titre"
        className="mm-dialog flex w-[min(820px,100%)] flex-col rounded-2xl border border-line bg-surface text-ink shadow-[0_24px_64px_-16px_rgba(20,18,16,.45)]">
        {/* En-tête */}
        <div className="flex items-center gap-2.5 px-4 pb-2 pt-3.5">
          <span aria-hidden className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-[12px] italic text-white">√x</span>
          <h2 id="mm-titre" className="text-[15px] font-semibold">MiniMath</h2>
          <span className="hidden text-[12.5px] text-ink-faint sm:inline">{mode === 'edit' ? 'Modifier la formule' : 'Écrire une formule'}</span>
          <button type="button" onClick={onClose} aria-label="Fermer" title="Fermer (Échap)"
            className="ms-auto inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint hover:bg-paper hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Palette */}
        <div className="px-4">
          <div role="tablist" aria-label="Modèles et symboles" className="-mx-1 flex gap-1 overflow-x-auto pb-2 [scrollbar-width:none]">
            {MINIMATH_PALETTE.map((g, n) => (
              <button key={g.id} type="button" role="tab" aria-selected={n === group} onMouseDown={keep} onClick={() => setGroup(n)}
                className={`shrink-0 rounded-full px-3 py-1 text-[12.5px] font-semibold transition-colors ${
                  n === group ? 'bg-ink text-surface' : 'text-ink-faint hover:bg-paper hover:text-ink'}`}>
                {g.title}
              </button>
            ))}
          </div>
          <div role="tabpanel" aria-label={tab.title} className="flex min-h-[48px] flex-wrap gap-1.5">
            {tab.items.map((it) => (
              <button key={it.tex} type="button" title={it.label} aria-label={it.label} onMouseDown={keep} onClick={() => insertTemplate(it.tex)}
                className="mm-key inline-flex h-11 min-w-[46px] items-center justify-center rounded-lg border border-line bg-paper px-2 transition-colors hover:border-brand hover:bg-brand-soft">
                <Tex tex={paletteTex(it.tex)} />
              </button>
            ))}
          </div>
        </div>

        {/* Champ */}
        <div className="px-4 pt-3">
          <div ref={host} />
          {ready === false && <div className="mm-field flex items-center text-[15px] text-ink-faint">Chargement…</div>}
          {ready === 'erreur' && (
            <p className="rounded-xl border border-line px-4 py-3 text-[13px] text-[#a23b34]">
              L’éditeur d’équations n’a pas pu se charger. Vérifiez la connexion, puis rouvrez MiniMath.
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <div role="radiogroup" aria-label="Place de la formule" className="inline-flex rounded-lg border border-line p-0.5">
              {([[true, 'Centrée'], [false, 'Dans la ligne']] as const).map(([d, label]) => (
                <button key={label} type="button" role="radio" aria-checked={display === d} onMouseDown={keep} onClick={() => setDisplay(d)}
                  className={`rounded-md px-2.5 py-1 text-[12.5px] font-semibold transition-colors ${
                    display === d ? 'bg-brand-soft text-brand-hover' : 'text-ink-faint hover:text-ink'}`}>
                  {label}
                </button>
              ))}
            </div>
            <button type="button" aria-expanded={showCode} onClick={() => setShowCode((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12.5px] font-semibold transition-colors ${
                showCode ? 'bg-paper text-ink' : 'text-ink-faint hover:bg-paper hover:text-ink'}`}>
              <Code2 className="h-3.5 w-3.5" /> Code LaTeX
            </button>
            <span className="ms-auto hidden text-[11.5px] text-ink-faint md:inline">
              Entrée : valider · Tab : case suivante · Maj+Entrée : nouvelle ligne
            </span>
          </div>
          {showCode && (
            <textarea value={latex} onChange={(e) => onCode(e.target.value)} rows={2} spellCheck={false} aria-label="Code LaTeX"
              className="mt-2 block w-full resize-y rounded-xl border border-line bg-paper px-3 py-2 font-mono text-[13px] text-ink focus:border-brand focus:outline-none" />
          )}
        </div>

        {/* Aperçu */}
        <div className="px-4 pt-3">
          <div className="mb-1 text-[12px] font-semibold text-ink-faint">Aperçu sur le site</div>
          <div className={`mm-preview fd-clair fd-fixe ${display ? '' : 'is-inline'}`} aria-live="polite">
            {preview
              ? <span dangerouslySetInnerHTML={{ __html: preview }} />
              : <span className="text-[13px] text-[#8a857c]">La formule s’affichera ici, comme les élèves la verront.</span>}
          </div>
          {previewError && (
            <p className="mt-1.5 text-[12.5px] text-[#a23b34]">Le site ne sait pas afficher cette écriture : corrigez la partie en rouge.</p>
          )}
        </div>

        {/* Actions */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
          <button type="button" onMouseDown={keep} onClick={() => copy('word')} title="Copier l’équation pour la coller dans Word (Ctrl+V)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-[13px] font-semibold text-ink-soft hover:border-ink-faint hover:text-ink">
            <ClipboardCopy className="h-4 w-4" /> Copier pour Word
          </button>
          <button type="button" onMouseDown={keep} onClick={() => copy('latex')}
            className="rounded-lg px-3 py-1.5 text-[13px] font-semibold text-ink-faint hover:bg-paper hover:text-ink">
            Copier le LaTeX
          </button>
          {status && (
            <span role="status" className={`inline-flex items-center gap-1 text-[12.5px] ${status.ok ? 'text-brand-hover' : 'text-[#a23b34]'}`}>
              {status.ok && <Check className="h-3.5 w-3.5" />}{status.text}
            </span>
          )}
          <span className="ms-auto flex items-center gap-2">
            <button type="button" onClick={onClose} className="rounded-lg px-3.5 py-2 text-[13px] font-semibold text-ink-soft hover:bg-paper">
              Annuler
            </button>
            <button type="button" onMouseDown={keep} onClick={submit} disabled={ready !== true}
              className="rounded-lg bg-brand px-4 py-2 text-[13px] font-semibold text-white hover:bg-brand-hover disabled:opacity-50">
              {mode === 'edit' ? 'Mettre à jour' : 'Insérer'}
            </button>
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default MiniMathDialog;
