// Récapitulatif d'un quiz (refait le 23/12/2026, sur toute la largeur). Un seul cadre : à gauche le score, la suite à
// donner et les théorèmes ; à droite les questions, une à la fois, choisies par leur numéro (à revoir d'abord). Cliquer
// un théorème ne garde que ses questions. Sur téléphone : le score, les questions, puis les théorèmes.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Award, BookOpen, Check, ChevronLeft, ChevronRight, Dumbbell, Flame, Minus, Mountain, RotateCcw, X } from 'lucide-react';
import { lessonsUrl, practiceUrl } from '@/pages/progression/links';
import { ChapterGlyph } from './ChapterGlyph';
import { Delta, ExplanationBox } from './QuizRow';
import { QUIZ_TYPE } from './quizTypes';
import { t } from '@/i18n';
import { MathText } from './MathText';
import {
  BADGE_PCT, answered, frDate, goodAnswers, hasReport, pct, picked, typeOf,
  type ActiveQuiz, type CorrectionItem, type QuizQuestion, type SkillAssessment, type TheoremReport,
} from './types';

const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/50';

/** Durée lisible : « 45 s », « 8 min ». */
const duree = (s: number) => (s < 60 ? t('{n} s', { n: Math.max(1, Math.round(s)) }) : t('{n} min', { n: Math.round(s / 60) }));

type Item = CorrectionItem & { n: number; question: string; options: string[] };

/** Un théorème du récapitulatif (items vide pour un passage sans correction gardée). */
type Group = { name: string; justes: number; total: number; items: Item[] };

/** Questions rangées par théorème (une question à plusieurs théorèmes compte dans chacun), les moins réussis d'abord ;
 *  sans correction gardée, le bilan du passage. */
function byTheorem(items: Item[], report: TheoremReport | null): Group[] {
  const groups = new Map<string, Group>();
  if (!items.length) (report?.theoremes ?? []).forEach((x) => groups.set(x.name, { name: x.name, justes: x.justes, total: x.total, items: [] }));
  for (const c of items) {
    for (const name of c.theoremes ?? []) {
      const g = groups.get(name) ?? { name, justes: 0, total: 0, items: [] };
      g.items.push(c);
      g.total += 1;
      g.justes += c.is_correct ? 1 : 0;
      groups.set(name, g);
    }
  }
  return [...groups.values()].sort((a, b) => a.justes / a.total - b.justes / b.total || b.total - a.total || a.name.localeCompare(b.name, 'fr'));
}

