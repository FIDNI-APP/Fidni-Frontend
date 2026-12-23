// src/components/profile/SkillIQSection.tsx — Quiz par chapitre (/skill-iq), refait le 23/12/2026 sur toute la largeur.
// Trois écrans : choisir (QuizBoard : les chapitres à gauche, le chapitre choisi à droite), passer (QuizRunner, plein
// écran), récapitulatif (QuizResult). Le niveau de l'élève est ouvert d'abord ; les autres sont dans la barre du haut.
// Un quiz = (chapitre, niveau, type) : jamais les questions d'un autre niveau ; deux types, le cours et l'approfondissement.
// Lien profond : /skill-iq?chapitre=<id>[&niveau=<id>][&type=approfondissement][&retour=/revisions/ds/12] lance le quiz, ou
// dit qu'il n'est pas encore prêt ; `retour` donne « Retour à mon DS » après le résultat ; `&resultat=1` rouvre le dernier
// résultat. Un quiz commencé se reprend (gardé sur le serveur) ; aucun quiz au niveau de l'élève : ComingSoon.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Brain, Dumbbell, Hourglass, RotateCcw, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useOpenSignup } from '@/components/auth/SignupPrompt';
import { Page, PageHeader, EmptyState } from '@/components/space/Page';
import { exercisesHome } from '@/components/layout/nav';
import { profileLevel } from '@/lib/api/hubApi';
import { trackAction } from '@/lib/usage';
import { practiceUrl } from '@/pages/progression/links';
import type { User } from '@/types';
import { findChapter, getEnCours, getLastResult, getQuiz, getTaxonomy, type TaxonomyLevel } from '@/components/skilliq/api';
import { ComingSoon } from '@/components/skilliq/ComingSoon';
import { SEO } from '@/components/layout/SEO';
import { levelsWithQuizzes, otherBoard, ownBoard, suggested } from '@/components/skilliq/levels';
import { QuizBoard } from '@/components/skilliq/QuizBoard';
import { QuizResult } from '@/components/skilliq/QuizResult';
import { QuizRunner, RunnerSkeleton } from '@/components/skilliq/QuizRunner';
import { useQuizChapters } from '@/components/skilliq/useQuizChapters';
import { quizDecouvert, quizDejaDecouvert } from '@/components/skilliq/annonce';
import { t } from '@/i18n';
import {
  quizKey, safeReturn, takenOn, typeOf, type ActiveQuiz, type CorrectionItem, type QuizEnCours,
  type QuizQuestion, type QuizType, type SkillAssessment,
} from '@/components/skilliq/types';

/** « type » d'un lien (?type=approfondissement, notification d'un approfondissement), sinon le quiz du cours. */
const typeParam = (v: string | null): QuizType => (v === 'approfondissement' ? 'approfondissement' : 'cours');

/** Page sur /skill-iq ; simple colonne quand le composant est affiché dans le profil (?tab=skilliq). */
const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  if (!pathname.startsWith('/skill-iq')) return <div className="flex flex-col">{children}</div>;
  return <Page width="max">{children}</Page>;
};

const Header: React.FC<{ actions?: React.ReactNode }> = ({ actions }) => (
  <div data-tour="skilliq-hero">
    <PageHeader title={t('Quiz par chapitre')} actions={actions} />
  </div>
);

/** Squelette des deux pages : le cadre à deux colonnes. */
const PageSkeleton: React.FC = () => (
  <div role="status" aria-label={t('Chargement')} className="animate-pulse overflow-hidden rounded-2xl border border-line bg-surface motion-reduce:animate-none xl:grid xl:grid-cols-[minmax(22rem,5fr)_8fr]">
    <div className="bg-paper xl:border-e xl:border-line">
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
        <div key={i} className="flex h-14 items-center gap-4 border-b border-line px-5">
          <div className="h-6 w-8 shrink-0 rounded bg-line/70" />
          <div className="h-4 rounded bg-line/70" style={{ width: `${8 + ((i * 5) % 9)}rem` }} />
        </div>
      ))}
    </div>
    <div className="hidden p-8 xl:block">
      <div className="h-8 w-1/2 rounded bg-line/70" />
      <div className="mt-10 grid grid-cols-2 gap-4"><div className="h-48 rounded-xl border border-line" /><div className="h-48 rounded-xl border border-line" /></div>
    </div>
  </div>
);

