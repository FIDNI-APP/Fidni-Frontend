/**
 * ExerciseRenderer - Rendu fluide pour exercices structurés
 *
 * Layout compact, espacements naturels.
 * Chaque question a son propre toggle solution.
 * Option globale pour tout développer/réduire.
 *
 * Auto-évaluation en un clic (06/10/2026) : deux boutons sous chaque question (Réussi / À revoir ;
 * « En partie » retiré le 08/10/2026, peu utile) ; re-cliquer le bouton actif l'efface. Discrets (Natsu : « trop intrusifs », puis les icônes seules
 * « pas intuitives ») : les trois boutons gardent leur texte, dans un groupe gris clair sans cadre ; seul le
 * choix fait prend sa couleur. La solution : une simple icône d'œil. Une question à sous-questions a en plus « Tout
 * réussi ». Avant : un menu déroulant (deux clics par question) et un second menu « Comparer » qui
 * redisait la même chose.
 *
 * 10/10/2026 : au toucher (pointer:coarse), cibles de 36 px, œil avec son libellé « Solution / Masquer », et le
 * drapeau quitte l'énoncé pour le pied de la solution ouverte. Une solution se referme même quand « Voir les
 * solutions » est actif. L'examen ajoute « En partie » (prop assessOptions). Chaque évaluation dit d'où elle
 * vient (source : question, tout, apres_solution).
 *
 * 11/10/2026 : variante « lecture » (variant="reading", page d'un contenu) : plus d'air entre les questions,
 * « Voir la solution » en toutes lettres, solution dans un encadré calme, et l'auto-évaluation au pied de la
 * solution ouverte (« Tu avais trouvé ? »), là où l'élève sait s'il avait trouvé ; une question déjà évaluée
 * garde son résultat à côté du bouton. Les autres pages (listes, révisions, DS blanc) gardent le rendu compact.
 */

import { effetResultat } from '@/lib/effetsBoutons';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { carteRenvois, encadrerReponse, useFormulesLarges, useRenvois } from '@/lib/solutionsLisibles';
import { Check, RotateCcw, Eye, EyeOff, Flag, CheckCheck, Contrast, ChevronDown, Lightbulb, Send } from 'lucide-react';
import TipTapRenderer from '@/components/editor/TipTapRenderer';
import type { ContentBlock, AssessmentStatus } from '@/types/content';
import type { ExerciseBlock, SubQuestionBlock, FlexibleExerciseStructure } from '../editor/FlexibleExerciseEditor';
import { trackAction } from '@/lib/usage';
import type { AssessSource } from '@/lib/api/contentItemApi';
import { useRegisterPrompt } from './pageHelpers';
import { FoldedSolution } from './FoldedSolution';
import { QuestionDifficultyTag, QuestionFacts } from './QuestionDifficultyTag';
import { t } from '@/i18n';

// =====================
// TYPES
// =====================

interface ProgressData {
  [path: string]: {
    status: AssessmentStatus;
    assessed_at?: string;
  };
}

/** Plusieurs questions d'un coup : chemin → statut (null = effacer). */
export type AssessChanges = Record<string, AssessmentStatus | null>;

/** Une auto-évaluation : chemin, statut, et d'où elle vient (« apres_solution » depuis « Tu avais trouvé ? »). */
export type AssessHandler = (path: string, status: AssessmentStatus, source?: AssessSource) => void;
/** Plusieurs d'un coup (« Tout réussi » : source « tout »). */
export type AssessManyHandler = (changes: AssessChanges, source?: AssessSource) => void;

interface ExerciseRendererProps {
  structure: FlexibleExerciseStructure;
  progress?: ProgressData;
  onAssess?: AssessHandler;
  /** « Tout réussi » d'une question à sous-questions. */
  onAssessMany?: AssessManyHandler;
  /** Choix d'auto-évaluation proposés, dans l'ordre (défaut : Réussi, À revoir ; l'examen ajoute « En partie »). */
  assessOptions?: AssessmentStatus[];
  /** Une solution vient d'être ouverte (chemin de la question) : mesure, « solution vue ». */
  onSolutionOpen?: (path: string) => void;
  /** Une indication vient d'être ouverte (chemin de la question) : journal de « Ma progression » (autonomie). */
  onHintOpen?: (path: string) => void;
  interactive?: boolean;
  /** External control for showing all solutions */
  showAllSolutions?: boolean;
  /**
   * Compact mode crushes vertical spacing — correct for small card previews.
   * The full reading view should pass `compact={false}` so multi-paragraph
   * statements keep their rhythm and the text sits at a comfortable measure.
   */
  compact?: boolean;
  /** Épreuve en cours : solutions et auto-évaluation masquées jusqu'à la fin. */
  locked?: boolean;
  /** Signaler une erreur sur une question (chemin « q2 », « q2.sq1 ») ; absent = pas de bouton. */
  onReport?: (path: string) => void;
  /** « reading » : rendu de la page d'un contenu (voir l'en-tête du fichier). Défaut : rendu compact des listes. */
  variant?: 'default' | 'reading' | 'sheet';
}

/** Renvois « d'après 4.1 » (29/11/2026) : numéro affiché (« 4.1 », « 4 ») → id de la question, pour ce rendu. */
export const RenvoisContext = createContext<Map<string, string> | null>(null);

/** Solution (ou indication) affichée : encadré « Réponse » autour de la conclusion, renvois cliquables. */
const SolutionHtml: React.FC<{ content?: ContentBlock; className?: string; reponse?: boolean }> = ({ content, className, reponse = true }) => {
  const cibles = useContext(RenvoisContext);
  const ref = useRef<HTMLDivElement>(null);
  const html = useMemo(() => (reponse ? encadrerReponse(content?.html) : content?.html || ''), [content?.html, reponse]);
  useRenvois(ref, cibles, [html, cibles]);
  if (!html) return null;
  return <div ref={ref}><RenderContent content={{ ...(content as ContentBlock), html }} className={className} /></div>;
};

/** Ancre d'une question (onglet Activité → « Revoir la question »). */
export const questionAnchor = (path: string) => `question-${path.replace(/[^a-zA-Z0-9_-]/g, '-')}`;

// Signaler une erreur sur une question précise : petit drapeau à droite, visible au survol de la
// question. Au toucher, il n'est pas sur l'énoncé (trop près, ouvert par erreur) : il est au pied de la
// solution ouverte (InlineSolution).
const ReportQuestionButton: React.FC<{ onClick: () => void; group: 'q' | 'sq' }> = ({ onClick, group }) => (
  <button
    type="button"
    onClick={onClick}
    title={t('Signaler une erreur sur cette question')}
    aria-label={t('Signaler une erreur sur cette question')}
    className={`shrink-0 -me-1 p-1 rounded-md text-ink-faint hover:text-[#a23b34] hover:bg-[#fbecea] transition-opacity opacity-0 focus-visible:opacity-100 [@media(hover:none)]:opacity-50 [@media(pointer:coarse)]:hidden ${
      group === 'q' ? 'group-hover/q:opacity-100' : 'group-hover/sq:opacity-100'}`}
  >
    <Flag className="w-3.5 h-3.5" />
  </button>
);

