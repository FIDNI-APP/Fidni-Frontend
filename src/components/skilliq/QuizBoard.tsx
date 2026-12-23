// Page de choix d'un quiz (23/12/2026, Natsu : « compliquée, surtout quand on clique sur un quiz », « beaucoup d'espace
// blanc sur les côtés »). Un seul cadre sur toute la largeur : à gauche les chapitres (toute la ligne se clique), à droite
// le chapitre choisi avec ses deux quiz et ses théorèmes. Sous 1280 px, le chapitre choisi s'ouvre sous sa ligne.
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, BookOpen, Check, ChevronDown, ChevronRight, Dumbbell, Flame, Play, RotateCcw } from 'lucide-react';
import { lessonsUrl, practiceUrl } from '@/pages/progression/links';
import { t } from '@/i18n';
import { getContents, type QuizContents } from './api';
import { ChapterGlyph } from './ChapterGlyph';
import { hasQuiz, isIdle, type BoardChapter, type BoardStage } from './levels';
import { Delta, NewBadge } from './QuizRow';
import { QUIZ_TYPE } from './quizTypes';
import { BADGE_PCT, frDate, hasReport, isApprofondi, pct, quizSize, type ActiveQuiz, type QuizType } from './types';

const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/50';
const WIDE = '(min-width: 1280px)';

function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const f = () => setWide(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  return wide;
}

/** Fin de ligne d'un chapitre : son score, ou où il en est. */
const RowState: React.FC<{ c: BoardChapter }> = ({ c }) => {
  const started = c.cours.enCours ?? c.deep.enCours;
  const taken = c.cours.taken ?? c.deep.taken;
  if (isIdle(c)) return <span className="text-[12.5px] text-ink-faint">{t('Bientôt')}</span>;
  if (started) return <span className="fd-nums text-[13px] font-semibold text-gold-strong">{t('En cours')} {started.repondues}/{started.total}</span>;
  if (taken) {
    const score = pct(taken);
    return (
      <span className="inline-flex items-center gap-1.5">
        {isApprofondi(c.deep.taken) && <span title={t('Chapitre approfondi')}><Award className="h-4 w-4 text-gold" aria-hidden /><span className="sr-only">{t('Chapitre approfondi')}</span></span>}
        <span className={`fd-nums text-[15px] font-semibold ${score >= 50 ? 'text-brand-hover' : 'text-gold-strong'}`}>{score} %</span>
      </span>
    );
  }
  return c.cours.fresh || c.deep.fresh ? <NewBadge /> : null;
};

const Row: React.FC<{ c: BoardChapter; on: boolean; wide: boolean; onPick: () => void }> = ({ c, on, wide, onPick }) => {
  const idle = isIdle(c);
  const body = (
    <>
      <span className={`flex h-10 w-12 shrink-0 items-center justify-center overflow-hidden text-[17px] ${idle ? 'text-ink-faint opacity-60' : 'text-ink'}`}>
        <ChapterGlyph name={c.name} />
      </span>
      <span className={`min-w-0 flex-1 text-[15px] leading-snug ${idle ? 'text-ink-faint' : on ? 'font-semibold text-ink' : 'font-medium text-ink'}`}>{c.name}</span>
      <RowState c={c} />
    </>
  );
  if (idle) return <div className="flex min-h-14 items-center gap-2 px-3 pe-5">{body}</div>;
  return (
    <button type="button" onClick={onPick} aria-current={wide && on ? 'true' : undefined} aria-expanded={wide ? undefined : on}
      className={`relative flex min-h-14 w-full items-center gap-2 px-3 pe-3 text-start transition-colors ${FOCUS} ${
        on ? 'bg-surface' : 'hover:bg-surface/70'}`}>
      {on && <span className="absolute inset-y-0 start-0 w-[3px] bg-brand" aria-hidden />}
      {body}
      {wide ? <ChevronRight className={`h-4 w-4 shrink-0 rtl:rotate-180 ${on ? 'text-ink' : 'text-ink-faint/50'}`} aria-hidden />
        : <ChevronDown className={`h-4 w-4 shrink-0 text-ink-faint transition-transform ${on ? 'rotate-180' : ''}`} aria-hidden />}
    </button>
  );
};