/** Arrivée par un lien vers le quiz d'un chapitre qui n'en a pas encore. */
const MissingBanner: React.FC<{ chapter: { id: number; name: string | null; hub_url: string | null }; retour: string | null; onClose: () => void }> = ({
  chapter, retour, onClose,
}) => (
  <div role="status" className="relative mb-6 flex flex-col gap-3 rounded-2xl bg-gold-soft p-4 pe-12 ring-1 ring-gold-line sm:flex-row sm:items-center sm:gap-4 sm:p-5 sm:pe-14">
    <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-gold-strong ring-1 ring-gold-line sm:flex" aria-hidden>
      <Hourglass className="h-5 w-5" />
    </span>
    <div className="min-w-0 flex-1">
      <p className="text-[14.5px] font-semibold leading-snug text-ink">
        {chapter.name ? <>{t('Pas encore de quiz pour « {name} ».', { name: chapter.name })}</> : t('Pas encore de quiz pour ce chapitre.')}
      </p>
    </div>
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <Link to={practiceUrl(chapter.hub_url, chapter.id)} className="fd-btn-primary min-h-11 justify-center sm:min-h-10">
        <Dumbbell className="h-4 w-4" aria-hidden /> {t('S’entraîner sur ce chapitre')}
      </Link>
      {retour && (
        <Link to={retour} className="fd-btn-ghost min-h-11 justify-center text-[13px] sm:min-h-10">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {t('Retour à mon DS')}
        </Link>
      )}
    </div>
    <button type="button" onClick={onClose} aria-label={t('Fermer')}
      className="absolute end-2 top-2 inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-faint transition-colors hover:bg-white/70 hover:text-ink sm:top-1/2 sm:-translate-y-1/2">
      <X className="h-4 w-4" />
    </button>
  </div>
);