// Envoyer une question précise à un ami (messagerie, 04/12/2026) : à côté du drapeau, au survol. La page du
// contenu fournit l'action (EnvoyerQuestionContext) ; sans elle (visiteur, épreuve, messagerie fermée), rien.
export const EnvoyerQuestionContext = createContext<((path: string) => void) | null>(null);
const EnvoyerQuestionBouton: React.FC<{ path: string; group: 'q' | 'sq' }> = ({ path, group }) => {
  const envoyer = useContext(EnvoyerQuestionContext);
  if (!envoyer) return null;
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); envoyer(path); }}
      title={t('Envoyer cette question à un ami')} aria-label={t('Envoyer cette question à un ami')}
      className={`shrink-0 p-1 rounded-md text-ink-faint hover:text-brand hover:bg-brand-soft transition-opacity opacity-0 focus-visible:opacity-100 [@media(hover:none)]:opacity-60 ${
        group === 'q' ? 'group-hover/q:opacity-100' : 'group-hover/sq:opacity-100'}`}>
      <Send className="w-3.5 h-3.5" />
    </button>
  );
};

// =====================
// CONTENT RENDERER
// =====================

// Global styles for compact rendering - injected once
const CompactStyles = () => (
  <style>{`
    .content-compact-view .tiptap-full-renderer,
    .content-compact-view .tiptap-full-renderer .ProseMirror {
      min-height: 0 !important;
      padding: 0 !important;
    }
    .content-compact-view .tiptap-full-renderer .ProseMirror p {
      margin: 0 !important;
    }
    .content-compact-view .tiptap-full-renderer .ProseMirror h1,
    .content-compact-view .tiptap-full-renderer .ProseMirror h2 {
      margin: 0 0 0.25rem 0 !important;
    }
    .content-compact-view .tiptap-full-renderer .ProseMirror .math-display {
      margin: 0.25em 0 !important;
    }
    .content-compact-view .tiptap-full-renderer .ProseMirror > *:last-child {
      margin-bottom: 0 !important;
    }
  `}</style>
);

const RenderContent: React.FC<{ content?: ContentBlock; className?: string }> = ({
  content,
  className = '',
}) => {
  if (!content || !content.html) return null;

  return (
    <div className={`text-ink-soft min-w-0 max-w-full ${className}`}>
      <TipTapRenderer content={content.html} />
    </div>
  );
};

const formatPoints = (n: number) => (Number(n) > 1 ? t('{n} pts', { n: String(n).replace('.', ',') }) : t('{n} pt', { n: String(n).replace('.', ',') }));

/** « Partie » d'un examen (Exercice 1, Problème…) : titre, barème, et la numérotation repart à 1. */
const SectionHeading: React.FC<{ block: ExerciseBlock; first: boolean }> = ({ block, first }) => (
  <div className={`flex items-baseline justify-between gap-3 pb-2 mb-3 border-b border-line ${first ? '' : 'mt-9'}`}>
    <div className="fd-display text-lg text-ink min-w-0 [&_p]:m-0">
      <TipTapRenderer content={block.content?.html || ''} />
    </div>
    {Number(block.points) > 0 && (
      <span className="shrink-0 text-xs text-ink-faint" style={{ fontFamily: 'var(--fd-mono)' }}>
        {formatPoints(Number(block.points))}
      </span>
    )}
  </div>
);

// =====================
// AUTO-ÉVALUATION EN UN CLIC
// =====================

const QUICK_OPTION: Partial<Record<AssessmentStatus, { label: string; hint?: string; icon: React.ReactNode; on: string }>> = {
  success: { label: 'Réussi', icon: <Check className="w-3.5 h-3.5" />, on: 'bg-white text-brand-hover shadow-sm' },
  // « À revoir » en or comme partout (repère « à retravailler ») ; « En partie » à l'encre ; le rouge reste aux erreurs.
  partial: { label: 'En partie', hint: 'la moitié des points', icon: <Contrast className="w-3.5 h-3.5" />, on: 'bg-white text-ink shadow-sm' },
  review: { label: 'À revoir', icon: <RotateCcw className="w-3.5 h-3.5" />, on: 'bg-white text-gold-strong shadow-sm' },
};
const DEFAULT_OPTIONS: AssessmentStatus[] = ['success', 'review'];

// Au toucher : 36 px de haut (cible confortable au pouce) ; à la souris, la version discrète.
const COARSE_CHIP = '[@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:px-3 [@media(pointer:coarse)]:text-[13px]';

/** Boutons côte à côte, discrets : un clic choisit, re-cliquer le choix actif l'efface. */
const QuickAssess: React.FC<{ current?: AssessmentStatus; onAssess: (status: AssessmentStatus) => void; options?: AssessmentStatus[] }> = ({
  current, onAssess, options = DEFAULT_OPTIONS,
}) => {
  // Anciens choix « Échoué » (et « En partie » là où il n'est plus proposé) : affichés comme « À revoir ».
  const shown = current && !options.includes(current) && (current === 'failed' || current === 'partial') ? 'review' : current;
  return (
    <div role="group" aria-label={t('As-tu réussi cette question ?')} data-tour="auto-eval"
      className="inline-flex items-center rounded-full bg-[#f5f4f1] p-0.5">
      {options.map((value) => {
        const o = QUICK_OPTION[value];
        if (!o) return null;
        const active = shown === value;
        const title = o.hint ? t('{label} ({hint})', { label: t(o.label), hint: t(o.hint) }) : t(o.label);
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            data-effet={effetResultat(value)}
            title={active ? t('{titre} : cliquer pour effacer', { titre: title }) : title}
            onClick={(e) => { e.stopPropagation(); onAssess(active && current ? current : value); }}
            className={`fd-hit inline-flex items-center gap-1 h-6 px-2.5 rounded-full text-[12px] font-medium transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${COARSE_CHIP} ${
              active ? `${o.on} font-semibold` : 'text-ink-faint hover:text-ink'}`}
          >
            {o.icon}{t(o.label)}
          </button>
        );
      })}
    </div>
  );
};

/** Question à sous-questions : toutes réussies d'un clic (re-cliquer les efface). */
const AllSuccessChip: React.FC<{ paths: string[]; progress?: ProgressData; onAssessMany: AssessManyHandler }> = ({ paths, progress, onAssessMany }) => {
  const all = paths.length > 0 && paths.every((p) => progress?.[p]?.status === 'success');
  return (
    <button
      type="button"
      aria-pressed={all}
      onClick={() => {
        if (!all) trackAction('tout-reussi');
        onAssessMany(Object.fromEntries(paths.map((p) => [p, all ? null : 'success'])), 'tout');
      }}
      title={all ? t('Cliquer pour effacer') : t('Marquer toutes les sous-questions comme réussies')}
      className={`shrink-0 inline-flex items-center gap-1 h-6 px-2 -ms-2 rounded-full text-[12px] font-medium transition-colors whitespace-nowrap ${COARSE_CHIP} [@media(pointer:coarse)]:ms-0 ${
        all ? 'bg-brand-soft text-brand-hover' : 'text-ink-faint hover:text-brand-hover hover:bg-brand-soft'}`}
    >
      <CheckCheck className="w-3.5 h-3.5" /> {t('Tout réussi')}
    </button>
  );
};

// =====================
// « TU AVAIS TROUVÉ ? » (07/10/2026)
// =====================

/**
 * Sous une solution ouverte, si la question n'est pas encore évaluée : c'est le moment où l'élève sait
 * s'il avait trouvé. Deux réponses (Oui / Non, à revoir) ; après le clic, un simple « Noté » quelques secondes.
 */