const ABOUT: Record<QuizType, string> = { cours: 'Les définitions et les théorèmes.', approfondissement: 'Des problèmes tirés des exercices et des devoirs.' };

/** Un des quiz du chapitre choisi : son état, un bouton. `solo` : seul quiz du chapitre, la carte prend toute la largeur. */
const StageCard: React.FC<{ s: BoardStage; type: QuizType; name: string; main: boolean; solo: boolean; defis: number; onStart: () => void; onView: () => void }> = ({
  s, type, name, main, solo, defis, onStart, onView,
}) => {
  const Icon = QUIZ_TYPE[type].icon;
  const label = t(QUIZ_TYPE[type].label);
  const score = s.taken ? pct(s.taken) : null;
  const action = s.enCours ? <><Play className="h-4 w-4" aria-hidden /> {t('Reprendre')}</>
    : s.taken ? <><RotateCcw className="h-4 w-4" aria-hidden /> {t('Refaire')}</>
      : <>{t('Commencer')} <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden /></>;
  return (
    <section aria-label={label} className={`flex min-w-0 flex-col rounded-xl border bg-surface p-5 ${solo ? 'sm:flex-row sm:items-center sm:gap-8' : ''} ${main ? 'border-brand' : 'border-line'}`}>
      <div className={solo ? 'sm:shrink-0' : ''}>
        <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <Icon className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden /> <span className="min-w-0">{label}</span>
          {s.fresh && !s.taken && <NewBadge />}
        </h3>
        <p className="mt-1 text-[13px] leading-snug text-ink-soft">{t(ABOUT[type])}</p>
      </div>

      <div className={`mt-4 flex flex-1 flex-col ${solo ? 'sm:mt-0' : 'min-h-[3.25rem] justify-end'}`}>
        {s.enCours ? (
          <>
            <p className="fd-nums text-[13px] font-medium text-ink">{t('Question {a} sur {n}', { a: Math.min(s.enCours.repondues + 1, s.enCours.total), n: s.enCours.total })}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
              <div className="h-full rounded-full bg-brand" style={{ width: `${100 * Math.min(1, s.enCours.repondues / Math.max(1, s.enCours.total))}%` }} />
            </div>
          </>
        ) : score !== null ? (
          <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className={`fd-nums text-[32px] font-semibold leading-none ${score >= 50 ? 'text-brand-hover' : 'text-gold-strong'}`}>{score} %</span>
            <span className="text-[12.5px] text-ink-faint">{frDate(s.taken!.completed_at)}</span>
            <Delta a={s.taken!} className="self-center" />
          </p>
        ) : (
          <p className="fd-nums flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-soft">
            {t('{n} questions', { n: quizSize(s.ready) })}
            {defis > 0 && <span className="inline-flex items-center gap-1"><Flame className="h-3.5 w-3.5 text-gold" aria-hidden /> {defis > 1 ? t('{n} défis', { n: defis }) : t('1 défi')}</span>}
          </p>
        )}
        {type === 'approfondissement' && score !== null && !s.enCours && (
          <p className={`mt-2 inline-flex items-center gap-1.5 text-[12.5px] ${score >= BADGE_PCT ? 'font-semibold text-gold-strong' : 'text-ink-faint'}`}>
            <Award className="h-4 w-4" aria-hidden /> {score >= BADGE_PCT ? t('Chapitre approfondi') : t('Badge à {n} %', { n: BADGE_PCT })}
          </p>
        )}
      </div>

      <div className={`mt-4 flex flex-wrap gap-2 ${solo ? 'sm:mt-0 sm:flex-col' : ''}`}>
        {(s.ready > 0 || s.enCours) && (
          <button type="button" onClick={onStart} aria-label={`${label}, ${name}`}
            className={`${main ? 'fd-btn-primary' : 'fd-btn-ghost'} min-h-11 flex-1 justify-center whitespace-nowrap px-4 !text-[14px] !font-semibold`}>{action}</button>
        )}
        {s.taken && !s.enCours && (
          <button type="button" onClick={onView} className={`min-h-11 flex-1 whitespace-nowrap rounded-[10px] px-3 text-[14px] font-medium text-ink-soft transition-colors hover:bg-paper hover:text-ink ${FOCUS}`}>{t('Ma correction')}</button>
        )}
      </div>
    </section>
  );
};