const QuizPage: React.FC<{ user: User; onRetry: () => void }> = ({ user, onRetry }) => {
  const isTeacher = user.profile?.user_type === 'teacher';
  const data = useQuizChapters(user.username, isTeacher, user.id);
  const [searchParams, setSearchParams] = useSearchParams();
  // Arrivée depuis un lien (?chapitre=, ?retour=) : gardée ici, puis l'adresse est nettoyée.
  const [wanted, setWanted] = useState<number | null>(() => Number(searchParams.get('chapitre')) || null);
  const [wantedLevel, setWantedLevel] = useState<number | null>(() => Number(searchParams.get('niveau')) || null);
  const [wantedType, setWantedType] = useState<QuizType>(() => typeParam(searchParams.get('type')));
  const [retour, setRetour] = useState(() => safeReturn(searchParams.get('retour')));
  const [missing, setMissing] = useState<{ id: number; name: string | null; hub_url: string | null } | null>(null);
  const [active, setActive] = useState<ActiveQuiz | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [seconds, setSeconds] = useState(600);
  const [left, setLeft] = useState(600);
  const [initial, setInitial] = useState<CorrectionItem[]>([]);
  const [result, setResult] = useState<SkillAssessment | null>(null);
  // Dernier résultat rouvert depuis la liste (et non la fin d'un passage) ; null : chargement ou échec.
  const [dernier, setDernier] = useState<'charge' | 'ok' | 'echec' | null>(null);
  const [wantedResult, setWantedResult] = useState(() => searchParams.get('resultat') === '1');
  const [enCours, setEnCours] = useState<Record<string, QuizEnCours>>({});
  const refreshEnCours = () => {
    getEnCours().then((rows) => setEnCours(Object.fromEntries(rows.map((r) => [quizKey(r.niveau, r.chapitre, typeOf(r)), r])))).catch(() => {});
  };
  useEffect(refreshEnCours, []);
  // Page découverte : plus de « Nouveau » dans le menu ni sur l'accueil (skilliq/annonce.ts).
  useEffect(() => { if (!quizDejaDecouvert()) { trackAction('quiz-decouvert'); quizDecouvert(); } }, []);
  const request = useRef(0);
  // Barre de niveaux : null = mon niveau (par défaut), sinon un autre niveau choisi par l'élève.
  const [view, setView] = useState<number | null>(null);
  const [taxonomy, setTaxonomy] = useState<TaxonomyLevel[] | null>(null);
  useEffect(() => {
    let alive = true;
    getTaxonomy().then((t) => { if (alive) setTaxonomy(t); }).catch(() => { if (alive) setTaxonomy([]); });
    return () => { alive = false; };
  }, []);
  const levels = useMemo(() => levelsWithQuizzes(taxonomy ?? [], data.availableAll, data.deepAll, data.level?.id ?? null),
    [taxonomy, data.availableAll, data.deepAll, data.level?.id]);

  useEffect(() => {
    if (!searchParams.has('chapitre') && !searchParams.has('retour')) return;
    const id = Number(searchParams.get('chapitre')) || null;
    if (id) setWanted(id);
    setWantedLevel(Number(searchParams.get('niveau')) || null);
    setWantedType(typeParam(searchParams.get('type')));
    if (searchParams.has('retour')) setRetour(safeReturn(searchParams.get('retour')));
    setWantedResult(searchParams.get('resultat') === '1');
    setSearchParams((p) => {
      const next = new URLSearchParams(p);
      ['chapitre', 'niveau', 'type', 'retour', 'resultat'].forEach((k) => next.delete(k));
      return next;
    }, { replace: true });
  }, [searchParams, setSearchParams]);

  /** Lance le quiz : reprend le passage commencé s'il y en a un, sinon un nouveau tirage (`nouveau` : toujours). */
  const start = (q: ActiveQuiz, nouveau = false) => {
    const id = ++request.current;
    setActive(q);
    setResult(null);
    setDernier(null);
    setQuestions(null);
    setMissing(null);
    window.scrollTo({ top: 0 });
    getQuiz(q, nouveau)
      .then((r) => {
        if (request.current !== id) return;
        if (r.reprise) trackAction('quiz-repris');
        setSeconds(r.seconds);
        setLeft(r.left);
        setInitial(r.verifiees);
        setQuestions(r.questions);
      })
      .catch(() => { if (request.current === id) setQuestions([]); });
  };

  // « Refaire » : nouvelle tentative sur un chapitre déjà passé (mesurée), toujours un nouveau tirage.
  const redo = (q: ActiveQuiz) => { trackAction('quiz-refait'); start(q, true); };

  /** Dernier résultat d'un quiz passé, avec sa correction (figée au moment du passage). */
  const showLast = (q: ActiveQuiz) => {
    const id = ++request.current;
    trackAction('quiz-dernier-resultat');
    setActive(q);
    setResult(null);
    setQuestions([]);
    setDernier('charge');
    setMissing(null);
    window.scrollTo({ top: 0 });
    getLastResult(q)
      .then((r) => { if (request.current === id) { setResult(r); setDernier('ok'); } })
      .catch(() => { if (request.current === id) setDernier('echec'); });
  };

  const close = () => {
    request.current++;
    setActive(null);
    setResult(null);
    setDernier(null);
    setQuestions(null);
    refreshEnCours();
    window.scrollTo({ top: 0 });
  };

  /** Questions prêtes de l'approfondissement de ce chapitre, à ce niveau (0 : pas encore). */
  const deepReady = (q: ActiveQuiz) => {
    const own = data.level?.id ?? null;
    return ((q.levelId ?? own) === own ? data.deepAvailable[String(q.id)] : data.deepAll[String(q.levelId)]?.[String(q.id)]) ?? 0;
  };
  /** Après le quiz du cours : l'approfondissement du même chapitre (reprise d'un passage commencé, sinon nouveau tirage). */
  const startDeep = (q: ActiveQuiz) => {
    const deep: ActiveQuiz = { ...q, type: 'approfondissement' };
    const taken = takenOn(data.mine, q.id, q.levelId, data.level?.id ?? null, 'approfondissement');
    if (taken && !enCours[quizKey(q.levelId, q.id, 'approfondissement')]) redo(deep); else start(deep);
  };

  // Lien vers le quiz d'un chapitre : on le lance s'il est prêt, sinon on le dit (bandeau) au lieu de rien.
  useEffect(() => {
    if (!wanted || data.loading) return;
    const id = wanted;
    const own = data.level?.id ?? null;
    // Le quiz d'un autre niveau (lien d'une notification, par exemple) : celui-là, pas celui de l'élève.
    const lv = wantedLevel && wantedLevel !== own ? wantedLevel : own;
    const type = wantedType;
    setWanted(null);
    setWantedLevel(null);
    setWantedType('cours');
    const mine = lv === own ? data.chapters.find((c) => c.id === id) : undefined;
    const ready = type === 'cours'
      ? (lv === own ? data.available[String(id)] : data.availableAll[String(lv)]?.[String(id)]) ?? mine?.ready ?? 0
      : (lv === own ? data.deepAvailable[String(id)] : data.deepAll[String(lv)]?.[String(id)]) ?? 0;
    const taken = takenOn(data.mine, id, lv, own, type);
    const showResult = wantedResult;
    setWantedResult(false);
    (async () => {
      const info = mine ? { name: mine.name, subject: mine.subfield } : await findChapter(id).catch(() => null);
      const quiz: ActiveQuiz = { id, name: info?.name ?? t('Quiz du chapitre'), subject: info?.subject ?? null, hub_url: mine?.hub_url ?? null,
        levelId: lv, type };
      if (showResult && taken) {
        showLast(quiz);
      } else if (ready > 0) {
        if (taken && !enCours[quizKey(lv, id, type)]) redo(quiz); else start(quiz);
      } else {
        setMissing({ id, name: info?.name ?? null, hub_url: quiz.hub_url });
      }
    })();
    // start/redo sont recréées à chaque rendu ; seul le chargement des données compte ici.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, data.loading]);

  /* ─────────── Un quiz : passage, puis résultat ─────────── */
  if (active) {
    return (
      <Shell>
        {result ? (
          <QuizResult quiz={active} result={result} questions={questions ?? []} retour={retour} dernier={dernier === 'ok'}
            onRedo={() => redo(active)} onBack={close}
            onDeep={typeOf(active) === 'cours' && deepReady(active) > 0 ? () => startDeep(active) : undefined} />
        ) : dernier === 'charge' ? (
          <PageSkeleton />
        ) : dernier === 'echec' ? (
          <div className="mx-auto w-full max-w-2xl">
            <EmptyState tone="gold" icon={Hourglass} title={t('Le résultat n’a pas pu se charger')}
              text={t('Vérifie ta connexion.')}
              action={<button type="button" onClick={() => redo(active)} className="fd-btn-primary min-h-11"><RotateCcw className="h-4 w-4" aria-hidden /> {t('Refaire le quiz')}</button>}
              secondary={<button type="button" onClick={close} className="fd-btn-ghost min-h-11 text-[13px]">{t('Retour aux quiz')}</button>} />
          </div>
        ) : questions === null ? (
          <RunnerSkeleton name={active.name} onQuit={close} />
        ) : questions.length === 0 ? (
          <div className="mx-auto w-full max-w-2xl">
            <EmptyState tone="gold" icon={Hourglass} title={t('Pas encore de quiz pour « {name} ».', { name: active.name })}
              action={<Link to={practiceUrl(active.hub_url, active.id)} className="fd-btn-primary min-h-11"><Dumbbell className="h-4 w-4" aria-hidden /> {t('S’entraîner sur ce chapitre')}</Link>}
              secondary={<button type="button" onClick={close} className="fd-btn-ghost min-h-11 text-[13px]">{t('Retour aux quiz')}</button>} />
          </div>
        ) : (
          <QuizRunner key={`${quizKey(active.levelId, active.id, typeOf(active))}:${request.current}`} quiz={active} questions={questions} seconds={seconds}
            left={left} initial={initial} onQuit={close} onRestart={() => start(active, true)}
            onDone={(r) => { setResult(r); setDernier(null); data.refreshMine(); refreshEnCours(); window.scrollTo({ top: 0 }); }} />
        )}
      </Shell>
    );
  }

  /* ─────────── La page ─────────── */
  const own = data.level ?? profileLevel(user);
  const variant = isTeacher ? 'teacher' : own ? 'student' : 'no-level';
  // Élève : son niveau d'abord ; professeur ou élève sans niveau : le premier niveau qui a des quiz.
  const other = levels.find((l) => l.id === (view ?? (own ? null : levels[0]?.id)) && l.id !== data.level?.id) ?? null;
  const board = other ? otherBoard(other, data, enCours) : ownBoard(data, enCours);
  const first = suggested(board, other ? null : data.next ?? data.redo);
  const shownId = other?.id ?? data.level?.id ?? null;

  const levelBar = levels.length > 1 && !data.loading ? (
    <div role="tablist" aria-label={t('Niveau des quiz')} data-tour="skilliq-choix-niveau"
      className="grid w-full grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1 sm:flex sm:w-auto">
      {levels.map((l) => {
        const on = l.id === shownId;
        return (
          <button key={l.id} type="button" role="tab" aria-selected={on} onClick={() => setView(l.id)}
            className={`min-h-10 whitespace-nowrap rounded-lg px-2 text-[13px] sm:px-4 sm:text-[13.5px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 ${
              on ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-paper hover:text-ink'}`}>
            {l.name}
          </button>
        );
      })}
    </div>
  ) : null;

  return (
    <Shell>
      <Header actions={levelBar} />

      {data.failed && (
        <div role="alert" className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-[#f0d5d1] bg-[#fbecea] px-4 py-3">
          <p className="flex-1 text-[13.5px] font-medium text-[#a23b34]">{t('Une partie de la page n’a pas pu se charger. Vérifie ta connexion.')}</p>
          <button type="button" onClick={onRetry} className="fd-btn-ghost min-h-9"><RotateCcw className="h-4 w-4" /> {t('Réessayer')}</button>
        </div>
      )}

      {missing && <MissingBanner chapter={missing} retour={retour} onClose={() => setMissing(null)} />}

      {variant === 'no-level' && !data.loading && (
        <p className="mb-4 text-[13.5px] text-ink-soft">
          <Link to={`/profile/${encodeURIComponent(user.username)}/edit#scolarite`} className="font-semibold text-brand-hover hover:underline">{t('Indique ton niveau')}</Link>
          {' '}{t('pour voir directement tes quiz.')}
        </p>
      )}

      {data.loading || (!own && taxonomy === null) ? <PageSkeleton />
        : first ? (
          <QuizBoard key={shownId} board={board} levelId={shownId} levelName={other?.name ?? own?.name ?? ''} first={first}
            onStart={(q, again) => (again ? redo : start)(q)} onView={showLast} />
        ) : (
          <ComingSoon variant={variant} fragile={data.fragile} exercisesHref={exercisesHome(user)}
            chapters={data.chapters} levelName={own?.name ?? null} username={user.username} quiet={!!missing} />
        )}
    </Shell>
  );
};

export const SkillIQSection: React.FC = () => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const openSignup = useOpenSignup('quiz');
  const [attempt, setAttempt] = useState(0);

  if (isLoading) {
    return <Shell><Header /><PageSkeleton /></Shell>;
  }

  // Visiteur : les quiz se passent avec un compte (le score est gardé dans sa progression).
  if (!isAuthenticated || !user) {
    return (
      <Shell>
        {/* Invitation à s'inscrire, rien à indexer. */}
        <SEO title={t('Quiz par chapitre – Fidni')} description={t('Quiz corrigés par chapitre, avec un compte gratuit.')} noindex />
        <Header />
        <EmptyState tone="brand" icon={Brain} title={t('Connecte-toi pour passer les quiz')}
          text={t('Ton score est gardé dans ta progression. Le compte est gratuit.')}
          action={<button type="button" onClick={() => openSignup('signup')} className="fd-btn-primary min-h-11">{t('Créer mon compte')}</button>}
          secondary={<button type="button" onClick={() => openSignup('login')} className="fd-btn-ghost min-h-11 text-[13px]">{t('J’ai déjà un compte')}</button>} />
      </Shell>
    );
  }

  return <QuizPage key={attempt} user={user} onRetry={() => setAttempt((n) => n + 1)} />;
};

export default SkillIQSection;