const FoundPrompt: React.FC<{ assessed: boolean; onAnswer: (status: AssessmentStatus) => void }> = ({ assessed, onAnswer }) => {
  const [noted, setNoted] = useState(false);
  useEffect(() => {
    if (!noted) return;
    const t = window.setTimeout(() => setNoted(false), 3000);
    return () => window.clearTimeout(t);
  }, [noted]);
  useRegisterPrompt(!noted && !assessed);
  if (noted) {
    return (
      <p role="status" className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-hover">
        <Check className="w-3.5 h-3.5" /> {t('Noté')}
      </p>
    );
  }
  if (assessed) return null;
  const answer = (status: AssessmentStatus) => (e: React.MouseEvent) => {
    e.stopPropagation();
    trackAction('trouve-apres-solution');
    onAnswer(status);
    setNoted(true);
  };
  const btn = 'inline-flex items-center gap-1 h-7 px-3 rounded-full text-[12.5px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:text-[13px]';
  return (
    <div role="group" aria-label={t('Tu avais trouvé ?')} data-tour="trouve" className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
      <span className="text-[13px] font-medium text-ink-soft">{t('Tu avais trouvé ?')}</span>
      <button type="button" onClick={answer('success')} className={`${btn} bg-brand-soft text-brand-hover hover:bg-brand hover:text-white`}>
        <Check className="w-3.5 h-3.5" /> {t('Oui')}
      </button>
      <button type="button" onClick={answer('review')} className={`${btn} bg-gold-soft text-gold-strong hover:bg-gold hover:text-white`}>
        <RotateCcw className="w-3.5 h-3.5" /> {t('Non, à revoir')}
      </button>
    </div>
  );
};

// =====================
// SOLUTION TOGGLE BUTTON
// =====================

interface SolutionToggleProps {
  isOpen: boolean;
  onToggle: () => void;
  hasSolution: boolean;
}

const SolutionToggle: React.FC<SolutionToggleProps> = ({ isOpen, onToggle, hasSolution }) => {
  if (!hasSolution) return null;

  // À la souris : l'œil seul ; au toucher : l'œil et son libellé, sur 36 px de haut.
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`inline-flex items-center justify-center gap-1.5 w-7 h-7 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 [@media(pointer:coarse)]:w-auto [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:px-3 [@media(pointer:coarse)]:text-[13px] [@media(pointer:coarse)]:font-semibold [@media(pointer:coarse)]:bg-brand-soft ${
        isOpen ? 'bg-brand-soft text-brand-hover' : 'text-brand-hover/80 hover:text-brand-hover hover:bg-brand-soft [@media(pointer:coarse)]:text-brand-hover'}`}
      title={isOpen ? t('Masquer la solution') : t('Voir la solution')}
      aria-label={isOpen ? t('Masquer la solution') : t('Voir la solution')}
      aria-expanded={isOpen}
      data-tour="solution"
    >
      {isOpen ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      <span className="hidden [@media(pointer:coarse)]:inline" aria-hidden>{isOpen ? t('Masquer') : t('Solution')}</span>
    </button>
  );
};

/**
 * Solution d'une question : ouverte ou fermée ici (null = suit « Voir les solutions »), pour qu'une solution
 * se referme même quand toutes sont affichées. Chaque ouverture est mesurée.
 */
function useSolutionState(path: string, globalShow: boolean, locked: boolean, onSolutionOpen?: (path: string) => void) {
  const [local, setLocal] = useState<boolean | null>(null);
  // « Voir / Masquer les solutions » reprend la main sur toutes les questions.
  useEffect(() => { setLocal(null); }, [globalShow]);
  const shown = !locked && (local ?? globalShow);
  const toggle = () => {
    if (!shown) {
      trackAction('voir-solution');
      onSolutionOpen?.(path);
    }
    setLocal(!shown);
  };
  // Ouverte à la main (pas par « Voir les solutions ») : c'est là que « Tu avais trouvé ? » a du sens.
  return { shown, toggle, openedHere: local === true };
}

// =====================
// INLINE SOLUTION
// =====================

const InlineSolution: React.FC<{ solution?: ContentBlock; hint?: ContentBlock; isVisible: boolean; onReport?: () => void }> = ({ solution, hint, isVisible, onReport }) => {
  if (!isVisible || !solution || !solution.html) return null;

  return (
    <div className="mt-2 ps-3 sm:ps-4 border-s-2 border-brand bg-brand-soft py-2 pe-2 sm:pe-3 rounded-e min-w-0">
      {/* Rendu compact (listes, DS blanc) : un seul bouton, l'indication (la méthode) en tête de la solution. */}
      {hint?.html && (
        <div className="mb-2">
          <div className="text-[13px] font-semibold text-gold-strong mb-1">{t('Indication')}</div>
          <RenderContent content={hint} className="prose-sm" />
        </div>
      )}
      <div className="text-[13px] font-semibold text-brand-hover mb-1">{t('Solution')}</div>
      <SolutionHtml content={solution} className="prose-sm" />
      {/* Au toucher, le drapeau de la question est ici (il n'est plus à côté de l'énoncé). */}
      {onReport && (
        <button type="button" onClick={(e) => { e.stopPropagation(); onReport(); }}
          className="hidden [@media(pointer:coarse)]:inline-flex mt-1.5 -ms-1 h-9 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-ink-faint hover:text-[#a23b34]">
          <Flag className="w-3.5 h-3.5" /> {t('Une erreur dans cette solution ?')}
        </button>
      )}
    </div>
  );
};

/** Barre d'actions d'une question : barème, solution, auto-évaluation. */
const QuestionActions: React.FC<{
  points?: number; difficulty?: string | null; showSolution: boolean; onToggleSolution: () => void; hasSolution: boolean;
  assess?: { current?: AssessmentStatus; onAssess: (s: AssessmentStatus) => void; options?: AssessmentStatus[] };
  className?: string;
}> = ({ points, difficulty, showSolution, onToggleSolution, hasSolution, assess, className = '' }) => (
  <div className={`flex items-center flex-wrap gap-x-1.5 gap-y-1 mt-1 -ms-1.5 [@media(pointer:coarse)]:gap-y-1.5 [@media(pointer:coarse)]:ms-0 ${className}`}>
    <SolutionToggle isOpen={showSolution} onToggle={onToggleSolution} hasSolution={hasSolution} />
    {hasSolution && assess && <span className="w-px h-4 bg-line mx-1" aria-hidden />}
    {assess && <QuickAssess current={assess.current} onAssess={assess.onAssess} options={assess.options} />}
    <QuestionFacts difficulty={difficulty} points={points ? formatPoints(points) : null} className="ms-1" />
  </div>
);

// =====================
// VARIANTE « LECTURE » (page d'un contenu)
// =====================

// « À revoir » en or (repère « à retravailler »), « En partie » à l'encre : le rouge reste aux erreurs.
const READ_OPTION: Partial<Record<AssessmentStatus, { label: string; icon: React.ElementType; on: string }>> = {
  success: { label: 'Réussi', icon: Check, on: 'bg-brand-soft text-brand-hover border-brand-line' },
  partial: { label: 'En partie', icon: Contrast, on: 'bg-[#f2f1ee] text-ink border-[#d8d4cc]' },
  review: { label: 'À revoir', icon: RotateCcw, on: 'bg-gold-soft text-gold-strong border-gold-line' },
};
const shownStatus = (current: AssessmentStatus | undefined, options: AssessmentStatus[]) =>
  (current && !options.includes(current) && (current === 'failed' || current === 'partial') ? 'review' : current);

