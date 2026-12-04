/**
 * Écrire sur la feuille FIDNI (12/10/2026) : l'assistant « Ajouter un contenu » montre directement la feuille
 * imprimée, en vraies pages A4, et on écrit dedans. Même en-tête, mêmes numéros, mêmes polices et mêmes
 * coupures de page que le PDF (styles et blocs partagés avec PaperExport) ; « Tenir sur une page » resserre
 * la feuille ici comme à l'impression.
 *
 * Refonte du 04/12/2026 (Natsu : vue formulaire trop longue, ajouts toujours à la fin, outils peu clairs) : un clic
 * sur un élément de la feuille le SÉLECTIONNE (liseré vert dans la marge) et ses réglages s'ouvrent dans le panneau
 * de droite (EditionPanel) ; le « + » de la marge gauche, sous chaque élément, ajoute à CET endroit. Rien de ce qui
 * n'est pas imprimé ne prend de place sur la feuille.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { Heading, ListPlus, Plus, Text, CornerDownRight } from 'lucide-react';
import CompactTipTapEditor from '@/components/editor/CompactTipTapEditor';
import { FloatingPanel } from '@/components/ui/FloatingPanel';
import type { Ajout, Selection } from './edition';
import type { ExerciseBlock, SubQuestionBlock } from '@/components/content/editor/FlexibleExerciseEditor';
import type { SectionBlock, SubSectionBlock } from '@/components/content/editor/FlexibleLessonEditor';
import type { ContentBlock } from '@/types/content';
import { ROMAN } from '@/lib/paperFont';
import PagedSheet, { type SheetLayout } from './PagedSheet';
import { DENSITIES, SHEET_CONTENT_CSS, densityVars } from './sheetStyles';
import { MM } from './paginate';
import { useLivePagination } from './livePagination';
import { exerciseBlocks, lessonBlocks, sheetHeaderBlocks, type PaperItem } from './paperBlocks';
import { PageBorder, footBottomMm, type BordModele, type EnteteModele } from './sheetLayouts';

const letter = (i: number) => String.fromCharCode(97 + (i % 26));
const html = (b?: ContentBlock) => b?.html || '';
const text = (h: string): ContentBlock => ({ type: 'text', html: h });
const GAP = 24; // px entre deux feuilles à l'écran

export interface SheetEditorProps {
  type: 'exercise' | 'exam' | 'lesson';
  title: string;
  kindLabel: string;
  levels: string[];
  subjects: string[];
  difficultyLabel?: string;
  durationLabel?: string;
  blocks: ExerciseBlock[];
  onBlocks: (b: ExerciseBlock[]) => void;
  sections: SectionBlock[];
  onSections: (s: SectionBlock[]) => void;
  onePage: boolean;
  showSolutions: boolean;
  /** Élément ouvert dans le panneau de droite ; un clic sur la feuille le change. */
  selection: Selection;
  onSelect: (s: Selection) => void;
  /** « + » de la marge : ajouter après cet élément (`debut` : avant le premier). */
  onInsert: (apres: Selection, quoi: Ajout | 'partie' | 'sous-partie', debut?: boolean) => void;
  /** Rangée où mettre le curseur dès qu'elle existe (élément qu'on vient d'ajouter). */
  focusKey?: string | null;
  onFocused?: () => void;
  onLayout?: (l: { pages: number; printPages: number; density: number }) => void;
  /** Agrandissement permis quand la colonne est plus large qu'une page A4 (1 = jamais au-delà de la taille réelle). */
  zoomMax?: number;
  /** Mise en page choisie (03/12/2026) : celle de la feuille PDF, retenue pour ce compte. */
  entete?: EnteteModele;
  bord?: BordModele;
  school?: string;
  teacher?: string;
}

// ─────────────────────────────── Champ écrit sur la feuille

const PaperField: React.FC<{
  rowKey: string; value?: ContentBlock; onChange: (v: ContentBlock) => void; placeholder: string;
  register: (key: string, ed: Editor | null) => void; title?: string;
}> = ({ rowKey, value, onChange, placeholder, register, title }) => {
  const onEditor = useCallback((ed: Editor | null) => register(rowKey, ed), [register, rowKey]);
  return (
    <CompactTipTapEditor paper wordMath content={html(value)} onChange={(h) => onChange(text(h))}
      placeholder={placeholder} minHeight="0" onEditor={onEditor} fullscreenTitle={title} ariaLabel={title || placeholder} />
  );
};