/** Les théorèmes du quiz du chapitre : avant le quiz, ce qui l'attend ; après, ce qu'il a réussi et ce qui est à revoir. */
const Theorems: React.FC<{ c: BoardChapter; names: string[] }> = ({ c, names }) => {
  const [all, setAll] = useState(false);
  const taken = c.cours.taken ?? c.deep.taken;
  const report = taken && hasReport(taken.par_theoreme) ? taken.par_theoreme : null;
  const scores = new Map((report?.theoremes ?? []).map((x) => [x.name, x]));
  const list = [...new Set([...(report?.theoremes ?? []).map((x) => x.name), ...names])];
  if (!list.length) return null;
  const MAX = 8;
  const shown = all ? list : list.slice(0, MAX);
  return (
    <section aria-label={t('Théorèmes')} className="mt-7">
      <h3 className="text-[14px] font-semibold text-ink">{report ? t('Mes théorèmes') : t('Dans ce quiz')}</h3>
      <ul className="mt-2 grid gap-x-8 sm:grid-cols-2">
        {shown.map((name) => {
          const s = scores.get(name);
          const ok = !!s && s.justes === s.total;
          return (
            <li key={name} className="flex min-h-10 items-center gap-2.5 border-b border-line py-2 text-[13.5px] leading-snug">
              <span className="min-w-0 flex-1 text-ink-soft">{name}</span>
              {s && (ok ? <Check className="h-4 w-4 shrink-0 text-brand-hover" aria-label={t('Réussi')} />
                : <span className="fd-nums shrink-0 text-[13px] font-semibold text-gold-strong">{s.justes}/{s.total}</span>)}
            </li>
          );
        })}
      </ul>
      {list.length > MAX && (
        <button type="button" onClick={() => setAll((v) => !v)} className={`mt-2 min-h-10 rounded-lg text-[13px] font-medium text-ink-soft hover:text-ink ${FOCUS}`}>
          {all ? t('Voir moins') : t('Voir les {n} théorèmes', { n: list.length })}
        </button>
      )}
    </section>
  );
};

const Panel: React.FC<{
  c: BoardChapter; type: QuizType | null; contents: QuizContents | null; compact: boolean;
  onStart: (q: ActiveQuiz, again: boolean) => void; onView: (q: ActiveQuiz) => void;
}> = ({ c, type, contents, compact, onStart, onView }) => {
  const stages = ([['cours', c.cours], ['approfondissement', c.deep]] as [QuizType, BoardStage][]).filter(([, s]) => hasQuiz(s));
  // Un seul bouton plein : le passage commencé, sinon le quiz conseillé, sinon le premier jamais fait, sinon aucun.
  const main = stages.find(([, s]) => s.enCours)?.[0] ?? stages.find(([k, s]) => k === type && s.ready > 0)?.[0]
    ?? stages.find(([, s]) => !s.taken)?.[0] ?? null;
  const info = (k: QuizType) => contents?.[k]?.[String(c.id)];
  return (
    <div className={compact ? 'border-b border-line bg-surface px-4 pb-6 pt-4 sm:px-6' : ''}>
      {!compact && (
        <header className="fd-quadrille flex items-center gap-6 border-b border-line px-8 py-7">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-ink-faint">{[c.n ? t('Chapitre {n}', { n: c.n }) : null, c.theme].filter(Boolean).join(' · ')}</p>
            <h2 className="fd-display mt-1 text-balance text-[30px] leading-[1.15] text-ink">{c.name}</h2>
          </div>
          <ChapterGlyph name={c.name} className="shrink-0 text-[52px] leading-none text-ink" />
        </header>
      )}
      <div className={compact ? '' : 'px-8 py-7'}>
        <div className={`grid gap-4 ${stages.length > 1 ? 'sm:grid-cols-2' : ''}`}>
          {stages.map(([k, s]) => (
            <StageCard key={k} s={s} type={k} name={c.name} main={k === main} solo={stages.length === 1} defis={info(k)?.defis ?? 0}
              onStart={() => onStart(s.quiz, !!s.taken && !s.enCours)} onView={() => onView(s.quiz)} />
          ))}
        </div>
        <Theorems key={c.id} c={c} names={info('cours')?.theoremes ?? info('approfondissement')?.theoremes ?? []} />
        <p className="mt-6 flex flex-wrap gap-x-6 gap-y-1 text-[13.5px]">
          <Link to={lessonsUrl(c.hub_url, c.id)} className="inline-flex min-h-10 items-center gap-1.5 font-medium text-ink-soft hover:text-brand-hover"><BookOpen className="h-4 w-4" aria-hidden /> {t('Le cours')}</Link>
          <Link to={practiceUrl(c.hub_url, c.id)} className="inline-flex min-h-10 items-center gap-1.5 font-medium text-ink-soft hover:text-brand-hover"><Dumbbell className="h-4 w-4" aria-hidden /> {t('Les exercices')}</Link>
        </p>
      </div>
    </div>
  );
};