/** Choix d'auto-évaluation en pastilles (au pied d'une solution, ou d'une question sans solution). */
const ReadingAssess: React.FC<{ current?: AssessmentStatus; options?: AssessmentStatus[]; onPick: (s: AssessmentStatus) => void; fill?: boolean }> = ({
  current, options = DEFAULT_OPTIONS, onPick, fill = false,
}) => {
  const shown = shownStatus(current, options);
  return (
    <div role="group" aria-label={t('As-tu réussi cette question ?')} data-tour="auto-eval"
      className={fill ? 'flex w-full gap-1.5 sm:inline-flex sm:w-auto' : 'inline-flex flex-wrap items-center gap-1.5'}>
      {options.map((value) => {
        const o = READ_OPTION[value];
        if (!o) return null;
        const active = shown === value;
        const Icon = o.icon;
        return (
          <button key={value} type="button" aria-pressed={active} data-effet={effetResultat(value)}
            title={active ? t('{label} : clique pour effacer', { label: t(o.label) }) : t(o.label)}
            onClick={(e) => { e.stopPropagation(); onPick(active && current ? current : value); }}
            className={`inline-flex h-10 items-center gap-1.5 rounded-full border text-[13px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 sm:h-8 sm:px-3 [@media(pointer:coarse)]:h-10 ${
              fill ? 'min-w-0 flex-1 justify-center px-1.5 sm:flex-none' : 'px-3.5 [@media(pointer:coarse)]:px-3.5'} ${
              active ? o.on : 'border-line bg-white text-ink-faint hover:border-[#cfc9bf] hover:text-ink'}`}>
            <Icon className={`h-3.5 w-3.5 shrink-0 ${fill && options.length > 2 ? 'hidden sm:block' : ''}`} aria-hidden />
            <span className="whitespace-nowrap">{t(o.label)}</span>
          </button>
        );
      })}
    </div>
  );
};

/** Résultat déjà donné, solution fermée : une pastille calme ; un clic rouvre la solution pour le changer. */
const ReadingResult: React.FC<{ current: AssessmentStatus; options: AssessmentStatus[]; onOpen: () => void }> = ({ current, options, onOpen }) => {
  const o = READ_OPTION[shownStatus(current, options) as AssessmentStatus];
  if (!o) return null;
  const Icon = o.icon;
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(); }} data-tour="auto-eval"
      title={t('Ton résultat : {label}. Ouvre la solution pour le changer.', { label: t(o.label) })}
      className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold sm:h-8 sm:px-2.5 [@media(pointer:coarse)]:h-10 ${o.on}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden /> {t(o.label)}
    </button>
  );
};

/** Pied de la solution ouverte : « Tu avais trouvé ? » (une demande à l'élève, tant qu'il n'a pas répondu). */
const ReadingFound: React.FC<{
  current?: AssessmentStatus; options?: AssessmentStatus[]; openedHere: boolean; onAssess: (s: AssessmentStatus, source: AssessSource) => void;
  /** « Une erreur ? » : au bout de la même ligne (13/11/2026 — seul sur sa ligne sous les boutons, il cassait le pied). */
  extra?: React.ReactNode;
}> = ({ current, options = DEFAULT_OPTIONS, openedHere, onAssess, extra }) => {
  useRegisterPrompt(!current);
  // Audit d'usage (07/11/2026) : la moitié des auto-évaluations viennent d'ici. Tant que l'élève n'a pas répondu, la
  // question prend toute la largeur, en vert pâle, au-dessus de la solution qu'il vient de lire ; ensuite, une ligne calme.
  const attend = !current;
  return (
    <div data-tour={attend ? 'trouve' : undefined}
      className={attend
        ? 'fd-trouve -mx-4 -my-2.5 flex w-[calc(100%+2rem)] flex-wrap items-center gap-x-4 gap-y-2.5 bg-brand-soft px-4 py-3.5 sm:-mx-5 sm:w-[calc(100%+2.5rem)] sm:px-5'
        : 'flex flex-wrap items-center gap-x-2.5 gap-y-2'}>
      {/* Téléphone : « Tu avais trouvé ? » et le drapeau sur une ligne, les boutons (pleine largeur) dessous. */}
      <span className={`max-sm:order-[-2] max-sm:flex-1 ${attend ? 'text-[15px] font-semibold text-ink' : 'text-[13px] font-medium text-ink-soft'}`}>{t('Tu avais trouvé ?')}</span>
      <ReadingAssess current={current} options={options} fill onPick={(s) => {
        // Première réponse après avoir ouvert la solution soi-même : c'est « Tu avais trouvé ? ».
        if (openedHere && !current) {
          trackAction('trouve-apres-solution');
          onAssess(s, 'apres_solution');
        } else onAssess(s, 'question');
      }} />
      {extra && <span className="-my-2 ms-auto flex max-sm:order-[-1]">{extra}</span>}
    </div>
  );
};

/** « Une erreur ? » au pied d'une solution : au toucher seulement (sur ordinateur, le drapeau est à côté de l'énoncé),
 *  au bout de la ligne « Tu avais trouvé ? » ; l'icône seule sur un petit écran. */
const ReportLink: React.FC<{ onReport: () => void }> = ({ onReport }) => (
  <button type="button" onClick={(e) => { e.stopPropagation(); onReport(); }} title={t('Signaler une erreur')}
    className="ms-auto hidden min-h-10 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-ink-faint transition-colors hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 [@media(pointer:coarse)]:inline-flex">
    <Flag className="h-3.5 w-3.5" aria-hidden />
    <span className="sr-only sm:not-sr-only">{t('Une erreur ?')}</span>
  </button>
);

/**
 * Bouton replié (Natsu, 13/11/2026 : « juste l'icône ») : une pastille ronde ; à la souris ou au clavier, le libellé se
 * déplie en glissant (.fd-replie dans index.css). Au toucher, pas de survol possible : le libellé reste visible.
 */
const ReadingIconToggle: React.FC<{
  isOpen: boolean; onToggle: () => void; icon: React.ReactNode; label: string; tour: string; className: string; children?: React.ReactNode;
}> = ({ isOpen, onToggle, icon, label, tour, className, children }) => (
  <button type="button" onClick={(e) => { e.stopPropagation(); onToggle(); }} aria-expanded={isOpen} aria-label={label} data-tour={tour}
    className={`fd-replie inline-flex h-10 items-center rounded-full border px-[11px] text-[13.5px] transition-colors focus:outline-none focus-visible:ring-2 sm:h-9 sm:px-[9px] [@media(pointer:coarse)]:h-10 [@media(hover:none)]:ps-2.5 [@media(hover:none)]:pe-3 ${className}`}>
    {icon}
    <span className="fd-replie-texte" aria-hidden><span><span className="pe-1 [@media(hover:none)]:pe-0">{children ?? label}</span></span></span>
  </button>
);

