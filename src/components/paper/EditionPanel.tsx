/**
 * Panneau de droite de l'éditeur de contenu (refonte du 04/12/2026) : ce qu'on a cliqué sur la feuille s'y règle.
 *
 * - Rien de choisi : le PLAN du contenu (exercices, questions, barème, solutions manquantes) ; un clic y amène.
 * - Une question (ou sous-question) : barème, difficulté et théorèmes de la question (meta.difficulty, meta.theorems,
 *   les mêmes champs que l'import et les statistiques), indication, solution ; monter, descendre, supprimer ; ajouter
 *   juste après.
 * - Un texte d'introduction, un exercice (partie d'un devoir), une partie de leçon : ses réglages et les mêmes actions.
 *
 * L'énoncé, lui, s'écrit directement sur la feuille.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowUp, CheckCircle2, CornerDownRight, Heading, Lightbulb, ListPlus, Plus, Text, Trash2, X, Circle,
} from 'lucide-react';
import { api } from '@/lib/api/apiClient';
import { confirmer } from '@/lib/confirmer';
import { TextBlockEditor } from '@/components/content/editor/TextBlockEditor';
import type { ExerciseBlock, QuestionMeta, SubQuestionBlock } from '@/components/content/editor/FlexibleExerciseEditor';
import type { SectionBlock } from '@/components/content/editor/FlexibleLessonEditor';
import type { ContentBlock } from '@/types/content';
import { MathText } from '@/components/skilliq/MathText';
import { FloatingPanel } from '@/components/ui/FloatingPanel';
import { ROMAN } from '@/lib/paperFont';
import {
  aDuContenu, deplacer, deplacerLecon, filled, lettre, peutDeplacer, repere, supprimer, supprimerLecon,
  type Ajout, type Selection,
} from './edition';

type Insertion = (apres: Selection, quoi: Ajout | 'partie' | 'sous-partie') => void;

interface Props {
  type: 'exercise' | 'exam' | 'lesson';
  blocks: ExerciseBlock[];
  onBlocks: (b: ExerciseBlock[]) => void;
  sections: SectionBlock[];
  onSections: (s: SectionBlock[]) => void;
  selection: Selection;
  onSelect: (s: Selection, aller?: boolean) => void;
  onInsert: Insertion;
  levelIds: number[];
  chapterIds: number[];
}

const texte = (b?: ContentBlock) => (b?.html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const pts = (v?: number) => (v ? `${String(v).replace('.', ',')} pt${v > 1 ? 's' : ''}` : '');
const DIFFICULTES: { value: NonNullable<QuestionMeta['difficulty']>; label: string }[] = [
  { value: 'easy', label: 'Facile' }, { value: 'medium', label: 'Moyen' }, { value: 'hard', label: 'Difficile' }, { value: 'very_hard', label: 'Très difficile' },
];

const btnIcone = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:bg-[#f2f1ee] hover:text-ink disabled:pointer-events-none disabled:opacity-30';
const titreChamp = 'mb-1.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-ink';

// ─────────────────────────────── Champs d'une question

const Bareme: React.FC<{ value?: number; onChange: (v?: number) => void }> = ({ value, onChange }) => {
  const [brouillon, setBrouillon] = useState(value ? String(value).replace('.', ',') : '');
  useEffect(() => { setBrouillon(value ? String(value).replace('.', ',') : ''); }, [value]);
  const pas = (d: number) => onChange(Math.max(0, Math.round(((value || 0) + d) * 4) / 4) || undefined);
  return (
    <div className="inline-flex h-9 items-stretch overflow-hidden rounded-lg border border-line bg-white">
      <button type="button" onClick={() => pas(-0.25)} className="w-8 text-[15px] text-ink-soft hover:bg-[#f2f1ee]" aria-label="Moins 0,25 point">−</button>
      <input value={brouillon} inputMode="decimal" placeholder="—" aria-label="Barème en points"
        onChange={(e) => {
          setBrouillon(e.target.value);
          const v = parseFloat(e.target.value.replace(',', '.'));
          onChange(Number.isFinite(v) && v > 0 ? Math.min(v, 100) : undefined);
        }}
        className="w-14 border-x border-line text-center text-[14px] text-ink focus:outline-none" />
      <button type="button" onClick={() => pas(0.25)} className="w-8 text-[15px] text-ink-soft hover:bg-[#f2f1ee]" aria-label="Plus 0,25 point">+</button>
    </div>
  );
};

interface Theoreme { name: string; chapitres: string[]; duChapitre: boolean }
const cacheTheoremes = new Map<string, Theoreme[]>();
const plier = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Théorèmes de la question : noms EXACTS de la base, ceux des chapitres du contenu en premier. */
const Theoremes: React.FC<{ value: string[]; onChange: (v: string[]) => void; levelIds: number[]; chapterIds: number[] }> = ({ value, onChange, levelIds, chapterIds }) => {
  const cle = `${levelIds.join(',')}|${chapterIds.join(',')}`;
  const [liste, setListe] = useState<Theoreme[]>(cacheTheoremes.get(cle) ?? []);
  const [q, setQ] = useState('');
  const [ouvert, setOuvert] = useState(false);
  const ancre = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (cacheTheoremes.has(cle)) { setListe(cacheTheoremes.get(cle)!); return; }
    api.get('/theorems/', { params: { page_size: 500, ...(levelIds.length ? { class_level: levelIds } : {}) } }).then((r) => {
      const rows = Array.isArray(r.data) ? r.data : r.data?.results || [];
      const vus = new Set<string>();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const out: Theoreme[] = rows.flatMap((x: any) => {
        if (vus.has(x.name)) return [];
        vus.add(x.name);
        const ch = (x.chapters || []) as { id?: number; name: string }[];
        return [{ name: x.name, chapitres: ch.map((c) => c.name), duChapitre: ch.some((c) => c.id != null && chapterIds.includes(Number(c.id))) }];
      });
      out.sort((a, b) => Number(b.duChapitre) - Number(a.duChapitre));
      cacheTheoremes.set(cle, out);
      setListe(out);
    }).catch(() => {});
  }, [cle]); // eslint-disable-line react-hooks/exhaustive-deps
  const f = plier(q.trim());
  const choix = liste.filter((x) => !value.includes(x.name) && (!f || plier(x.name).includes(f) || x.chapitres.some((c) => plier(c).includes(f)))).slice(0, 30);
  const ajouter = (n: string) => { if (!value.includes(n)) onChange([...value, n]); setQ(''); };
  return (
    <div>
      {value.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {value.map((n) => (
            <span key={n} className="inline-flex items-center gap-1 rounded-full border border-gold-line bg-gold-soft py-0.5 ps-2.5 pe-1 text-[12.5px] text-gold-strong">
              {n}
              <button type="button" onClick={() => onChange(value.filter((x) => x !== n))} aria-label={`Retirer ${n}`}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full hover:bg-white/70"><X className="h-3 w-3" /></button>
            </span>
          ))}
        </div>
      )}
      <div ref={ancre}>
        <input value={q} onChange={(e) => { setQ(e.target.value); setOuvert(true); }} onFocus={() => setOuvert(true)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (choix[0]) ajouter(choix[0].name); } if (e.key === 'Escape') setOuvert(false); }}
          placeholder="Ajouter un théorème (nom ou chapitre)" aria-label="Ajouter un théorème"
          className="h-9 w-full rounded-lg border border-line bg-white px-3 text-[13.5px] focus:border-brand focus:outline-none" />
      </div>
      <FloatingPanel anchorRef={ancre} open={ouvert && (choix.length > 0 || !!f)} onClose={() => setOuvert(false)} matchWidth
        className="z-[80] max-h-64 overflow-y-auto rounded-xl border border-line bg-white p-1 shadow-[0_12px_32px_rgba(20,18,16,.14)]">
        {choix.map((x) => (
          <button key={x.name} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => ajouter(x.name)}
            className="flex w-full items-baseline justify-between gap-3 rounded-lg px-2.5 py-1.5 text-start text-[13px] text-ink hover:bg-[#f2f1ee]">
            <span>{x.name}</span>
            <span className="shrink-0 text-[11px] text-ink-faint">{x.chapitres[0] ?? ''}</span>
          </button>
        ))}
        {!choix.length && <p className="px-2.5 py-2 text-[12.5px] text-ink-faint">Aucun théorème trouvé. Une question de pur calcul n’en a pas besoin.</p>}
      </FloatingPanel>
      <p className="mt-1 text-[11.5px] text-ink-faint">Ceux que la solution utilise vraiment. Pas montrés aux élèves.</p>
    </div>
  );
};