/**
 * Barème : affiché exactement comme à l'impression (« (1,5 pt) ») ; un clic le modifie. Sans barème, rien
 * n'occupe la place : on l'ajoute dans le panneau de droite.
 */
const Points: React.FC<{ value?: number; onChange: (v?: number) => void }> = ({ value, onChange }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const open = editing;
  const label = value ? `(${String(value).replace('.', ',')} pt${value > 1 ? 's' : ''})` : '';
  if (!open) {
    return value
      ? <button type="button" className="fp-pts se-pts-btn" title="Modifier le barème" onClick={() => { setDraft(String(value).replace('.', ',')); setEditing(true); }}>{label}</button>
      : <span />;
  }
  const close = () => setEditing(false);
  return (
    <span className="fp-pts se-pts">(
      <input autoFocus value={draft} inputMode="decimal" placeholder="1" aria-label="Points" size={Math.max(2, draft.length + 1)}
        onChange={(e) => {
          setDraft(e.target.value);
          const v = parseFloat(e.target.value.replace(',', '.'));
          onChange(Number.isFinite(v) && v > 0 ? Math.min(v, 100) : undefined);
        }}
        onBlur={close} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur(); }} /> pts)
    </span>
  );
};

type Entree = { quoi: Ajout | 'partie' | 'sous-partie'; label: string; icon: React.ComponentType<{ className?: string }> };

/** « + » de la marge gauche, sous un élément : choisir quoi ajouter à cet endroit. */
const PointInsertion: React.FC<{ entrees: Entree[]; onChoisir: (q: Entree['quoi']) => void; left: number }> = ({ entrees, onChoisir, left }) => {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button ref={ref} type="button" className={`se-plus ${open ? 'is-open' : ''}`} style={{ left: -left }} title="Ajouter ici" aria-label="Ajouter ici"
        onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}>
        <Plus className="h-3.5 w-3.5" />
      </button>
      <FloatingPanel anchorRef={ref} open={open} onClose={() => setOpen(false)} placement="bottom-start"
        className="z-[80] min-w-[210px] rounded-xl border border-line bg-white p-1 font-sans shadow-[0_12px_32px_rgba(20,18,16,.16)]">
        <p className="px-2.5 pb-1 pt-1.5 text-[11.5px] font-medium text-ink-faint">Ajouter ici</p>
        {entrees.map((e) => (
          <button key={e.quoi} type="button" onMouseDown={(ev) => ev.preventDefault()}
            onClick={() => { setOpen(false); onChoisir(e.quoi); }}
            className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-[13.5px] text-ink hover:bg-[#f2f1ee]">
            <e.icon className="h-4 w-4 text-ink-soft" /> {e.label}
          </button>
        ))}
      </FloatingPanel>
    </>
  );
};

// ─────────────────────────────── Une rangée de la feuille (unité de pagination)

type RowCtx = { spacers: Record<string, number>; marge: number; selection: Selection; onSelect: (s: Selection) => void; onInsert: SheetEditorProps['onInsert'] };
const RowContext = React.createContext<RowCtx>({ spacers: {}, marge: 0, selection: null, onSelect: () => {}, onInsert: () => {} });

const memeSel = (a: Selection, b: Selection) => !!a && !!b && a.id === b.id && (a.sub || '') === (b.sub || '');