/** « Voir la solution » : le geste principal d'une question, en vert. */
const ReadingSolutionToggle: React.FC<{ isOpen: boolean; onToggle: () => void }> = ({ isOpen, onToggle }) => (
  <ReadingIconToggle isOpen={isOpen} onToggle={onToggle} tour="solution"
    label={isOpen ? t('Masquer la solution') : t('Voir la solution')}
    icon={isOpen ? <EyeOff className="h-4 w-4 shrink-0" aria-hidden /> : <Eye className="h-4 w-4 shrink-0" aria-hidden />}
    className={`font-semibold focus-visible:ring-brand/40 ${
      isOpen ? 'border-transparent bg-[#f2f1ee] text-ink-soft hover:bg-line' : 'border-transparent bg-brand-soft text-brand-hover hover:bg-brand-line'}`}>
    {isOpen
      ? <><span className="sm:hidden">{t('Masquer')}</span><span className="hidden sm:inline">{t('Masquer la solution')}</span></>
      : <><span className="sm:hidden">{t('Solution')}</span><span className="hidden sm:inline">{t('Voir la solution')}</span></>}
    <ChevronDown className={`h-3.5 w-3.5 opacity-70 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden />
  </ReadingIconToggle>
);

/**
 * « Indication » : la méthode de la solution, sans le raisonnement — un coup de pouce avant de regarder la
 * solution. Pastille discrète (contour, ampoule) placée AVANT « Voir la solution », qui reste le geste principal.
 */
const ReadingHintToggle: React.FC<{ isOpen: boolean; onToggle: () => void }> = ({ isOpen, onToggle }) => (
  <ReadingIconToggle isOpen={isOpen} onToggle={onToggle} tour="indication"
    label={isOpen ? t('Masquer l’indication') : t('Indication')}
    icon={<Lightbulb className="h-4 w-4 shrink-0" aria-hidden />}
    className={`font-medium focus-visible:ring-gold/40 ${
      isOpen ? 'border-gold-line bg-gold-soft text-gold-strong' : 'border-line bg-white text-ink-soft hover:border-gold-line hover:bg-gold-soft/60 hover:text-gold-strong'}`} />
);

/** Indication ouverte : encadré léger, filet doré (la solution, elle, a le filet vert). */
const ReadingHint: React.FC<{ hint: ContentBlock }> = ({ hint }) => (
  <div className="relative mt-3 overflow-hidden rounded-xl border border-gold-line bg-gold-soft/50">
    <span className="absolute inset-y-0 start-0 w-[3px] bg-gold" aria-hidden />
    <div className="fd-sol min-w-0 px-4 py-3 sm:px-5">
      <p className="mb-1 flex items-center gap-1.5 text-[12.5px] font-medium text-ink-faint">
        <Lightbulb className="h-3.5 w-3.5" aria-hidden /> {t('Indication')}
      </p>
      <SolutionHtml content={hint} reponse={false} />
    </div>
  </div>
);

/** Solution ouverte : encadré papier, filet vert à gauche, pied (auto-évaluation, signaler au toucher). */
const ReadingSolution: React.FC<{ solution?: ContentBlock; footer?: React.ReactNode; onReport?: () => void }> = ({ solution, footer, onReport }) => {
  if (!solution?.html) return null;
  return (
    <div className="relative mt-3 overflow-hidden rounded-xl border border-line bg-[#fcfbf9]">
      <span className="absolute inset-y-0 start-0 w-[3px] bg-brand" aria-hidden />
      <div className="fd-sol min-w-0 px-4 pb-3.5 pt-3 sm:px-5 sm:pb-4">
        <p className="mb-1 text-[12.5px] font-medium text-brand-hover">{t('Solution')}</p>
        <SolutionHtml content={solution} />
      </div>
      {footer ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line px-4 py-2.5 sm:px-5">{footer}</div>
      ) : onReport && (
        // Sans auto-évaluation (visiteur) : une ligne pour le signalement seul, au toucher seulement.
        <div className="hidden justify-end border-t border-line px-2 py-1 [@media(pointer:coarse)]:flex"><ReportLink onReport={onReport} /></div>
      )}
    </div>
  );
};

/**
 * Une question (ou sous-question) en lecture : la barre (solution, résultat, barème), puis la solution ouverte
 * avec « Tu avais trouvé ? » à son pied. Sans solution, l'auto-évaluation reste sous la question.
 */
const ReadingQuestionBody: React.FC<{
  path: string; points?: number; difficulty?: string | null; hint?: ContentBlock; solution?: ContentBlock; locked: boolean; globalShow: boolean;
  progress?: ProgressData; onAssess?: AssessHandler; canAssess: boolean; assessOptions?: AssessmentStatus[];
  onSolutionOpen?: (path: string) => void; onHintOpen?: (path: string) => void; onReport?: (path: string) => void;
}> = ({ path, points, difficulty, hint, solution, locked, globalShow, progress, onAssess, canAssess, assessOptions = DEFAULT_OPTIONS, onSolutionOpen, onHintOpen, onReport }) => {
  const hasSolution = Boolean(solution?.html) && !locked;
  const { shown, toggle, openedHere } = useSolutionState(path, globalShow, locked, onSolutionOpen);
  // Indication : cachée pendant l'épreuve comme la solution ; une solution ouverte la montre aussi (la
  // correction garde sa méthode en tête), et le bouton « Indication » s'efface alors.
  const hasHint = Boolean(hint?.html) && !locked;
  const [hintOpen, setHintOpen] = useState(false);
  const toggleHint = () => {
    if (!hintOpen) { trackAction('voir-indication'); onHintOpen?.(path); }
    setHintOpen(!hintOpen);
  };
  const hintShown = hasHint && (hintOpen || (hasSolution && shown));
  const current = progress?.[path]?.status;
  const assess = (s: AssessmentStatus, source: AssessSource) => onAssess?.(path, s, source);
  const report = onReport ? () => onReport(path) : undefined;
  // Difficulté de la question : jamais pendant une épreuve (ce serait un indice).
  const niveau = !locked && difficulty ? difficulty : null;
  const pts = points || niveau ? (
    <QuestionFacts difficulty={niveau} points={points ? formatPoints(points) : null} className="ms-auto ps-2" />
  ) : null;
  if (!hasSolution && !hasHint && !(canAssess && !locked) && !pts) return null;
  return (
    <>
      <div className={`${hasSolution || hasHint || canAssess ? 'mt-2.5' : 'mt-1'} flex flex-wrap items-center gap-2`}>
        {hasHint && !(hasSolution && shown) && <ReadingHintToggle isOpen={hintOpen} onToggle={toggleHint} />}
        {hasSolution && <ReadingSolutionToggle isOpen={shown} onToggle={toggle} />}
        {canAssess && !locked && (hasSolution
          ? (!shown && current ? <ReadingResult current={current} options={assessOptions} onOpen={toggle} /> : null)
          : <ReadingAssess current={current} options={assessOptions} onPick={(s) => assess(s, 'question')} />)}
        {pts}
      </div>
      {hintShown && <ReadingHint hint={hint!} />}
      {hasSolution && shown && (
        <ReadingSolution solution={solution} onReport={report}
          footer={canAssess ? <ReadingFound current={current} options={assessOptions} openedHere={openedHere} onAssess={assess}
            extra={report ? <ReportLink onReport={report} /> : undefined} /> : undefined} />
      )}
      {/* Fermées : dans la page sans être affichées (moteurs de recherche). */}
      {hasHint && !hintShown && <FoldedSolution html={hint?.html} />}
      {hasSolution && !shown && <FoldedSolution html={solution?.html} />}
    </>
  );
};

// =====================
// SUB-QUESTION RENDERER
// =====================

interface SubQuestionRendererProps {
  subQuestion: SubQuestionBlock;
  /** Difficulté de la question : celle de la sous-question si elle n'a pas la sienne. */
  parentDifficulty?: string | null;
  questionIndex: number;
  sqIndex: number;
  questionPath: string;
  globalShowSolutions: boolean;
  progress?: ProgressData;
  onAssess?: AssessHandler;
  assessOptions?: AssessmentStatus[];
  onSolutionOpen?: (path: string) => void;
  interactive: boolean;
  locked?: boolean;
  onReport?: (path: string) => void;
}

const SubQuestionRenderer: React.FC<SubQuestionRendererProps> = ({
  subQuestion,
  parentDifficulty,
  questionIndex,
  sqIndex,
  questionPath,
  globalShowSolutions,
  progress,
  onAssess,
  assessOptions,
  onSolutionOpen,
  interactive,
  locked = false,
  onReport,
}) => {
  const path = `${questionPath}.${subQuestion.id}`;
  const hasSolution = Boolean(subQuestion.solution?.html) && !locked;
  const { shown: showSolution, toggle, openedHere } = useSolutionState(path, globalShowSolutions, locked, onSolutionOpen);

  return (
    <div id={questionAnchor(path)} className="group/sq ms-1 sm:ms-5 mt-1 flex items-start gap-1.5 sm:gap-2 scroll-mt-24">
      <span className="font-mono fd-nums font-semibold text-ink-faint shrink-0">
        {questionIndex}.{sqIndex + 1}.
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-1">
          <div className="flex-1 min-w-0"><RenderContent content={subQuestion.content} className="prose-sm" /></div>
          <EnvoyerQuestionBouton group="sq" path={path} />
          {onReport && <ReportQuestionButton group="sq" onClick={() => onReport(path)} />}
        </div>
        <QuestionActions
          points={subQuestion.points}
          difficulty={locked ? null : subQuestion.meta?.difficulty ?? parentDifficulty}
          showSolution={showSolution}
          onToggleSolution={toggle}
          hasSolution={hasSolution}
          assess={interactive && onAssess && !locked
            ? { current: progress?.[path]?.status, onAssess: (s) => onAssess(path, s, 'question'), options: assessOptions } : undefined}
        />
        <InlineSolution solution={subQuestion.solution} hint={subQuestion.hint} isVisible={showSolution} onReport={onReport ? () => onReport(path) : undefined} />
        {showSolution && openedHere && hasSolution && interactive && onAssess && (
          <FoundPrompt assessed={!!progress?.[path]?.status} onAnswer={(s) => onAssess(path, s, 'apres_solution')} />
        )}
      </div>
    </div>
  );
};

// =====================
// QUESTION RENDERER
// =====================

interface QuestionRendererProps {
  block: ExerciseBlock;
  questionIndex: number;
  globalShowSolutions: boolean;
  progress?: ProgressData;
  onAssess?: AssessHandler;
  onAssessMany?: AssessManyHandler;
  assessOptions?: AssessmentStatus[];
  onSolutionOpen?: (path: string) => void;
  onHintOpen?: (path: string) => void;
  interactive: boolean;
  isFirst?: boolean;
  /** Juste après un texte d'introduction (variante « lecture » : un peu moins d'espace). */
  afterContext?: boolean;
  locked?: boolean;
  onReport?: (path: string) => void;
}

const QuestionRenderer: React.FC<QuestionRendererProps> = ({
  block,
  questionIndex,
  globalShowSolutions,
  progress,
  onAssess,
  onAssessMany,
  assessOptions,
  onSolutionOpen,
  interactive,
  isFirst = false,
  locked = false,
  onReport,
}) => {
  const path = block.id;
  const hasSubQuestions = block.subQuestions && block.subQuestions.length > 0;
  const hasSolution = Boolean(block.solution?.html) && !locked;
  const { shown: showSolution, toggle, openedHere } = useSolutionState(path, globalShowSolutions, locked, onSolutionOpen);
  const canAssess = interactive && !!onAssess && !locked;
  const subPaths = hasSubQuestions ? block.subQuestions!.map((sq) => `${path}.${sq.id}`) : [];

  return (
    <div id={hasSubQuestions ? undefined : questionAnchor(path)} className={`scroll-mt-24 ${isFirst ? '' : 'mt-2'}`}>
      {/* Question header */}
      <div className="group/q flex items-start gap-2 flex-1 min-w-0">
        <span className="font-mono fd-nums font-semibold text-ink shrink-0">{questionIndex}.</span>
        <div className="flex-1 min-w-0">
          <RenderContent content={block.content} />
        </div>
        {/* Question à sous-questions : chaque sous-question a son propre drapeau. */}
        {!hasSubQuestions && <EnvoyerQuestionBouton group="q" path={path} />}
        {onReport && <ReportQuestionButton group="q" onClick={() => onReport(path)} />}
      </div>
      {/* Points + actions — only when no sub-questions */}
      {!hasSubQuestions && (
        <QuestionActions
          className="ms-5 sm:ms-6"
          points={block.points}
          difficulty={locked ? null : block.meta?.difficulty}
          showSolution={showSolution}
          onToggleSolution={toggle}
          hasSolution={hasSolution}
          assess={canAssess ? { current: progress?.[path]?.status, onAssess: (s) => onAssess!(path, s, 'question'), options: assessOptions } : undefined}
        />
      )}

      {/* Solution — only for questions without sub-questions */}
      {!hasSubQuestions && (
        <InlineSolution solution={block.solution} hint={block.hint} isVisible={showSolution} onReport={onReport ? () => onReport(path) : undefined} />
      )}
      {!hasSubQuestions && showSolution && openedHere && hasSolution && canAssess && (
        <FoundPrompt assessed={!!progress?.[path]?.status} onAnswer={(s) => onAssess!(path, s, 'apres_solution')} />
      )}

      {/* Sub-questions */}
      {hasSubQuestions && (
        <div>
          {canAssess && onAssessMany && subPaths.length > 1 && (
            <div className="ms-1 sm:ms-5 mt-1.5 mb-1">
              <AllSuccessChip paths={subPaths} progress={progress} onAssessMany={onAssessMany} />
            </div>
          )}
          {block.subQuestions!.map((sq, sqIdx) => (
            <SubQuestionRenderer
              key={sq.id}
              subQuestion={sq}
              parentDifficulty={block.meta?.difficulty}
              questionIndex={questionIndex}
              sqIndex={sqIdx}
              questionPath={path}
              globalShowSolutions={globalShowSolutions}
              progress={progress}
              onAssess={onAssess}
              assessOptions={assessOptions}
              onSolutionOpen={onSolutionOpen}
              interactive={interactive}
              locked={locked}
              onReport={onReport}
            />
          ))}
        </div>
      )}
    </div>
  );
};

// =====================
// QUESTION EN LECTURE
// =====================

/** Question en variante « lecture » : numéro en marge, énoncé, puis sa barre et ses sous-questions. */
const ReadingQuestion: React.FC<QuestionRendererProps> = ({
  block, questionIndex, globalShowSolutions, progress, onAssess, assessOptions, onSolutionOpen, onHintOpen,
  interactive, isFirst = false, afterContext = false, locked = false, onReport,
}) => {
  const path = block.id;
  const subs = block.subQuestions ?? [];
  const canAssess = interactive && !!onAssess && !locked;
  const common = { locked, globalShow: globalShowSolutions, progress, onAssess, canAssess, assessOptions, onSolutionOpen, onHintOpen, onReport };
  return (
    <div id={subs.length ? undefined : questionAnchor(path)} className={`scroll-mt-24 ${isFirst ? '' : afterContext ? 'mt-6' : 'mt-8 sm:mt-10'}`}>
      <div className="group/q flex items-start gap-2.5 sm:gap-3">
        <span className="fd-qnum w-5 shrink-0 text-ink sm:w-6">{questionIndex}.</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-1">
            <div className="min-w-0 flex-1"><RenderContent content={block.content} /></div>
            {subs.length === 0 && <EnvoyerQuestionBouton group="q" path={path} />}
            {onReport && <ReportQuestionButton group="q" onClick={() => onReport(path)} />}
          </div>
          {subs.length === 0 && <ReadingQuestionBody path={path} points={block.points} difficulty={block.meta?.difficulty} hint={block.hint} solution={block.solution} {...common} />}
          {/* « Tout réussi » d'une question n'est pas repris ici : « Où en es-tu ? » (haut de page, rappel en bas) le fait pour tout le contenu. */}
          {subs.length > 0 && (
            <>
              {subs.map((sq, i) => {
                const sqPath = `${path}.${sq.id}`;
                return (
                  <div key={sq.id} id={questionAnchor(sqPath)} className="group/sq mt-5 flex items-start gap-2 scroll-mt-24 sm:gap-2.5">
                    <span className="fd-qnum w-7 shrink-0 text-ink-faint sm:w-8">{questionIndex}.{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-1">
                        <div className="min-w-0 flex-1"><RenderContent content={sq.content} /></div>
                        <EnvoyerQuestionBouton group="sq" path={sqPath} />
                        {onReport && <ReportQuestionButton group="sq" onClick={() => onReport(sqPath)} />}
                      </div>
                      <ReadingQuestionBody path={sqPath} points={sq.points} difficulty={sq.meta?.difficulty ?? block.meta?.difficulty} hint={sq.hint} solution={sq.solution} {...common} />
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/** Partie d'un contenu (rendu « lecture ») : titre en gras (police de LaTeX), barème, un filet. */
const ReadingSectionHeading: React.FC<{ block: ExerciseBlock; first: boolean }> = ({ block, first }) => (
  <div className={`mb-6 flex items-baseline justify-between gap-3 border-b border-line pb-2.5 ${first ? '' : 'mt-12'}`}>
    <div className="fd-paper min-w-0 font-semibold text-ink [&_p]:m-0">
      <TipTapRenderer content={block.content?.html || ''} />
    </div>
    {Number(block.points) > 0 && (
      <span className="shrink-0 rounded-full bg-gold-soft px-2.5 py-0.5 text-[12.5px] font-semibold text-gold-strong fd-nums">
        {formatPoints(Number(block.points))}
      </span>
    )}
  </div>
);

// =====================
// VARIANTE « FEUILLE » (27/11/2026)
// =====================
//
// Natsu : « que la carte soit comme le rendu final de l'impression PDF, avec les petits boutons voir la solution,
// voir l'indication […] on n'arrive pas à voir tout d'un seul coup ». Une ligne par question comme sur la feuille
// imprimée : numéro, énoncé, et dans la marge droite le barème et deux petites pastilles (indication, solution).
// Ce qu'on ouvre se déplie sous la question ; le résultat de l'auto-évaluation devient une marque dans la marge.

const SHEET_MARK: Partial<Record<AssessmentStatus, { icon: React.ElementType; cls: string; label: string }>> = {
  success: { icon: Check, cls: 'bg-brand-soft text-brand-hover', label: 'Réussi' },
  partial: { icon: Contrast, cls: 'bg-[#f2f1ee] text-ink', label: 'En partie' },
  review: { icon: RotateCcw, cls: 'bg-gold-soft text-gold-strong', label: 'À revoir' },
  failed: { icon: RotateCcw, cls: 'bg-gold-soft text-gold-strong', label: 'À revoir' },
};

const SheetPill: React.FC<{ on: boolean; onClick: () => void; label: string; tone: 'gold' | 'brand'; tour?: string; children: React.ReactNode }> = ({
  on, onClick, label, tone, tour, children,
}) => (
  <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }} aria-expanded={on} aria-label={label} title={label} data-tour={tour}
    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9 ${
      tone === 'gold'
        ? (on ? 'bg-gold-soft text-gold-strong ring-1 ring-gold-line' : 'text-ink-faint hover:bg-gold-soft hover:text-gold-strong focus-visible:ring-gold/40')
        : (on ? 'bg-brand-soft text-brand-hover ring-1 ring-brand-line' : 'text-brand-hover/80 hover:bg-brand-soft hover:text-brand-hover focus-visible:ring-brand/40')}`}>
    {children}
  </button>
);