/** Barème, difficulté, théorèmes, indication, solution d'une question sans sous-questions (ou d'une sous-question). */
const ChampsQuestion: React.FC<{
  q: { points?: number; hint?: ContentBlock; solution?: ContentBlock; meta?: QuestionMeta };
  set: (patch: { points?: number; hint?: ContentBlock; solution?: ContentBlock; meta?: QuestionMeta }) => void;
  levelIds: number[]; chapterIds: number[]; selKey: string;
}> = ({ q, set, levelIds, chapterIds, selKey }) => {
  const [indication, setIndication] = useState(q.hint !== undefined);
  useEffect(() => { setIndication(q.hint !== undefined); }, [selKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const meta = q.meta || {};
  const setMeta = (m: QuestionMeta) => {
    const propre = Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)));
    set({ meta: Object.keys(propre).length ? propre as QuestionMeta : undefined });
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <div>
          <p className={titreChamp}>Barème</p>
          <div className="flex items-center gap-2"><Bareme value={q.points} onChange={(points) => set({ points })} /><span className="text-[12.5px] text-ink-faint">pts</span></div>
        </div>
        <div>
          <p className={titreChamp}>Difficulté <span className="font-normal text-ink-faint">(vue par les élèves)</span></p>
          <div className="flex flex-wrap gap-1">
            {DIFFICULTES.map((d) => {
              const on = meta.difficulty === d.value;
              return (
                <button key={d.value} type="button" aria-pressed={on} onClick={() => setMeta({ ...meta, difficulty: on ? undefined : d.value })}
                  className={`h-8 rounded-full border px-2.5 text-[12.5px] font-medium transition-colors ${on ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-soft hover:border-ink/40 hover:text-ink'}`}>
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div>
        <p className={titreChamp}>Théorèmes utilisés</p>
        <Theoremes value={meta.theorems || []} onChange={(theorems) => setMeta({ ...meta, theorems })} levelIds={levelIds} chapterIds={chapterIds} />
      </div>
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <p className={`${titreChamp} mb-0`}><Lightbulb className="h-3.5 w-3.5 text-gold-strong" /> Indication</p>
          {indication ? (
            <button type="button" className="text-[12px] font-medium text-ink-faint hover:text-[#a23b34]" onClick={async () => {
              if (filled(q.hint) && !await confirmer('Retirer l’indication ?', { action: 'Retirer', danger: true })) return;
              set({ hint: undefined }); setIndication(false);
            }}>Retirer</button>
          ) : (
            <button type="button" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-hover hover:underline" onClick={() => { set({ hint: { type: 'text', html: '' } }); setIndication(true); }}>
              <Plus className="h-3.5 w-3.5" /> Ajouter
            </button>
          )}
        </div>
        {indication
          ? <TextBlockEditor key={`${selKey}:hint`} value={q.hint} onChange={(hint) => set({ hint })} placeholder="L’idée en une phrase, sans le résultat." minHeight="44px" />
          : <p className="text-[12px] text-ink-faint">Sans indication, le début de la solution sert d’indication.</p>}
      </div>
      <div>
        <p className={titreChamp}><CheckCircle2 className="h-3.5 w-3.5 text-brand" /> Solution</p>
        <TextBlockEditor key={`${selKey}:sol`} value={q.solution} onChange={(solution) => set({ solution: filled(solution) || q.solution !== undefined ? solution : undefined })}
          placeholder="La solution rédigée, comme sur une copie." minHeight="120px" />
      </div>
    </div>
  );
};

// ─────────────────────────────── Le panneau

export const EditionPanel: React.FC<Props> = (p) => {
  const { type, blocks, onBlocks, sections, onSections, selection: sel, onSelect, onInsert } = p;
  const lecon = type === 'lesson';

  const supprimerSel = async () => {
    if (lecon) {
      const r = supprimerLecon(sections, sel);
      onSections(r.sections); onSelect(r.sel);
      return;
    }
    if (aDuContenu(blocks, sel) && !await confirmer(sel?.sub ? 'Supprimer cette sous-question ?' : 'Supprimer cet élément et tout ce qu’il contient ?', { action: 'Supprimer', danger: true })) return;
    const r = supprimer(blocks, sel);
    onBlocks(r.blocks); onSelect(r.sel);
  };
  const bouger = (d: -1 | 1) => {
    if (lecon) onSections(deplacerLecon(sections, sel, d)); else onBlocks(deplacer(blocks, sel, d));
    onSelect(sel, true);
  };
  const peut = (d: -1 | 1) => {
    if (!sel) return false;
    if (!lecon) return peutDeplacer(blocks, sel, d);
    const i = sections.findIndex((s) => s.id === sel.id);
    if (sel.sub) { const subs = sections[i]?.subSections || []; const k = subs.findIndex((x) => x.id === sel.sub); return k + d >= 0 && k + d < subs.length; }
    return i + d >= 0 && i + d < sections.length;
  };

  const entete = (titre: React.ReactNode, sous?: string) => (
    <div className="sticky top-0 z-10 -mx-4 -mt-4 mb-4 flex items-center gap-1 border-b border-line bg-white/95 px-4 py-2.5 backdrop-blur">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-ink">{titre}</p>
        {sous && <p className="truncate text-[12px] text-ink-faint">{sous}</p>}
      </div>
      <button type="button" className={btnIcone} onClick={() => bouger(-1)} disabled={!peut(-1)} title="Monter" aria-label="Monter"><ArrowUp className="h-4 w-4" /></button>
      <button type="button" className={btnIcone} onClick={() => bouger(1)} disabled={!peut(1)} title="Descendre" aria-label="Descendre"><ArrowDown className="h-4 w-4" /></button>
      <button type="button" className={`${btnIcone} hover:!bg-[#fbecea] hover:!text-[#a23b34]`} onClick={() => void supprimerSel()} title="Supprimer" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
      <span className="mx-0.5 h-5 w-px bg-line" />
      <button type="button" className={btnIcone} onClick={() => onSelect(null)} title="Fermer (Échap)" aria-label="Fermer"><X className="h-4 w-4" /></button>
    </div>
  );
  const ajouts = (liste: { quoi: Ajout | 'partie' | 'sous-partie'; label: string; icon: React.ComponentType<{ className?: string }> }[]) => (
    <div className="mt-6 border-t border-line pt-4">
      <p className="mb-2 text-[12.5px] font-semibold text-ink">Ajouter juste après</p>
      <div className="flex flex-wrap gap-1.5">
        {liste.map((a) => (
          <button key={a.quoi} type="button" onClick={() => onInsert(sel, a.quoi)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[13px] font-medium text-ink-soft hover:border-ink/40 hover:text-ink">
            <a.icon className="h-4 w-4" /> {a.label}
          </button>
        ))}
      </div>
    </div>
  );

  // ── Rien de choisi : le plan
  if (!sel) return <Plan {...p} />;

  // ── Leçon
  if (lecon) {
    const i = sections.findIndex((s) => s.id === sel.id);
    const s = sections[i];
    if (!s) return <Plan {...p} />;
    const k = sel.sub ? (s.subSections || []).findIndex((x) => x.id === sel.sub) : -1;
    const ss = k >= 0 ? s.subSections![k] : null;
    return (
      <div>
        {entete(ss ? `Sous-partie ${k + 1}` : `Partie ${ROMAN[i] || i + 1}`, ss ? `Dans la partie ${ROMAN[i] || i + 1}` : undefined)}
        <label className={titreChamp} htmlFor="ep-titre">Titre</label>
        <input id="ep-titre" value={ss ? ss.title : s.title} placeholder={ss ? 'Titre de la sous-partie' : 'Titre de la partie'}
          onChange={(e) => onSections(sections.map((x, j) => (j !== i ? x : ss
            ? { ...x, subSections: (x.subSections || []).map((y, m) => (m === k ? { ...y, title: e.target.value } : y)) }
            : { ...x, title: e.target.value })))}
          className="h-10 w-full rounded-lg border border-line bg-white px-3 text-[14px] focus:border-brand focus:outline-none" />
        <p className="mt-3 text-[12.5px] text-ink-faint">Le texte s’écrit directement sur la feuille. « Encarts » dans la barre pour une définition, un théorème, une méthode.</p>
        {ajouts(ss ? [{ quoi: 'sous-partie', label: 'Sous-partie', icon: ListPlus }, { quoi: 'partie', label: 'Partie', icon: Heading }]
          : [{ quoi: 'sous-partie', label: 'Sous-partie', icon: ListPlus }, { quoi: 'partie', label: 'Partie', icon: Heading }])}
      </div>
    );
  }

  // ── Exercice ou devoir
  const i = blocks.findIndex((b) => b.id === sel.id);
  const b = blocks[i];
  const r = repere(blocks, sel);
  if (!b || !r) return <Plan {...p} />;
  const setBloc = (nb: ExerciseBlock) => onBlocks(blocks.map((x, j) => (j === i ? nb : x)));
  const exam = type === 'exam';
  const apresBloc = [
    { quoi: 'question' as const, label: 'Question', icon: Plus },
    { quoi: 'context' as const, label: 'Texte', icon: Text },
    ...(exam ? [{ quoi: 'section' as const, label: 'Exercice', icon: Heading }] : []),
  ];

  if (b.type === 'section') {
    const somme = (() => {
      let t = 0;
      for (let j = i + 1; j < blocks.length && blocks[j].type !== 'section'; j += 1) {
        const x = blocks[j];
        if (x.type === 'question') t += x.subQuestions?.length ? x.subQuestions.reduce((a, s) => a + (Number(s.points) || 0), 0) : Number(x.points) || 0;
      }
      return t;
    })();
    return (
      <div>
        {entete(r.label, 'Partie du devoir')}
        <label className={titreChamp} htmlFor="ep-titre">Titre</label>
        <input id="ep-titre" value={texte(b.content)} placeholder="Exercice 1"
          onChange={(e) => setBloc({ ...b, content: { type: 'text', html: e.target.value } })}
          className="h-10 w-full rounded-lg border border-line bg-white px-3 text-[14px] focus:border-brand focus:outline-none" />
        <div className="mt-4">
          <p className={titreChamp}>Barème de l’exercice</p>
          <div className="flex items-center gap-2"><Bareme value={b.points} onChange={(points) => setBloc({ ...b, points })} /><span className="text-[12.5px] text-ink-faint">pts</span></div>
          {somme > 0 && <p className="mt-1.5 text-[12px] text-ink-faint">Ses questions font {pts(somme)}.{b.points && Math.abs(b.points - somme) > 1e-9 ? ' Les deux ne correspondent pas.' : ''}</p>}
        </div>
        {ajouts(apresBloc)}
      </div>
    );
  }

  if (b.type === 'context') {
    return (
      <div>
        {entete('Texte d’introduction', r.partie)}
        <p className="text-[13px] leading-relaxed text-ink-soft">Il s’écrit directement sur la feuille. Il présente les questions qui le suivent (fonction étudiée, données, figure).</p>
        {ajouts(apresBloc)}
      </div>
    );
  }

  const subs = b.subQuestions || [];
  if (sel.sub) {
    const k = subs.findIndex((s) => s.id === sel.sub);
    const sq = subs[k];
    if (!sq) return <Plan {...p} />;
    const setSq = (patch: Partial<SubQuestionBlock>) => setBloc({ ...b, subQuestions: subs.map((x, j) => (j === k ? { ...x, ...patch } : x)) });
    return (
      <div>
        {entete(r.label, r.partie)}
        <ChampsQuestion key={sq.id} selKey={sq.id} q={sq} set={setSq} levelIds={p.levelIds} chapterIds={p.chapterIds} />
        {ajouts([
          { quoi: 'sub', label: `Sous-question ${lettre(k + 1)})`, icon: CornerDownRight },
          ...apresBloc.map((a) => (a.quoi === 'question' ? { ...a, label: 'Question suivante' } : a)),
        ])}
      </div>
    );
  }

  if (subs.length) {
    return (
      <div>
        {entete(r.label, r.partie)}
        <p className="text-[13px] leading-relaxed text-ink-soft">L’énoncé commun s’écrit sur la feuille. Barème, solution et théorèmes sont dans chaque sous-question.</p>
        <ul className="mt-3 space-y-1">
          {subs.map((s, k) => (
            <li key={s.id}>
              <button type="button" onClick={() => onSelect({ id: b.id, sub: s.id }, true)}
                className="flex w-full items-baseline gap-2 rounded-lg px-2 py-1.5 text-start text-[13px] hover:bg-[#f7f6f3]">
                <span className="shrink-0 font-semibold text-ink">{lettre(k)})</span>
                <span className="min-w-0 flex-1 truncate text-ink-soft">{texte(s.content) ? <MathText text={texte(s.content)} /> : <em className="text-ink-faint">vide</em>}</span>
                <Statut q={s} />
              </button>
            </li>
          ))}
        </ul>
        {ajouts([{ quoi: 'sub', label: `Sous-question ${lettre(subs.length)})`, icon: CornerDownRight }, ...apresBloc])}
      </div>
    );
  }

  return (
    <div>
      {entete(r.label, r.partie)}
      <ChampsQuestion key={b.id} selKey={b.id} q={b} set={(patch) => setBloc({ ...b, ...patch })} levelIds={p.levelIds} chapterIds={p.chapterIds} />
      {ajouts([{ quoi: 'sub', label: 'Découper en a), b)…', icon: CornerDownRight }, ...apresBloc])}
    </div>
  );
};

/** Pastille d'une question dans le plan : barème et solution (vert : écrite ; or : manquante). */
const Statut: React.FC<{ q: { points?: number; solution?: ContentBlock } }> = ({ q }) => (
  <span className="flex shrink-0 items-center gap-1.5 text-[11.5px] text-ink-faint">
    {q.points ? <span className="fd-nums">{pts(q.points)}</span> : null}
    {filled(q.solution)
      ? <CheckCircle2 className="h-3.5 w-3.5 text-brand" aria-label="Solution écrite" />
      : <Circle className="h-3.5 w-3.5 text-gold" aria-label="Sans solution" />}
  </span>
);

// ─────────────────────────────── Plan (rien de choisi)

const Plan: React.FC<Props> = ({ type, blocks, sections, onSelect }) => {
  const resume = useMemo(() => {
    type Feuille = { points?: number; solution?: ContentBlock };
    const feuilles: Feuille[] = blocks.filter((b) => b.type === 'question').flatMap((b): Feuille[] => (b.subQuestions?.length ? b.subQuestions : [b]));
    return {
      questions: feuilles.length,
      points: feuilles.reduce((a, x) => a + (Number(x.points) || 0), 0),
      sansSolution: feuilles.filter((x) => !filled(x.solution)).length,
    };
  }, [blocks]);

  if (type === 'lesson') {
    return (
      <div>
        <p className="mb-3 text-[15px] font-semibold text-ink">Plan de la leçon</p>
        <ol className="space-y-0.5">
          {sections.map((s, i) => (
            <li key={s.id}>
              <button type="button" onClick={() => onSelect({ id: s.id }, true)} className="flex w-full gap-2 rounded-lg px-2 py-1.5 text-start text-[13.5px] hover:bg-[#f7f6f3]">
                <span className="font-semibold text-ink">{ROMAN[i] || i + 1}.</span>
                <span className="min-w-0 flex-1 truncate text-ink">{s.title || <em className="text-ink-faint">sans titre</em>}</span>
              </button>
              {(s.subSections || []).map((ss, k) => (
                <button key={ss.id} type="button" onClick={() => onSelect({ id: s.id, sub: ss.id }, true)}
                  className="flex w-full gap-2 rounded-lg py-1 pe-2 ps-7 text-start text-[13px] text-ink-soft hover:bg-[#f7f6f3]">
                  <span>{k + 1}.</span><span className="min-w-0 flex-1 truncate">{ss.title || <em className="text-ink-faint">sans titre</em>}</span>
                </button>
              ))}
            </li>
          ))}
        </ol>
        <p className="mt-4 text-[12.5px] text-ink-faint">Clique sur une partie de la feuille pour la régler ici.</p>
      </div>
    );
  }

  let q = 0;
  return (
    <div>
      <p className="text-[15px] font-semibold text-ink">Plan</p>
      <p className="mb-3 mt-0.5 text-[12.5px] text-ink-faint">
        {resume.questions} question{resume.questions > 1 ? 's' : ''}
        {resume.points ? ` · ${pts(resume.points)}` : ''}
        {resume.sansSolution ? ` · ${resume.sansSolution} sans solution` : ' · toutes ont leur solution'}
      </p>
      <ol className="space-y-0.5">
        {blocks.map((b) => {
          if (b.type === 'section') {
            q = 0;
            return (
              <li key={b.id} className="pt-2 first:pt-0">
                <button type="button" onClick={() => onSelect({ id: b.id }, true)}
                  className="flex w-full items-baseline gap-2 rounded-lg px-2 py-1.5 text-start text-[13.5px] font-semibold text-ink hover:bg-[#f7f6f3]">
                  <span className="min-w-0 flex-1 truncate">{texte(b.content) || 'Exercice'}</span>
                  {b.points ? <span className="fd-nums shrink-0 text-[11.5px] font-normal text-ink-faint">{pts(b.points)}</span> : null}
                </button>
              </li>
            );
          }
          if (b.type === 'context') {
            return (
              <li key={b.id}>
                <button type="button" onClick={() => onSelect({ id: b.id }, true)}
                  className="flex w-full gap-2 rounded-lg px-2 py-1.5 text-start text-[13px] text-ink-faint hover:bg-[#f7f6f3]">
                  <Text className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 flex-1 truncate italic">{texte(b.content) ? <MathText text={texte(b.content)} /> : 'Texte vide'}</span>
                </button>
              </li>
            );
          }
          q += 1;
          const n = q;
          const subs = b.subQuestions || [];
          return (
            <li key={b.id}>
              <button type="button" onClick={() => onSelect({ id: b.id }, true)}
                className="flex w-full items-baseline gap-2 rounded-lg px-2 py-1.5 text-start text-[13px] hover:bg-[#f7f6f3]">
                <span className="w-5 shrink-0 font-semibold text-ink">{n}.</span>
                <span className="min-w-0 flex-1 truncate text-ink-soft">{texte(b.content) ? <MathText text={texte(b.content)} /> : <em className="text-ink-faint">vide</em>}</span>
                {!subs.length && <Statut q={b} />}
              </button>
              {subs.map((s, k) => (
                <button key={s.id} type="button" onClick={() => onSelect({ id: b.id, sub: s.id }, true)}
                  className="flex w-full items-baseline gap-2 rounded-lg py-1 pe-2 ps-9 text-start text-[12.5px] hover:bg-[#f7f6f3]">
                  <span className="shrink-0 text-ink-soft">{lettre(k)})</span>
                  <span className="min-w-0 flex-1 truncate text-ink-faint">{texte(s.content) ? <MathText text={texte(s.content)} /> : <em>vide</em>}</span>
                  <Statut q={s} />
                </button>
              ))}
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-[12.5px] leading-relaxed text-ink-faint">Clique sur une question de la feuille pour régler son barème, sa difficulté, ses théorèmes et sa solution. Le « + » dans la marge ajoute à cet endroit.</p>
    </div>
  );
};

export default EditionPanel;