export const QuizBoard: React.FC<{
  board: BoardChapter[];
  levelId: number | null;
  levelName: string;
  /** Chapitre ouvert d'emblée, et lequel de ses deux quiz est conseillé. */
  first: { id: number; type: QuizType } | null;
  /** `again` : déjà passé et pas de passage commencé (nouveau tirage). */
  onStart: (q: ActiveQuiz, again: boolean) => void;
  onView: (q: ActiveQuiz) => void;
}> = ({ board, levelId, levelName, first, onStart, onView }) => {
  const wide = useWide();
  // undefined : rien choisi, le quiz conseillé est ouvert (il peut changer pendant le chargement) ; null : refermé.
  const [picked, setPicked] = useState<number | null | undefined>(undefined);
  const [contents, setContents] = useState<QuizContents | null>(null);
  useEffect(() => {
    let alive = true;
    getContents(levelId).then((x) => { if (alive) setContents(x); }).catch(() => {});
    return () => { alive = false; };
  }, [levelId]);

  // Ordinateur : il y a toujours un chapitre ouvert ; téléphone : l'élève peut le refermer.
  const current = board.find((c) => c.id === (picked === undefined ? first?.id : picked)) ?? (wide ? board.find((c) => c.id === first?.id) ?? board.find((c) => !isIdle(c)) : undefined);
  const { done, total } = useMemo(() => {
    const cours = board.filter((c) => c.cours.ready > 0);
    return { done: cours.filter((c) => c.cours.taken).length, total: cours.length };
  }, [board]);
  const panel = (c: BoardChapter, compact: boolean) => (
    <Panel key={c.id} c={c} type={first?.id === c.id ? first.type : null} contents={contents} compact={compact} onStart={onStart} onView={onView} />
  );

  return (
    <div data-tour="skilliq-niveaux" className="overflow-clip rounded-2xl border border-line bg-surface xl:grid xl:grid-cols-[minmax(22rem,5fr)_8fr]">
      <div className="bg-paper xl:border-e xl:border-line">
        <div className="flex items-center gap-4 border-b border-line px-5 py-4">
          <h2 className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">{levelName}</h2>
          {total > 0 && (
            <p className="fd-nums flex shrink-0 items-center gap-2.5 text-[13px] text-ink-soft">
              <span className="h-1.5 w-20 overflow-hidden rounded-full bg-line" aria-hidden>
                <span className="block h-full rounded-full bg-brand" style={{ width: `${(100 * done) / total}%` }} />
              </span>
              {t('{a} sur {n} faits', { a: done, n: total })}
            </p>
          )}
        </div>
        <ol className="divide-y divide-line">
          {board.map((c) => (
            <li key={c.id}>
              <Row c={c} on={current?.id === c.id} wide={wide} onPick={() => setPicked(!wide && current?.id === c.id ? null : c.id)} />
              {!wide && current?.id === c.id && !isIdle(c) && panel(c, true)}
            </li>
          ))}
        </ol>
      </div>
      {wide && current && <div className="min-w-0"><div className="sticky top-16">{panel(current, false)}</div></div>}
    </div>
  );
};