const SheetLine: React.FC<{
  path: string; num: string; sub?: boolean; content?: ContentBlock; points?: number; difficulty?: string | null;
  hint?: ContentBlock; solution?: ContentBlock; locked: boolean; globalShow: boolean; progress?: ProgressData;
  onAssess?: AssessHandler; canAssess: boolean; assessOptions?: AssessmentStatus[];
  onSolutionOpen?: (path: string) => void; onHintOpen?: (path: string) => void; onReport?: (path: string) => void;
}> = ({ path, num, sub = false, content, points, difficulty, hint, solution, locked, globalShow, progress, onAssess, canAssess,
  assessOptions = DEFAULT_OPTIONS, onSolutionOpen, onHintOpen, onReport }) => {
  const hasSolution = Boolean(solution?.html) && !locked;
  const { shown, toggle, openedHere } = useSolutionState(path, globalShow, locked, onSolutionOpen);
  const hasHint = Boolean(hint?.html) && !locked;
  const [hintOpen, setHintOpen] = useState(false);
  const toggleHint = () => {
    if (!hintOpen) { trackAction('voir-indication'); onHintOpen?.(path); }
    setHintOpen(!hintOpen);
  };
  const hintShown = hasHint && hintOpen && !(hasSolution && shown);
  const current = progress?.[path]?.status;
  const mark = canAssess && current ? SHEET_MARK[current] : undefined;
  const assess = (s: AssessmentStatus, source: AssessSource) => onAssess?.(path, s, source);
  const report = onReport ? () => onReport(path) : undefined;
  const MarkIcon = mark?.icon;
  return (
    <div id={questionAnchor(path)} className={`group/q scroll-mt-24 ${sub ? 'fd-sheet-sub' : 'fd-sheet-q'}`}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2.5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-3">
        <span className={`fd-qnum shrink-0 ${sub ? 'text-ink-soft' : 'text-ink'}`}>{num}{sub ? '' : '.'}</span>
        <div className="min-w-0"><RenderContent content={content} /></div>
        {/* Marge : tout est aligné à droite (barème de largeur fixe, puis solution, indication) : les pastilles
            restent l'une sous l'autre d'une question à l'autre ; la difficulté passe devant. */}
        <div className="col-start-2 row-start-2 flex items-center justify-end gap-0.5 sm:col-start-3 sm:row-start-1 sm:pt-[3px]">
          <EnvoyerQuestionBouton group="q" path={path} />
          {report && <ReportQuestionButton group="q" onClick={report} />}
          {!locked && <QuestionDifficultyTag difficulty={difficulty} className="me-1" />}
          {MarkIcon && (
            <button type="button" onClick={(e) => { e.stopPropagation(); if (hasSolution && !shown) toggle(); }}
              title={t('Ton résultat : {label}', { label: t(mark!.label) })}
              className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${mark!.cls}`}>
              <MarkIcon className="h-3.5 w-3.5" aria-hidden />
            </button>
          )}
          {hasHint && <SheetPill on={hintShown} onClick={toggleHint} tone="gold" tour="indication" label={hintShown ? t('Masquer l’indication') : t('Indication')}><Lightbulb className="h-4 w-4" aria-hidden /></SheetPill>}
          {hasSolution && <SheetPill on={shown} onClick={toggle} tone="brand" tour="solution" label={shown ? t('Masquer la solution') : t('Voir la solution')}>{shown ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}</SheetPill>}
          <span className="ms-1 min-w-[4.4rem] text-end text-[0.75rem] leading-none text-ink-faint fd-nums">{points ? `(${formatPoints(points)})` : ''}</span>
        </div>
      </div>
      <div className={sub ? 'ms-9 sm:ms-10' : 'ms-6 sm:ms-7'}>
        {hintShown && <ReadingHint hint={hint!} />}
        {hasSolution && shown && (
          <ReadingSolution solution={solution} onReport={report}
            footer={canAssess ? <ReadingFound current={current} options={assessOptions} openedHere={openedHere} onAssess={assess}
              extra={report ? <ReportLink onReport={report} /> : undefined} /> : undefined} />
        )}
        {!hasSolution && canAssess && !locked && (
          <div className="mt-1.5"><ReadingAssess current={current} options={assessOptions} onPick={(s) => assess(s, 'question')} /></div>
        )}
        {hasHint && !hintShown && <FoldedSolution html={hint?.html} />}
        {hasSolution && !shown && <FoldedSolution html={solution?.html} />}
      </div>
    </div>
  );
};

/** Question en variante « feuille » : une ligne, ou une ligne de tête puis ses sous-questions (5.1, 5.2). */
const SheetQuestion: React.FC<QuestionRendererProps> = ({
  block, questionIndex, globalShowSolutions, progress, onAssess, assessOptions, onSolutionOpen, onHintOpen,
  interactive, locked = false, onReport,
}) => {
  const subs = block.subQuestions ?? [];
  const canAssess = interactive && !!onAssess && !locked;
  const common = { locked, globalShow: globalShowSolutions, progress, onAssess, canAssess, assessOptions, onSolutionOpen, onHintOpen, onReport };
  if (!subs.length) {
    return <SheetLine path={block.id} num={String(questionIndex)} content={block.content} points={block.points}
      difficulty={block.meta?.difficulty} hint={block.hint} solution={block.solution} {...common} />;
  }
  return (
    <div className="fd-sheet-q">
      <div className="flex items-start gap-2.5 sm:gap-3">
        <span className="fd-qnum shrink-0 text-ink">{questionIndex}.</span>
        <div className="min-w-0 flex-1"><RenderContent content={block.content} /></div>
      </div>
      <div className="ms-2 sm:ms-4">
        {subs.map((sq, i) => (
          <SheetLine key={sq.id} sub path={`${block.id}.${sq.id}`} num={`${questionIndex}.${i + 1}`} content={sq.content} points={sq.points}
            difficulty={sq.meta?.difficulty ?? block.meta?.difficulty} hint={sq.hint} solution={sq.solution} {...common} />
        ))}
      </div>
    </div>
  );
};

/** Partie en variante « feuille » : titre en gras à gauche, barème entre parenthèses à droite (comme le PDF). */
const SheetSectionHeading: React.FC<{ block: ExerciseBlock; first: boolean }> = ({ block, first }) => (
  <div className={`fd-paper flex items-baseline justify-between gap-3 ${first ? '' : 'mt-6'} mb-1.5`}>
    <div className="min-w-0 font-bold text-ink [&_p]:m-0"><TipTapRenderer content={block.content?.html || ''} /></div>
    {Number(block.points) > 0 && <span className="shrink-0 text-[13px] text-ink-faint fd-nums">({formatPoints(Number(block.points))})</span>}
  </div>
);

// =====================
// MAIN RENDERER
// =====================

export const ExerciseRenderer: React.FC<ExerciseRendererProps> = ({
  structure,
  progress,
  onAssess,
  onAssessMany,
  assessOptions,
  onSolutionOpen,
  onHintOpen,
  interactive = false,
  showAllSolutions = false,
  compact = true,
  locked = false,
  onReport,
  variant = 'default',
}) => {
  // Renvois : la numérotation de ce rendu, plus celle du devoir entier (« question B4 ») fournie par ExamView.
  const parent = useContext(RenvoisContext);
  const cibles = useMemo(() => new Map([...(parent ?? []), ...carteRenvois(structure, questionAnchor)]), [structure, parent]);
  const racine = useRef<HTMLDivElement>(null);
  useFormulesLarges(racine);
  if (!structure || !structure.blocks || structure.blocks.length === 0) {
    return (
      <div className="text-center text-ink-faint py-8">
        {t('Aucun contenu pour le moment.')}
      </div>
    );
  }

  const sheet = variant === 'sheet';
  const reading = variant === 'reading' || sheet;
  const isCompact = compact && !reading;
  const Question = sheet ? SheetQuestion : reading ? ReadingQuestion : QuestionRenderer;
  const Heading = sheet ? SheetSectionHeading : reading ? ReadingSectionHeading : SectionHeading;

  return (
    <RenvoisContext.Provider value={cibles}>
    <div ref={racine} className={isCompact ? 'content-compact-view fd-ltr bg-white rounded-xl border border-line' : sheet ? 'fd-read fd-sheet' : reading ? 'fd-read' : 'fd-ltr'}>
      {isCompact && <CompactStyles />}
      <div className={isCompact ? 'p-4' : ''}>
        {(() => {
          let qCount = 0;
          return structure.blocks.map((block, index) => {
            if (block.type === 'section') {
              qCount = 0;
              return <Heading key={block.id} block={block} first={index === 0} />;
            }
            if (block.type === 'context') {
              const prev = structure.blocks[index - 1];
              return (
                <div key={block.id} className={index === 0 ? '' : sheet ? (prev?.type === 'section' ? '' : 'mt-2.5') : reading ? (prev?.type === 'section' ? '' : 'mt-8 sm:mt-10') : 'mt-2'}>
                  <RenderContent content={block.content} />
                </div>
              );
            }
            qCount++;
            return (
              <Question
                key={block.id}
                block={block}
                questionIndex={qCount}
                globalShowSolutions={showAllSolutions}
                progress={progress}
                onAssess={onAssess}
                onAssessMany={onAssessMany}
                assessOptions={assessOptions}
                onSolutionOpen={onSolutionOpen}
                onHintOpen={onHintOpen}
                interactive={interactive}
                isFirst={index === 0 || (reading && structure.blocks[index - 1]?.type === 'section')}
                afterContext={structure.blocks[index - 1]?.type === 'context'}
                locked={locked}
                onReport={onReport}
              />
            );
          });
        })()}
      </div>
    </div>
    </RenvoisContext.Provider>
  );
};

export default ExerciseRenderer;