/** Anneau du score : vert à partir de 50 %, or en dessous (jamais rouge : ce n'est pas une faute). */
const Ring: React.FC<{ value: number }> = ({ value }) => {
  const r = 58, c = 2 * Math.PI * r;
  return (
    <div className="relative h-[136px] w-[136px] shrink-0">
      <svg viewBox="0 0 136 136" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="68" cy="68" r={r} fill="none" strokeWidth="9" className="stroke-line" />
        {value > 0 && <circle cx="68" cy="68" r={r} fill="none" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(c * value) / 100} ${c}`}
          className={value >= 50 ? 'stroke-brand' : 'stroke-gold'} />}
      </svg>
      <p className="fd-nums absolute inset-0 flex items-center justify-center text-[34px] font-semibold tracking-tight text-ink">
        <span className="sr-only">{t('Score')} </span>{value}<span className="ms-0.5 text-[18px] font-medium text-ink-soft">%</span>
      </p>
    </div>
  );
};

/** Une question corrigée : l'énoncé, les réponses, l'explication. */
const Question: React.FC<{ c: Item }> = ({ c }) => {
  const skipped = !answered(c);
  const goods = goodAnswers(c);
  const mines = picked(c.your_answer);
  const multi = goods.length > 1;
  return (
    <article aria-label={t('Question {n}', { n: c.n })}>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
        <span className={`inline-flex items-center gap-1 font-semibold ${c.is_correct ? 'text-brand-hover' : skipped ? 'text-ink-soft' : 'text-gold-strong'}`}>
          {c.is_correct ? <Check className="h-4 w-4" aria-hidden /> : skipped ? <Minus className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}
          {t('Question {n}', { n: c.n })} · {c.is_correct ? t('juste') : skipped ? t('sans réponse') : t('fausse')}
        </span>
        {c.defi && <span className="inline-flex items-center gap-1 font-medium text-ink-soft"><Flame className="h-3.5 w-3.5 text-gold" aria-hidden /> {t('Défi')}</span>}
        {multi && <span className="text-ink-faint">{t('{n} bonnes réponses', { n: goods.length })}</span>}
      </p>
      <p className="mt-3 text-[17px] leading-relaxed text-ink"><MathText text={c.question} /></p>
      <ul className="mt-5 divide-y divide-line overflow-hidden rounded-xl border border-line">
        {c.options.map((opt, i) => {
          const good = goods.includes(i);
          const mine = mines.includes(i);
          return (
            <li key={i} className={`flex min-h-[52px] items-center gap-3 px-4 py-2.5 text-[15.5px] ${good ? 'bg-brand-soft' : mine ? 'bg-gold-soft' : 'bg-surface'}`}>
              <span className={`w-5 shrink-0 text-[13px] font-semibold ${good ? 'text-brand-hover' : mine ? 'text-gold-strong' : 'text-ink-faint'}`} aria-hidden>{String.fromCharCode(65 + i)}</span>
              <MathText text={opt} className={`min-w-0 flex-1 leading-relaxed ${good || mine ? 'text-ink' : 'text-ink-soft'}`} />
              {mine ? <span className="shrink-0 text-[12.5px] font-medium text-ink-soft max-sm:sr-only">{t('ta réponse')}</span>
                : multi && good && !skipped && <span className="shrink-0 text-[12.5px] font-medium text-ink-soft">{t('oubliée')}</span>}
              {good ? <Check className="h-[18px] w-[18px] shrink-0 text-brand-hover" aria-label={t('Bonne réponse')} />
                : mine && <X className="h-[18px] w-[18px] shrink-0 text-gold-strong" aria-label={t('Mauvaise réponse')} />}
            </li>
          );
        })}
      </ul>
      <ExplanationBox text={c.explanation} theoremes={c.theoremes} className="mt-6" />
    </article>
  );
};

/** Les questions, une à la fois : les numéros en haut, « Suivante » en bas. */
const Review: React.FC<{ items: Item[]; theorem: string | null; onAllTheorems: () => void }> = ({ items, theorem, onAllTheorems }) => {
  const missed = items.filter((c) => !c.is_correct);
  const [onlyMissed, setOnlyMissed] = useState(missed.length > 0);
  const [id, setId] = useState<number | null>(null);
  const list = theorem ? items.filter((c) => c.theoremes?.includes(theorem)) : onlyMissed ? missed : items;
  const at = Math.max(0, list.findIndex((c) => c.id === id));
  const c = list[at];
  // Un théorème choisi : on commence par ce qu'il y a à revoir.
  useEffect(() => { if (theorem) setId(list.find((x) => !x.is_correct)?.id ?? null); }, [theorem]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = (d: number) => setId(list[at + d].id);
  const tab = (on: boolean) => `min-h-11 border-b-2 text-[14px] font-semibold transition-colors ${on ? 'border-brand text-ink' : 'border-transparent text-ink-soft hover:text-ink'} ${FOCUS}`;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-6 border-b border-line px-5 pt-1.5 sm:px-8">
        {theorem ? (
          <p className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-[14px]">
            <span className="min-w-0 truncate font-semibold text-ink">{theorem}</span>
            <button type="button" onClick={onAllTheorems} className={`shrink-0 rounded-lg text-[13px] font-medium text-ink-soft hover:text-ink ${FOCUS}`}>{t('Toutes les questions')}</button>
          </p>
        ) : (
          <>
            {missed.length > 0 && <button type="button" aria-pressed={onlyMissed} onClick={() => setOnlyMissed(true)} className={tab(onlyMissed)}>{t('À revoir')} <span className="fd-nums font-normal">{missed.length}</span></button>}
            <button type="button" aria-pressed={!onlyMissed} onClick={() => setOnlyMissed(false)} className={tab(!onlyMissed)}>{t('Toutes les questions')} <span className="fd-nums font-normal">{items.length}</span></button>
          </>
        )}
      </div>
      <div className="px-5 py-5 sm:px-8 sm:py-6">
        <div role="group" aria-label={t('Questions')} className="flex flex-wrap gap-1.5">
          {list.map((x) => (
            <button key={x.id} type="button" onClick={() => setId(x.id)} aria-current={x.id === c.id ? 'true' : undefined}
              aria-label={t(x.is_correct ? 'Question {n}, juste' : 'Question {n}, fausse', { n: x.n })}
              className={`fd-nums inline-flex h-10 min-w-10 items-center justify-center rounded-lg border px-2 text-[13.5px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 ${
                x.id === c.id ? 'border-ink bg-ink text-paper' : x.is_correct ? 'border-brand-line bg-brand-soft text-brand-hover hover:border-brand' : 'border-gold-line bg-gold-soft text-gold-strong hover:border-gold'}`}>
              {x.n}
            </button>
          ))}
        </div>
        <div className="mt-7"><Question key={c.id} c={c} /></div>
        {list.length > 1 && (
          <div className="mt-7 flex items-center justify-between gap-3 border-t border-line pt-5">
            <button type="button" onClick={() => step(-1)} disabled={at === 0} className="fd-btn-ghost min-h-11 !text-[14px] disabled:opacity-40"><ChevronLeft className="h-4 w-4" aria-hidden /> {t('Précédente')}</button>
            <span className="fd-nums text-[13px] text-ink-faint">{at + 1} / {list.length}</span>
            <button type="button" onClick={() => step(1)} disabled={at === list.length - 1} className="fd-btn-ghost min-h-11 !text-[14px] disabled:opacity-40">{t('Suivante')} <ChevronRight className="h-4 w-4" aria-hidden /></button>
          </div>
        )}
      </div>
    </div>
  );
};

/** Un théorème : son nom, une case par question (pleine = juste), et ses questions au clic. */
const TheoremRow: React.FC<{ g: Group; on: boolean; onPick: () => void }> = ({ g, on, onPick }) => {
  const ok = g.justes === g.total;
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className={`block text-[14px] leading-snug ${on ? 'font-semibold text-ink' : 'text-ink'}`}>{g.name}</span>
        <span className="mt-1.5 flex max-w-[11rem] gap-1" aria-hidden>
          {Array.from({ length: g.total }, (_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i < g.justes ? 'bg-brand' : 'bg-gold/40'}`} />)}
        </span>
      </span>
      <span className={`fd-nums shrink-0 text-[14px] font-semibold ${ok ? 'text-brand-hover' : 'text-gold-strong'}`}>{g.justes}/{g.total}</span>
    </>
  );
  const box = 'relative flex w-full items-center gap-4 px-5 py-3 text-start sm:px-7';
  return (
    <li>
      {g.items.length ? (
        <button type="button" onClick={onPick} aria-pressed={on} className={`${box} transition-colors ${FOCUS} ${on ? 'bg-surface' : 'hover:bg-surface/70'}`}>
          {on && <span className="absolute inset-y-0 start-0 w-[3px] bg-brand" aria-hidden />}
          {body}
        </button>
      ) : <div className={box}>{body}</div>}
    </li>
  );
};