const Row: React.FC<{
  k: string; kwn?: boolean; split?: boolean; children: React.ReactNode; className?: string;
  /** Élément de la structure que cette rangée montre (clic = le sélectionner). */
  sel?: Selection;
  /** « + » sous cette rangée : ce qu'on peut y ajouter, après `apres` (ou au début). */
  plus?: { apres: Selection; entrees: Entree[]; debut?: boolean };
}> = ({ k, kwn, split, children, className = '', sel, plus }) => {
  const { spacers, marge, selection, onSelect, onInsert } = React.useContext(RowContext);
  const choisi = !!sel && memeSel(sel, selection);
  return (
    <>
      {spacers[k] ? <div className="pg-spacer" style={{ height: spacers[k] }} aria-hidden /> : null}
      <div data-pg-row={k} data-pg-kwn={kwn ? '' : undefined} data-pg-split={split ? '' : undefined}
        className={`se-row ${sel ? 'is-selectable' : ''} ${choisi ? 'is-sel' : ''} ${className}`}
        onMouseDownCapture={sel && !choisi ? () => onSelect(sel) : undefined}
        onFocusCapture={sel && !choisi ? () => onSelect(sel) : undefined}>
        {children}
        {plus && <PointInsertion left={marge} entrees={plus.entrees} onChoisir={(q) => onInsert(plus.apres, q, plus.debut)} />}
      </div>
    </>
  );
};

const E_QUESTION: Entree = { quoi: 'question', label: 'Question', icon: Plus };
const E_SUB: Entree = { quoi: 'sub', label: 'Sous-question a), b)…', icon: CornerDownRight };
const E_TEXTE: Entree = { quoi: 'context', label: 'Texte (énoncé, contexte)', icon: Text };
const E_EXERCICE: Entree = { quoi: 'section', label: 'Exercice (nouvelle partie)', icon: Heading };
const E_PARTIE: Entree = { quoi: 'partie', label: 'Partie', icon: Heading };
const E_SOUS_PARTIE: Entree = { quoi: 'sous-partie', label: 'Sous-partie', icon: ListPlus };

// ─────────────────────────────── La feuille

export const SheetEditor: React.FC<SheetEditorProps> = (p) => {
  const { type, blocks, onBlocks, sections, onSections, showSolutions, selection, onSelect, onInsert } = p;
  const lesson = type === 'lesson';
  const flowRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const editors = useRef(new Map<string, Editor>());
  const register = useCallback((key: string, ed: Editor | null) => {
    if (ed) editors.current.set(key, ed); else editors.current.delete(key);
  }, []);

  // ── Palier de densité : celui que choisira l'impression (même mesure que l'aperçu PDF).
  const item: PaperItem = useMemo(() => ({
    key: 'draft', kind: type, title: p.title || 'Sans titre', blocks: blocks as PaperItem['blocks'], sections: sections as PaperItem['sections'],
  }), [type, p.title, blocks, sections]);
  const sectionCount = blocks.filter((b) => b.type === 'section').length;
  const points = blocks.filter((b) => b.type === 'question').reduce((s, b) => s + (b.subQuestions?.length
    ? b.subQuestions.reduce((t, sq) => t + (Number(sq.points) || 0), 0) : Number(b.points) || 0), 0);
  const today = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  const facts = lesson
    ? [`${sections.length} partie${sections.length > 1 ? 's' : ''}`, today]
    : [`${Math.max(1, sectionCount)} exercice${sectionCount > 1 ? 's' : ''}`, points ? `${String(points).replace('.', ',')} points` : null,
      p.durationLabel ? `Durée : ${p.durationLabel}` : null, p.difficultyLabel || null, today];
  const header = sheetHeaderBlocks({
    kindLabel: p.kindLabel, subjects: p.subjects, levels: p.levels, title: p.title || 'Sans titre', facts,
    school: p.school || '', teacher: p.teacher || '', className: p.levels.length === 1 ? p.levels[0] : '', schoolYear: '', instructions: '', studentLine: !lesson,
    modele: p.entete,
  });
  const printBlocks = [...header, ...(lesson ? lessonBlocks(item) : exerciseBlocks(item, showSolutions))];
  const printVersion = JSON.stringify([type, p.title, facts, blocks, sections, showSolutions, p.entete, p.school, p.teacher]);
  const [layout, setLayout] = useState<SheetLayout | null>(null);
  const d = DENSITIES[p.onePage ? (layout?.densityIndex ?? 0) : 0];

  // ── Géométrie (px) et zoom sur les petits écrans
  const pageW = 210 * MM;
  const pageH = 297 * MM;
  const zoneH = (297 - d.margins.top - d.margins.bottom) * MM;
  const stride = pageH + GAP;
  const [zoom, setZoom] = useState(1);
  const zoomMax = p.zoomMax ?? 1;
  useLayoutEffect(() => {
    const el = wrapRef.current?.parentElement;
    if (!el) return;
    // Arrondi au 1/50 : un redimensionnement d'un pixel ne relance pas toute la pagination.
    const fit = () => setZoom(Math.round(Math.min(zoomMax, Math.max(0.35, el.clientWidth / (pageW + 64))) * 50) / 50);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pageW, zoomMax]);

  const { rowSpacers, pages } = useLivePagination(flowRef, { height: zoneH - 2, stride, editors: () => editors.current, zoom });
  const marge = d.margins.left * MM - 4;
  const rowCtx = useMemo(() => ({ spacers: rowSpacers, marge, selection, onSelect, onInsert }), [rowSpacers, marge, selection, onSelect, onInsert]);

  // Élément qu'on vient d'ajouter : le curseur y va dès qu'il est dessiné.
  const onFocusedRef = useRef(p.onFocused);
  onFocusedRef.current = p.onFocused;
  useEffect(() => {
    const k = p.focusKey;
    if (!k) return undefined;
    let n = 0;
    const essai = () => {
      const ed = editors.current.get(k);
      const input = flowRef.current?.querySelector<HTMLInputElement>(`[data-pg-row="${k}"] input`);
      if (ed) ed.commands.focus('end');
      else if (input) input.focus();
      else if (n++ < 20) { h = window.setTimeout(essai, 30); return; }
      flowRef.current?.querySelector(`[data-pg-row="${k}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      onFocusedRef.current?.();
    };
    let h = window.setTimeout(essai, 0);
    return () => window.clearTimeout(h);
  }, [p.focusKey]);
  const onLayoutRef = useRef(p.onLayout);
  onLayoutRef.current = p.onLayout;
  useLayoutEffect(() => {
    onLayoutRef.current?.({ pages, printPages: layout?.pages ?? pages, density: p.onePage ? (layout?.densityIndex ?? 0) : 0 });
  }, [pages, layout, p.onePage]);

  const setBlock = (i: number, b: ExerciseBlock) => onBlocks(blocks.map((x, j) => (j === i ? b : x)));
  /** Indication et solution : sur la feuille quand le corrigé est affiché (comme « Sous chaque question »). */
  const extras = (k: string, sel: Selection, q: { hint?: ContentBlock; solution?: ContentBlock }, set: (patch: { hint?: ContentBlock; solution?: ContentBlock }) => void, nested: boolean, plus?: React.ComponentProps<typeof Row>['plus']) => {
    if (!showSolutions) return [];
    const wrap = (node: React.ReactNode) => (nested ? <div className="fp-sq-sol">{node}</div> : node);
    const out: React.ReactNode[] = [];
    const avecSol = q.solution !== undefined;
    if (q.hint !== undefined) {
      out.push(
        <Row key={`${k}:hint`} k={`${k}:hint`} split sel={sel} plus={avecSol ? undefined : plus}>{wrap(
          <div className="fp-sol se-hint"><span className="fp-sol-label">Indication (imprimée en tête de la solution)</span>
            <PaperField rowKey={`${k}:hint`} register={register} value={q.hint} onChange={(hint) => set({ hint })}
              placeholder="La méthode en une ou deux phrases, sans le calcul." /></div>,
        )}</Row>,
      );
    }
    if (avecSol) {
      out.push(
        <Row key={`${k}:sol`} k={`${k}:sol`} split sel={sel} plus={plus}>{wrap(
          <div className="fp-sol"><span className="fp-sol-label">Solution</span>
            <PaperField rowKey={`${k}:sol`} register={register} value={q.solution} onChange={(solution) => set({ solution })}
              placeholder="La solution rédigée, comme sur une copie." title="Solution" /></div>,
        )}</Row>,
      );
    }
    return out;
  };

  const exam = type === 'exam';
  const apresBloc = (exam ? [E_QUESTION, E_TEXTE, E_EXERCICE] : [E_QUESTION, E_TEXTE]);
  const rows: React.ReactNode[] = header.map((h, j) => (
    <Row key={h.key} k={`h:${h.key}`} kwn={h.keepWithNext}
      plus={j === header.length - 1 ? (lesson ? { apres: null, entrees: [E_PARTIE], debut: true } : { apres: null, entrees: apresBloc, debut: true }) : undefined}>
      {h.node}
    </Row>
  ));

  if (!lesson) {
    let q = 0;
    blocks.forEach((b, i) => {
      const sel: Selection = { id: b.id };
      if (b.type === 'section') {
        q = 0;
        rows.push(
          <Row key={b.id} k={b.id} kwn sel={sel} plus={{ apres: sel, entrees: [E_QUESTION, E_TEXTE] }}>
            <div className="fp-part">
              <input className="se-input" value={(b.content?.html || '').replace(/<[^>]*>/g, '')} placeholder={`Exercice ${blocks.slice(0, i + 1).filter((x) => x.type === 'section').length}`}
                aria-label="Titre de la partie" onChange={(e) => setBlock(i, { ...b, content: text(e.target.value) })} />
              <Points value={b.points} onChange={(points) => setBlock(i, { ...b, points })} />
            </div>
          </Row>,
        );
        return;
      }
      if (b.type === 'context') {
        rows.push(
          <Row key={b.id} k={b.id} split sel={sel} plus={{ apres: sel, entrees: apresBloc }}>
            <div className="fp-context">
              <PaperField rowKey={b.id} register={register} value={b.content} onChange={(content) => setBlock(i, { ...b, content })}
                placeholder="Texte d’introduction. Ex. On considère la fonction f définie sur ℝ par…" title="Texte d’introduction" />
            </div>
          </Row>,
        );
        return;
      }
      q += 1;
      const n = q;
      const subs = b.subQuestions || [];
      const setSubs = (next: SubQuestionBlock[]) => setBlock(i, { ...b, subQuestions: next });
      const plusQ = { apres: sel, entrees: [E_QUESTION, E_SUB, E_TEXTE, ...(exam ? [E_EXERCICE] : [])] };
      const ext = subs.length ? [] : extras(b.id, sel, b, (patch) => setBlock(i, { ...b, ...patch }), false, plusQ);
      rows.push(
        <Row key={b.id} k={b.id} split kwn={subs.length > 0} sel={sel} plus={subs.length || ext.length ? undefined : plusQ}>
          <div className={`fp-q ${!subs.length && !showSolutions ? 'fp-q-last' : ''}`}>
            <span className="fp-num">{n}.</span>
            <PaperField rowKey={b.id} register={register} value={b.content} onChange={(content) => setBlock(i, { ...b, content })}
              placeholder={`Question ${n} : son énoncé (Alt+= pour une formule)`} title={`Question ${n}`} />
            {subs.length ? <span /> : <Points value={b.points} onChange={(points) => setBlock(i, { ...b, points })} />}
          </div>
        </Row>,
        ...ext,
      );
      subs.forEach((sq, k) => {
        const ssel: Selection = { id: b.id, sub: sq.id };
        const setSq = (patch: Partial<SubQuestionBlock>) => setSubs(subs.map((x, j) => (j === k ? { ...x, ...patch } : x)));
        const plusS = { apres: ssel, entrees: [{ ...E_SUB, label: 'Sous-question après celle-ci' }, { ...E_QUESTION, label: 'Question (après la question)' }, E_TEXTE, ...(exam ? [E_EXERCICE] : [])] };
        const sext = extras(sq.id, ssel, sq, setSq, true, plusS);
        rows.push(
          <Row key={sq.id} k={sq.id} split sel={ssel} plus={sext.length ? undefined : plusS}>
            <div className={`fp-q fp-sq ${k === subs.length - 1 && !showSolutions ? 'fp-q-last' : ''}`}>
              <span className="fp-num">{letter(k)})</span>
              <PaperField rowKey={sq.id} register={register} value={sq.content} onChange={(content) => setSq({ content })}
                placeholder={`Sous-question ${letter(k)})`} title={`Question ${n}.${letter(k)})`} />
              <Points value={sq.points} onChange={(pts) => setSq({ points: pts })} />
            </div>
          </Row>,
          ...sext,
        );
      });
    });
  } else {
    const setSec = (i: number, s: SectionBlock) => onSections(sections.map((x, j) => (j === i ? s : x)));
    sections.forEach((s, i) => {
      const subs = s.subSections || [];
      const sel: Selection = { id: s.id };
      const setSubs = (next: SubSectionBlock[]) => setSec(i, { ...s, subSections: next });
      rows.push(
        <Row key={`${s.id}:t`} k={`${s.id}:t`} kwn sel={sel}>
          <h2 className="fp-l-h2"><span>{ROMAN[i] || i + 1}.</span>{' '}
            <input className="se-input" value={s.title} placeholder="Titre de la partie" aria-label={`Titre de la partie ${i + 1}`}
              onChange={(e) => setSec(i, { ...s, title: e.target.value })} />
          </h2>
        </Row>,
      );
      rows.push(
        <Row key={s.id} k={s.id} split sel={sel} plus={subs.length ? undefined : { apres: sel, entrees: [E_PARTIE, E_SOUS_PARTIE] }}>
          <PaperField rowKey={s.id} register={register} value={s.content} onChange={(content) => setSec(i, { ...s, content })}
            placeholder="Le texte de la partie. « Encarts » pour une définition, un théorème…" title={`Partie ${ROMAN[i] || i + 1}`} />
        </Row>,
      );
      subs.forEach((ss, k) => {
        const ssel: Selection = { id: s.id, sub: ss.id };
        const setSs = (patch: Partial<SubSectionBlock>) => setSubs(subs.map((x, j) => (j === k ? { ...x, ...patch } : x)));
        rows.push(
          <Row key={`${ss.id}:t`} k={`${ss.id}:t`} kwn sel={ssel}>
            <h3 className="fp-l-h3 fp-l-indent"><span>{k + 1}.</span>{' '}
              <input className="se-input" value={ss.title} placeholder="Titre de la sous-partie" aria-label={`Titre de la sous-partie ${k + 1}`}
                onChange={(e) => setSs({ title: e.target.value })} />
            </h3>
          </Row>,
        );
        rows.push(
          <Row key={ss.id} k={ss.id} split sel={ssel} plus={{ apres: ssel, entrees: [{ ...E_SOUS_PARTIE, label: 'Sous-partie après celle-ci' }, E_PARTIE] }}>
            <div className="fp-l-indent">
              <PaperField rowKey={ss.id} register={register} value={ss.content} onChange={(content) => setSs({ content })}
                placeholder="Texte de la sous-partie" title={`Sous-partie ${k + 1}`} />
            </div>
          </Row>,
        );
      });
    });
  }

  const totalH = pages * stride - GAP;
  return (
    <div ref={wrapRef} className="se-wrap" style={{ zoom }}>
      <style>{SHEET_CONTENT_CSS + SHEET_EDITOR_CSS}</style>
      {/* Mesure de l'impression (palier pour « Tenir sur une page », nombre de pages du PDF). */}
      <PagedSheet measureOnly blocks={printBlocks} version={printVersion} density={p.onePage ? 'fit' : 0} onLayout={setLayout} />
      <div className="se-pages" style={{ width: pageW, minHeight: totalH }}
        onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('.se-row.is-selectable, .se-plus')) onSelect(null); }}>
        {Array.from({ length: pages }, (_, i) => (
          <div key={i} className="se-page" style={{ top: i * stride, height: pageH }} aria-hidden>
            <PageBorder bord={p.bord} leftMm={d.margins.left} />
            <div className="fp-page-foot" style={{ left: `${d.margins.left}mm`, right: `${d.margins.right}mm`, bottom: `${footBottomMm(d.margins.bottom, p.bord)}mm` }}>
              <span>Fidni · {p.title || 'Sans titre'}</span><span>{i + 1} / {pages}</span>
            </div>
          </div>
        ))}
        <div ref={flowRef} className="fp-content se-flow" style={{
          ...densityVars(d), position: 'relative', margin: `${d.margins.top}mm ${d.margins.right}mm 0 ${d.margins.left}mm`,
        }}>
          <RowContext.Provider value={rowCtx}>{rows}</RowContext.Provider>
        </div>
      </div>
    </div>
  );
};

const SHEET_EDITOR_CSS = `
  .se-wrap { display: flex; justify-content: center; padding: 4px 0 32px; }
  .se-pages { position: relative; display: flow-root; flex-shrink: 0; }
  .se-page { position: absolute; left: 0; right: 0; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.08), 0 8px 24px rgba(0,0,0,.06); }
  .se-flow { z-index: 1; }
  .se-row { position: relative; }
  .se-row.is-selectable { cursor: text; }
  .se-row.is-selectable::before { content: ''; position: absolute; left: -14px; top: 1px; bottom: 1px; width: 3px; border-radius: 2px;
    background: transparent; transition: background .12s; }
  .se-row.is-selectable:hover::before { background: #d9e7de; }
  .se-row.is-sel::before, .se-row.is-sel:hover::before { background: #1a7a4a; }
  .se-plus { position: absolute; bottom: -11px; z-index: 6; display: inline-flex; align-items: center; justify-content: center;
    width: 22px; height: 22px; border-radius: 999px; border: 1px solid #dcd8d0; background: #fff; color: #6b6862;
    opacity: 0; pointer-events: none; transition: opacity .12s, background .12s; box-shadow: 0 1px 2px rgba(20,18,16,.06); }
  .se-row:hover > .se-plus, .se-row.is-sel > .se-plus, .se-plus.is-open { opacity: 1; pointer-events: auto; }
  .se-plus:hover, .se-plus.is-open { background: #1a7a4a; border-color: #1a7a4a; color: #fff; }
  .se-input { font: inherit; color: inherit; background: transparent; border: 0; outline: none; padding: 0; min-width: 6ch; width: 100%; }
  .fp-l-h2 .se-input, .fp-l-h3 .se-input { width: calc(100% - 3ch); }
  .se-input::placeholder { color: #b5b0a7; font-weight: 400; }
  .fp-part .se-input { flex: 1; font-weight: 700; }
  .se-pts-btn { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: text; border-radius: 3px; }
  .se-pts-btn:hover { background: #eaf3ed; }
  .se-pts { display: inline-flex; align-items: baseline; }
  .se-pts input { font: inherit; color: #1a1a1a; background: #eaf3ed; border: 0; outline: none; padding: 0 2px; border-radius: 3px; text-align: center; }
  .se-hint { border-left-color: #c0892f; background: #fbf6ea; }
  .se-hint .fp-sol-label { color: #9a6e1c; }
  /* Champ écrit sur la feuille : la typographie de la feuille, sans cadre. */
  .fd-editor.fd-editor-paper .fd-editor-body { padding: 0; font-size: inherit; line-height: inherit; color: inherit; min-height: 0 !important; }
  .fd-editor.fd-editor-paper .fd-editor-body p { margin: 0 0 calc(3pt * var(--fp-sp, 1)); }
  .fd-editor.fd-editor-paper .fd-editor-body > :last-child { margin-bottom: 0; }
  .fd-editor.fd-editor-paper .fd-editor-body h1, .fd-editor.fd-editor-paper .fd-editor-body h2 { font-size: calc(var(--fp-fs, 11pt) * 1.045); margin: calc(4pt * var(--fp-sp, 1)) 0; }
  .fd-editor.fd-editor-paper .fd-editor-body p.is-editor-empty:first-child::before { color: #b5b0a7; font-style: italic; }
  .fd-editor.fd-editor-paper .math-node-inline { display: inline; vertical-align: baseline; padding: 0; overflow: visible; }
  .fd-editor.fd-editor-paper .math-node-display { margin: calc(5pt * var(--fp-sp, 1)) 0; padding: 0; }
  .fd-editor.fd-editor-paper [data-callout-type] { color: inherit; }
  .fd-editor.fd-editor-paper [data-callout-type] > :last-child { margin-bottom: 0; }
  /* Formule centrée seule dans son paragraphe : ProseMirror ajoute une ligne vide technique après elle
     (curseur) ; l'impression n'en a pas, on la masque pour garder les mêmes hauteurs. */
  .fd-editor.fd-editor-paper p:has(> .math-node-display) > .ProseMirror-separator,
  .fd-editor.fd-editor-paper p:has(> .math-node-display) > .ProseMirror-trailingBreak { display: none !important; }
  .fd-editor.fd-editor-paper .math-node-display .katex-display { margin: 1em 0; }
  .pg-spacer { pointer-events: none; }
`;

export default SheetEditor;