export const QuizResult: React.FC<{
  quiz: ActiveQuiz;
  result: SkillAssessment;
  /** Questions servies (fin d'un passage) ; vide pour le dernier résultat (la correction porte ses énoncés). */
  questions: QuizQuestion[];
  retour: string | null;
  /** Dernier résultat rouvert depuis la liste (et non la fin d'un passage). */
  dernier?: boolean;
  onRedo: () => void;
  onBack: () => void;
  /** Lancer l'approfondissement du chapitre (quiz du cours terminé, approfondissement prêt). */
  onDeep?: () => void;
}> = ({ quiz, result, questions, retour, dernier = false, onRedo, onBack, onDeep }) => {
  const [theorem, setTheorem] = useState<string | null>(null);
  const reviewRef = useRef<HTMLDivElement>(null);
  const score = pct(result);
  const type = typeOf(quiz);
  const deep = type === 'approfondissement';
  const TypeIcon = QUIZ_TYPE[type].icon;
  // Après un bon quiz du cours, l'approfondissement devient la suite logique (pas depuis un plan de DS).
  const goDeeper = !deep && !!onDeep && score >= 50 && !retour;
  const hub = result.hub_url ?? quiz.hub_url;
  // Correction dans l'ordre servi ; énoncé et réponses figés quand le serveur les donne, sinon ceux du quiz.
  const items = useMemo<Item[]>(() => {
    const byId = new Map(questions.map((q) => [q.id, q]));
    return (result.correction ?? []).flatMap((c, i) => {
      const q = byId.get(c.id);
      const question = c.question ?? q?.question;
      const options = c.options ?? q?.options;
      return question && options ? [{ ...c, n: i + 1, question, options }] : [];
    });
  }, [result, questions]);
  const right = items.filter((c) => c.is_correct).length;
  const defis = items.filter((c) => c.defi);
  // Le pourcentage compte un peu plus les questions difficiles : on le dit quand il s'écarte du simple compte.
  const weighted = items.length > 0 && Math.round((right / items.length) * 100) !== score;
  const report = hasReport(result.par_theoreme) ? result.par_theoreme : null;
  const groups = useMemo(() => byTheorem(items, report), [items, report]);

  const pickTheorem = (name: string) => {
    setTheorem((now) => (now === name ? null : name));
    if (window.innerWidth < 1280) reviewRef.current?.scrollIntoView({ block: 'start' });
  };

  const big = 'min-h-11 w-full justify-center !text-[14px] !font-semibold';
  const redo = (primary: boolean) => (
    <button type="button" onClick={onRedo} className={`${primary ? 'fd-btn-primary' : 'fd-btn-ghost'} ${big}`}><RotateCcw className="h-4 w-4" aria-hidden /> {t('Refaire le quiz')}</button>
  );
  const main = dernier ? redo(true) : retour ? (
    <Link to={retour} className={`fd-btn-primary ${big}`}><ArrowLeft className="h-4 w-4" aria-hidden /> {t('Retour à mon DS')}</Link>
  ) : goDeeper ? (
    <button type="button" onClick={onDeep} className={`fd-btn-primary ${big}`}><Mountain className="h-4 w-4" aria-hidden /> {t('Passer à l’approfondissement')}</button>
  ) : (
    <Link to={practiceUrl(hub, quiz.id)} className={`fd-btn-primary ${big}`}><Dumbbell className="h-4 w-4" aria-hidden /> {t('S’entraîner sur ce chapitre')} <ArrowRight className="h-4 w-4" aria-hidden /></Link>
  );
  const link = 'inline-flex min-h-10 items-center gap-1.5 font-medium text-ink-soft hover:text-brand-hover';

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <button type="button" onClick={onBack}
        className="-ms-1 inline-flex min-h-10 items-center gap-1 self-start rounded-lg px-1 pe-2 text-[13px] font-medium text-ink-faint transition-colors hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40">
        <ChevronLeft className="h-4 w-4" aria-hidden /> {t('Quiz par chapitre')}
      </button>

      <div className="overflow-clip rounded-2xl border border-line bg-surface xl:grid xl:grid-cols-[minmax(22rem,5fr)_8fr] xl:grid-rows-[auto_1fr]">
        <section aria-labelledby="quiz-result-title" className="bg-paper xl:border-e xl:border-line">
          <header className="fd-quadrille flex items-center gap-4 border-b border-line px-5 py-5 sm:px-7 sm:py-6">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-ink-soft">
                <TypeIcon className="h-4 w-4 text-ink-faint" aria-hidden /> {t(QUIZ_TYPE[type].label)}{dernier && <span>· {frDate(result.completed_at)}</span>}
              </p>
              <h1 id="quiz-result-title" className="fd-display mt-1 text-balance text-[24px] leading-tight text-ink">{quiz.name}</h1>
            </div>
            <ChapterGlyph name={quiz.name} className="shrink-0 text-[34px] leading-none text-ink" />
          </header>
          <div className="px-5 py-6 sm:px-7">
            <div className="flex items-center gap-6">
              <Ring value={score} />
              <div className="flex min-w-0 flex-col items-start gap-1.5 text-[13.5px] text-ink-soft">
                {items.length > 0 && <p className="fd-nums"><b className="text-[17px] font-semibold text-ink">{right}</b> {t(right > 1 ? 'justes sur {n}' : 'juste sur {n}', { n: items.length })}</p>}
                {defis.length > 0 && <p className="fd-nums inline-flex items-center gap-1.5"><Flame className="h-4 w-4 text-gold" aria-hidden /> {t('Défis : {a}/{n}', { a: defis.filter((c) => c.is_correct).length, n: defis.length })}</p>}
                {!!result.time_spent && <p className="fd-nums">{duree(result.time_spent)}</p>}
                <Delta a={result} />
                {deep && <p className={`inline-flex items-center gap-1.5 ${score >= BADGE_PCT ? 'font-semibold text-gold-strong' : ''}`}><Award className="h-4 w-4" aria-hidden /> {score >= BADGE_PCT ? t('Chapitre approfondi') : t('Badge à {n} %', { n: BADGE_PCT })}</p>}
              </div>
            </div>
            {weighted && <p className="mt-3 text-[12.5px] text-ink-faint">{t('Les questions difficiles comptent plus.')}</p>}
            <div className="mt-6 flex flex-col gap-2 sm:flex-row xl:flex-col 2xl:flex-row">{main}{!dernier && redo(false)}</div>
            <p className="mt-3 flex flex-wrap gap-x-6 text-[13.5px]">
              <Link to={lessonsUrl(hub, quiz.id)} className={link}><BookOpen className="h-4 w-4" aria-hidden /> {t('Le cours')}</Link>
              {(dernier || retour || goDeeper) && <Link to={practiceUrl(hub, quiz.id)} className={link}><Dumbbell className="h-4 w-4" aria-hidden /> {t('Les exercices')}</Link>}
            </p>
          </div>
        </section>

        <div ref={reviewRef} className="min-w-0 scroll-mt-20 border-t border-line xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:border-t-0">
          {items.length > 0 ? <Review items={items} theorem={theorem} onAllTheorems={() => setTheorem(null)} /> : (
            <p className="px-5 py-10 text-[14px] text-ink-soft sm:px-8">{t('La correction de ce passage n’a pas été gardée. Refais le quiz pour la voir.')}</p>
          )}
        </div>

        {groups.length > 0 && (
          <section aria-labelledby="quiz-theoremes" className="border-t border-line bg-paper pb-4 xl:border-e">
            <h2 id="quiz-theoremes" className="px-5 pb-1 pt-5 text-[14px] font-semibold text-ink sm:px-7">{t('Par théorème')}</h2>
            <ul>{groups.map((g) => <TheoremRow key={g.name} g={g} on={theorem === g.name} onPick={() => pickTheorem(g.name)} />)}</ul>
          </section>
        )}
      </div>
    </div>
  );
};
