/**
 * ContentDetail - Detail page for structured content (exercises, exams, lessons)
 * Uses the structured API endpoints
 *
 * 10/10/2026 : chargement après l'authentification, contenu et progression en parallèle, squelette au
 * lieu du spinner ; solution ouverte enregistrée (SolutionView, une fois par contenu) ; chaque
 * auto-évaluation dit d'où elle vient ; examen national rangé sous « Bac national », DS sous « Devoirs (DS) ».
 *
 * 11/10/2026 (refonte « encre et papier ») : une colonne de lecture sur le fond papier. En-tête calme (retour,
 * Enregistrer, PDF, ⋯ ; onglets soulignés), la feuille, puis, dans l'ordre où l'élève en a besoin : « Tu as
 * fini ? » (avant : en haut de page), pour continuer, la discussion. Plus de colonne de droite pour
 * l'exercice (progression en bas, chrono dans la barre de la feuille). Ranger dans une liste / un cahier :
 * depuis « Tu as fini ? » ou le menu ⋯ (fenêtres ici). Pendant une épreuve : ni onglets, ni suite, ni discussion.
 */

import { confirmer } from '@/lib/confirmer';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import {
  exerciseContentAPI,
  examContentAPI,
  lessonContentAPI,
} from '@/lib/api';
import { getQuestionStats, type QuestionStat } from '@/lib/api/statisticsApi';
import { QuestionStatsContext } from '@/components/content/viewer/questionStats';
import { assessQuestions, saveSessionScore, type AssessSource, type TimerSession } from '@/lib/api/contentItemApi';
import type { VoteValue } from '@/types';
import type { ContentExercise, ContentExam, ContentLesson, AssessmentStatus, Felt } from '@/types/content';
import { useAuth } from '@/contexts/AuthContext';
import { ChoixContacts } from '@/components/messages/parts';
import { SalleTravail } from '@/components/messages/SalleTravail';
import { messagerieApi, raisonRefus } from '@/lib/api/messagerieApi';
import { useAuthModal } from '@/components/auth/AuthController';
import { AMIS_ACTIF, isModerator, isTeacherOrAdmin } from '@/lib/features';
import { CopyContentDialog } from '@/components/content/viewer/CopyContentDialog';
import { useBreadcrumb } from '@/contexts/BreadcrumbContext';
import { ContentHeader } from '@/components/content/viewer/ContentHeader';
import { ContentMainCard } from '@/components/content/viewer/ContentMainCard';
import { CorrectionIAButton } from '@/components/content/viewer/CorrectionIAButton';
import { SessionHistoryModal } from '@/components/content/viewer/SessionHistoryModal';
import { ReportContentModal } from '@/components/content/viewer/ReportContentModal';
import { AIVerdictPanel } from '@/components/activity/AIVerdictPanel';
import { ContentComments, messageCount } from '@/components/discussions/ContentComments';
import { getDiscussions, type DiscussionPage } from '@/lib/api/discussionsApi';
import { ProposedSolutions } from '@/components/content/viewer/ProposedSolutions';
import { FinishPanel } from '@/components/content/viewer/FinishPanel';
import type { ContentTab } from '@/components/content/viewer/ContentHeader';
import { listProposedSolutions, type ProposedSolution } from '@/lib/api/proposedSolutionsApi';
import { usePageTimeTracker } from '@/hooks/usePageTimeTracker';
import { RevisionNudge } from '@/components/revision/RevisionNudge';
import { SignupBanner, SignupCard } from '@/components/auth/SignupPrompt';
import { AddToRevisionListModal } from '@/components/revision/AddToRevisionListModal';
import { AddToNotebookModal } from '@/components/notebook/AddToNotebookModal';
import { labelsFromContent } from '@/components/revision/RevisionLabelPicker';
import { EnvoyerQuestionContext, questionAnchor, type AssessChanges } from '@/components/content/viewer/ExerciseRenderer';
import { questionsCitables } from '@/lib/citations';
import { EnvoyerAmi, type AEnvoyer } from '@/components/messages/EnvoyerAmi';
import type { FlexibleExerciseStructure } from '@/components/content/editor/FlexibleExerciseEditor';
import { assessablePaths } from '@/lib/utils/contentHelpers';
import { trackAction } from '@/lib/usage';
import { recordHelp } from '@/lib/helpTracking';
import { SimilarContents } from '@/components/content/viewer/SimilarContents';
import { contentHub, DETAIL_MAX_WIDTH, levelFromState } from '@/components/content/viewer/pageHelpers';
import { filierePath, hubPath, slugify } from '@/lib/api/hubApi';
import { filiereBac } from '@/components/content/national/filieres';
import { studentLevelSlug } from '@/components/layout/nav';
import { t } from '@/i18n';
import toast from 'react-hot-toast';

type ContentItem = ContentExercise | ContentExam | ContentLesson;

type ContentType = 'exercise' | 'exam' | 'lesson';

type ContentAPI = typeof exerciseContentAPI | typeof examContentAPI | typeof lessonContentAPI;

const CONTENT_TYPE_CONFIG: Record<ContentType, {
  title: string;
  backLabel: string;
  deleteConfirm: string;
  basePath: string;
  api: ContentAPI;
}> = {
  exercise: {
    title: 'Exercice',
    backLabel: 'Retour aux exercices',
    deleteConfirm: 'Supprimer cet exercice ? C’est définitif.',
    basePath: '/exercises',
    api: exerciseContentAPI,
  },
  exam: {
    title: 'Examen',
    backLabel: 'Retour aux examens',
    deleteConfirm: 'Supprimer cet examen ? C’est définitif.',
    basePath: '/exams',
    api: examContentAPI,
  },
  lesson: {
    title: 'Leçon',
    backLabel: 'Retour aux leçons',
    deleteConfirm: 'Supprimer cette leçon ? C’est définitif.',
    basePath: '/lessons',
    api: lessonContentAPI,
  },
};

interface ContentDetailProps {
  contentType?: ContentType;
}

// Timer hook (enabled : élève connecté, les sessions sont à lui)
const useTimer = (contentId: string | undefined, contentType: ContentType, api: ContentAPI, enabled: boolean) => {
  const [timer, setTimer] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [sessionCount, setSessionCount] = useState(0);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const timerRef = useRef(timer);
  timerRef.current = timer;

  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isTimerRunning) {
      interval = setInterval(() => {
        setTimer(prev => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning]);

  // Load session count on mount
  useEffect(() => {
    const loadCount = async () => {
      if (!contentId || contentType === 'lesson' || !enabled) { setSessionCount(0); return; }
      try {
        const history = await api.getSessionHistory(contentId);
        setSessionCount(history.sessions?.length || 0);
      } catch {
        setSessionCount(0);
      }
    };
    loadCount();
  }, [contentId, contentType, api, enabled]);

  const startTimer = useCallback(() => {
    if (timerRef.current === 0) trackAction('chrono-demarre');
    setIsTimerRunning(true);
  }, []);
  const stopTimer = useCallback(() => setIsTimerRunning(false), []);
  const resetTimer = useCallback(() => {
    setIsTimerRunning(false);
    setTimer(0);
  }, []);

  const formatCurrentTime = useCallback(() => {
    const hours = Math.floor(timer / 3600);
    const minutes = Math.floor((timer % 3600) / 60);
    const seconds = timer % 60;
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }, [timer]);

  const saveSession = useCallback(async () => {
    if (timer > 0 && contentId && contentType !== 'lesson') {
      try {
        await api.saveTimerSession(contentId, timer, contentType === 'exam' ? 'exam' : 'study');
        // Reload count after save
        const history = await api.getSessionHistory(contentId);
        setSessionCount(history.sessions?.length || 0);
      } catch (err) {
        console.error('Failed to save session:', err);
        throw err;
      }
    }
  }, [timer, contentId, contentType, api]);

  const getSessionCount = useCallback(() => sessionCount, [sessionCount]);

  /** Épreuve d'examen terminée : sa durée est enregistrée comme session « exam » ; renvoie son id (pour la note). */
  const saveExamSession = useCallback(async (seconds: number) => {
    if (!contentId || contentType !== 'exam' || seconds <= 0) return null;
    const saved = await api.saveTimerSession(contentId, seconds, 'exam');
    setSessionCount((n) => n + 1);
    return saved?.id ?? saved?.session?.id ?? null;
  }, [contentId, contentType, api]);

  /** Note du passage, mise à jour pendant la correction. */
  const saveExamScore = useCallback(async (sessionId: string | number, score: number, maxScore: number) => {
    if (!contentId || contentType !== 'exam') return;
    await saveSessionScore(contentId, sessionId, score, maxScore);
  }, [contentId, contentType]);

  const loadHistory = useCallback(async () => {
    setShowHistoryModal(true);
  }, []);

  const fetchHistory = useCallback(async (): Promise<TimerSession[]> => {
    if (!contentId || contentType === 'lesson') return [];
    try {
      const history = await api.getSessionHistory(contentId);
      return history.sessions || [];
    } catch {
      return [];
    }
  }, [contentId, contentType, api]);

  return {
    timer,
    isTimerRunning,
    startTimer,
    stopTimer,
    resetTimer,
    formatCurrentTime,
    saveSession,
    getSessionCount,
    saveExamSession,
    saveExamScore,
    loadHistory,
    showHistoryModal,
    setShowHistoryModal,
    fetchHistory
  };
};

export const ContentDetail: React.FC<ContentDetailProps> = ({
  contentType = 'exercise',
}) => {
  const config = CONTENT_TYPE_CONFIG[contentType];
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  // Ancien lien de notification « ?commentaire=<id> » : ouvre l'onglet « Discussions » (voir tabFromUrl).
  const [searchParams, setSearchParams] = useSearchParams();
  const focusCommentId = searchParams.get('commentaire');
  // Salle de travail (13/11/2026) : « ?salle=<conversation> » ouvre le panneau du groupe à côté de la feuille.
  const salleParam = searchParams.get('salle');
  const salle = salleParam && /^\d+$/.test(salleParam) ? Number(salleParam) : null;
  const [choixGroupe, setChoixGroupe] = useState(false);
  const [aEnvoyer, setAEnvoyer] = useState<AEnvoyer | null>(null);
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { openModal, setInitialTab } = useAuthModal();
  const [showReport, setShowReport] = useState(false);
  // Signaler une erreur demande un compte (évite les signalements anonymes en masse).
  // path : question choisie depuis son drapeau (sinon l'élève la choisit dans la fenêtre).
  const [reportPath, setReportPath] = useState('');
  const openReport = (path?: string) => {
    if (!isAuthenticated) { setInitialTab('login'); openModal('signaler'); return; }
    trackAction('signaler-ouvert');
    setReportPath(typeof path === 'string' ? path : '');
    setShowReport(true);
  };

  // Ranger le contenu : liste de révision (exercice, examen) ou cahier (leçon), depuis « Tu as fini ? » ou « ⋯ ».
  const [collectOpen, setCollectOpen] = useState(false);
  const openCollect = () => {
    if (!isAuthenticated) { openModal(contentType === 'lesson' ? 'cahier' : 'liste'); return; }
    setCollectOpen(true);
  };

  const [content, setContent] = useState<ContentItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<'notfound' | 'error' | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [voteCount, setVoteCount] = useState(0);
  const [likeCounts, setLikeCounts] = useState({ likes: 0, dislikes: 0 });
  const [userVote, setUserVote] = useState<1 | -1 | 0>(0);
  const [activeTab, setActiveTab] = useState<ContentTab>('exercise');
  const [questionProgress, setQuestionProgress] = useState<Record<string, AssessmentStatus>>({});
  // Date de chaque auto-évaluation (serveur) : une épreuve d'examen refaite ne compte que les siennes.
  const [questionDates, setQuestionDates] = useState<Record<string, string>>({});
  const [savingSession, setSavingSession] = useState(false);
  const [completionStatus, setCompletionStatus] = useState<'success' | 'review' | null>(null);
  // Question ratée (ou exercice échoué) : proposer de le ranger dans « À revoir ».
  const [revisionNudge, setRevisionNudge] = useState(0);
  // La proposition « À revoir » attend une réponse : le ressenti attend son tour (une demande à la fois).
  const [nudgeAsking, setNudgeAsking] = useState(false);
  // Épreuve d'examen en cours : « Où en es-tu ? » est masqué (rien ne doit détourner de la copie).
  const [examRunning, setExamRunning] = useState(false);
  const [copying, setCopying] = useState(false);
  // Résultat donné pendant cette visite (pas celui chargé) : c'est là que le ressenti est demandé.
  const [statusChosen, setStatusChosen] = useState(false);
  useEffect(() => { setStatusChosen(false); }, [id]);
  // « Où en es-tu ? » en haut, rappel « Tu as fini ? » en bas : les suites du résultat (ressenti, contenu
  // suivant) vont dans le bloc où l'élève vient d'agir (en bas quand le résultat vient des questions).
  const [finishFrom, setFinishFrom] = useState<'top' | 'bottom'>('top');
  useEffect(() => { setFinishFrom('top'); }, [id]);

  // Statistics state
  // Réussite de la classe question par question (pastille à côté de chaque question) ; {} en attendant.
  const [questionStats, setQuestionStats] = useState<Record<string, QuestionStat>>({});

  // Session history state
  const [sessionHistory, setSessionHistory] = useState<TimerSession[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const timerHook = useTimer(id, contentType, config.api, isAuthenticated && !authLoading);

  // Page time tracking - automatic time tracking when viewing content
  usePageTimeTracker({
    contentType,
    contentId: id,
    enabled: isAuthenticated
  });

  // Chargement : on attend de savoir si l'élève est connecté (sinon tout se chargeait deux fois), puis
  // contenu et progression en parallèle. Une connexion en cours de route recharge sans squelette.
  const loadedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!id || authLoading) return;
    let alive = true;
    const fresh = loadedIdRef.current !== id;
    if (fresh) setIsLoading(true);
    setError(null);
    const wantProgress = isAuthenticated && contentType !== 'lesson';
    Promise.all([
      config.api.get(id),
      wantProgress ? config.api.getProgress(id).catch(() => null) : Promise.resolve(null),
    ])
      .then(([data, progress]) => {
        if (!alive) return;
        loadedIdRef.current = id;
        const d = data as ContentItem;
        setContent(d);
        setVoteCount(typeof d.vote_count === 'number' ? d.vote_count : 0);
        setLikeCounts({ likes: d.like_count ?? 0, dislikes: d.dislike_count ?? 0 });
        setUserVote(((d.user_vote ?? 0) as 1 | -1 | 0));
        setIsSaved(Boolean(d.user_save));
        setCompletionStatus(d.user_complete || null);
        completionRef.current = d.user_complete || null;

        const statuses: Record<string, AssessmentStatus> = {};
        const dates: Record<string, string> = {};
        for (const [path, v] of Object.entries(progress?.item_progress ?? {})) {
          if (v && typeof v === 'object' && 'status' in v) {
            statuses[path] = (v as { status: AssessmentStatus }).status;
            const at = (v as { assessed_at?: string }).assessed_at;
            if (at) dates[path] = at;
          }
        }
        progressRef.current = statuses;
        setQuestionProgress(statuses);
        setQuestionDates(dates);

        // Vue : un envoi par contenu et par jour depuis ce navigateur (le serveur dédoublonne aussi).
        if (fresh) {
          try {
            const key = `fidni:vue:${id}`;
            const last = Number(localStorage.getItem(key) || 0);
            if (Date.now() - last > 24 * 3600 * 1000) {
              localStorage.setItem(key, String(Date.now()));
              config.api.recordView(id).catch(() => {});
            }
          } catch {
            config.api.recordView(id).catch(() => {});
          }
        }
      })
      .catch((err) => {
        if (!alive) return;
        setError(err?.response?.status === 404 ? 'notfound' : 'error');
        console.error(err);
      })
      .finally(() => { if (alive) setIsLoading(false); });
    return () => { alive = false; };
  }, [id, config, isAuthenticated, authLoading, contentType, reloadKey]);

  // Onglet de l'adresse : « ?onglet=discussions » (/discussions, notifications), ou un ancien lien de notification vers
  // un commentaire (« ?commentaire= »). Suit l'adresse : une notification ouverte depuis cette page change d'onglet.
  const tabFromUrl: ContentTab = searchParams.get('onglet') === 'discussions' || focusCommentId ? 'discussions' : 'exercise';
  useEffect(() => { setActiveTab(tabFromUrl); }, [id, tabFromUrl]);

  // Commentaires de ce contenu : ceux de l'onglet « Commentaires » et le nombre de messages de sa pastille.
  const [comments, setComments] = useState<DiscussionPage | null>(null);
  const loadComments = useCallback(() => {
    if (!id) return;
    getDiscussions({ genre: 'commentaire', contenu: Number(id), niveau: 'tous' }).then(setComments).catch(() => {});
  }, [id]);
  useEffect(() => { setComments(null); loadComments(); }, [loadComments]);
  // Réussite de la classe : chargée avec la page, relue peu après chaque auto-évaluation (le serveur efface son cache).
  const loadQuestionStats = useCallback(() => {
    if (!id || contentType === 'lesson') return;
    getQuestionStats(id).then((r) => setQuestionStats(r.questions || {})).catch(() => {});
  }, [id, contentType]);
  useEffect(() => { setQuestionStats({}); loadQuestionStats(); }, [loadQuestionStats]);
  const statsTimer = useRef<number>();
  const refreshQuestionStats = () => {
    window.clearTimeout(statsTimer.current);
    statsTimer.current = window.setTimeout(loadQuestionStats, 700);
  };

  // Solutions des élèves : chargées tout de suite pour la pastille de l'onglet.
  const [proposedSolutions, setProposedSolutions] = useState<ProposedSolution[] | null>(null);
  const loadProposedSolutions = useCallback(async () => {
    if (!id || contentType === 'lesson') return;
    try {
      setProposedSolutions(await listProposedSolutions(id));
    } catch {
      setProposedSolutions([]);
    }
  }, [id, contentType]);
  useEffect(() => { loadProposedSolutions(); }, [loadProposedSolutions]);

  // Handle delete
  const handleDelete = async () => {
    if (!id || !content) return;
    if (!await confirmer(t(config.deleteConfirm), { action: t('Supprimer'), danger: true })) return;

    try {
      await config.api.delete(id);
      navigate(config.basePath);
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  // Handle vote
  const handleVote = async (value: VoteValue) => {
    if (!isAuthenticated) {
      openModal('vote');
      return;
    }
    if (!id) return;

    try {
      const response = await config.api.vote(id, value);
      setVoteCount(response.vote_count);
      if (typeof response.like_count === 'number') setLikeCounts({ likes: response.like_count, dislikes: response.dislike_count ?? 0 });
      setUserVote(response.user_vote as 1 | -1 | 0);
    } catch (err) {
      console.error('Vote failed:', err);
    }
  };

  // Handle save/unsave
  const handleSave = async () => {
    if (!isAuthenticated) {
      openModal('favori');
      return;
    }
    if (!id) return;

    try {
      setIsSaving(true);
      if (isSaved) {
        await config.api.unsave(id);
        setIsSaved(false);
      } else {
        await config.api.save(id);
        setIsSaved(true);
      }
    } catch (err) {
      console.error('Save toggle failed:', err);
    } finally {
      setIsSaving(false);
    }
  };

  // Solution ou indication ouverte, par question (13/10/2026) : journal de « Ma progression » (réussi sans aide ?) ;
  // une solution marque aussi le contenu « solution vue » (statistiques, onglet Activité, rattrapage). Les visiteurs
  // ne laissent pas de trace.
  const handleSolutionOpen = useCallback((path: string) => {
    if (!isAuthenticated || !id || contentType === 'lesson') return;
    recordHelp(id, path, 'solution');
  }, [isAuthenticated, id, contentType]);
  const handleHintOpen = useCallback((path: string) => {
    if (!isAuthenticated || !id || contentType === 'lesson') return;
    recordHelp(id, path, 'indice');
  }, [isAuthenticated, id, contentType]);

  // Auto-évaluation : un clic par question, « Tout réussi », et le résultat du contenu se déduit tout
  // seul quand toutes les questions sont évaluées (toutes réussies → Réussi, sinon → À revoir).
  const leafPaths = useMemo(
    () => (contentType === 'lesson' ? [] : assessablePaths(content?.structure as unknown as FlexibleExerciseStructure)),
    [content, contentType]);
  // Questions qu'on peut citer dans un commentaire (numérotation vue à l'écran).
  const questionsACiter = useMemo(
    () => (contentType === 'lesson' ? [] : questionsCitables(content?.structure)), [content, contentType]);
  const progressRef = useRef(questionProgress);
  progressRef.current = questionProgress;
  const completionRef = useRef(completionStatus);
  completionRef.current = completionStatus;

  // source : d'où vient l'évaluation (question, « Tout réussi », « Tu avais trouvé ? »).
  const applyAssessments = async (changes: AssessChanges, completion?: 'success' | 'review' | null, source: AssessSource = 'question') => {
    if (!isAuthenticated) { openModal('evaluer'); return; }
    if (!id) return;
    const before = progressRef.current;
    const beforeCompletion = completionRef.current;
    const next = { ...before };
    for (const [p, s] of Object.entries(changes)) {
      if (s) next[p] = s; else delete next[p];
    }
    let target = completion;
    if (target === undefined && leafPaths.length && leafPaths.every((p) => next[p])) {
      target = leafPaths.every((p) => next[p] === 'success') ? 'success' : 'review';
    }
    const sendCompletion = target !== undefined && target !== beforeCompletion;
    progressRef.current = next;
    setQuestionProgress(next);
    if (sendCompletion) {
      completionRef.current = target ?? null;
      setCompletionStatus(target ?? null);
      if (target) setStatusChosen(true);
      if (completion === undefined) setFinishFrom('bottom');
    }
    if (Object.values(changes).some((s) => s && s !== 'success')) setRevisionNudge((n) => n + 1);
    try {
      const r = await assessQuestions(id, changes, { source, ...(sendCompletion ? { completion: target } : {}) });
      refreshQuestionStats();
      if (r?.item_progress) {
        setQuestionDates(Object.fromEntries(Object.entries(r.item_progress)
          .filter(([, v]) => v?.assessed_at).map(([p, v]) => [p, String(v.assessed_at)])));
      }
    } catch (err) {
      console.error('Assessment failed:', err);
      setQuestionProgress((cur) => {
        const r = { ...cur };
        for (const p of Object.keys(changes)) {
          if (before[p]) r[p] = before[p]; else delete r[p];
        }
        progressRef.current = r;
        return r;
      });
      if (sendCompletion) {
        completionRef.current = beforeCompletion;
        setCompletionStatus(beforeCompletion);
      }
    }
  };

  // Re-cliquer le choix actif l'efface.
  const handleQuestionAssess = (path: string, status: AssessmentStatus, source: AssessSource = 'question') =>
    applyAssessments({ [path]: progressRef.current[path] === status ? null : status }, undefined, source);
  const handleAssessMany = (changes: AssessChanges, source: AssessSource = 'question') =>
    applyAssessments(changes, undefined, source);

  // « Où en es-tu ? » : « Tout réussi » coche toutes les questions (re-cliquer les efface) ;
  // « À revoir » ne touche qu'au résultat du contenu. Leçon : « Marquer comme lue ».
  const handleSetCompletion = async (status: 'success' | 'review' | null) => {
    if (!isAuthenticated) { openModal('evaluer'); return; }
    if (!id) return;
    if (leafPaths.length) {
      if (status === 'success') {
        trackAction('tout-reussi');
        await applyAssessments(Object.fromEntries(leafPaths.map((p) => [p, 'success'])), 'success', 'tout');
        return;
      }
      if (status === null && completionRef.current === 'success') {
        await applyAssessments(Object.fromEntries(leafPaths.map((p) => [p, null])), null);
        return;
      }
    }
    const prev = completionStatus;
    setCompletionStatus(status);
    if (status) setStatusChosen(true);
    if (status === 'review') setRevisionNudge((n) => n + 1);
    try {
      if (status === null) {
        await config.api.removeComplete(id);
      } else {
        await config.api.complete(id, status);
      }
    } catch (err) {
      console.error('Completion set failed:', err);
      setCompletionStatus(prev);
    }
  };

  // Save timer session
  const handleSaveSession = async () => {
    setSavingSession(true);
    try {
      await timerHook.saveSession();
      // Temps enregistré : le chrono repart de zéro (plus de double enregistrement).
      timerHook.resetTimer();
    } catch (err) {
      console.error('Failed to save session:', err);
    } finally {
      setSavingSession(false);
    }
  };

  // Load session history when modal opens
  useEffect(() => {
    const loadHistoryData = async () => {
      if (timerHook.showHistoryModal) {
        setLoadingHistory(true);
        const history = await timerHook.fetchHistory();
        setSessionHistory(history);
        setLoadingHistory(false);
      }
    };
    loadHistoryData();
  }, [timerHook.showHistoryModal, timerHook.fetchHistory]);

  // Delete session handler
  const handleDeleteSession = async (sessionId: string) => {
    if (!id || contentType === 'lesson') return;
    try {
      await config.api.deleteSession(id, sessionId);
      // Refresh history
      const history = await timerHook.fetchHistory();
      setSessionHistory(history);
    } catch (err) {
      console.error('Failed to delete session:', err);
      throw err;
    }
  };


  // Fil d'Ariane de la barre du haut : Section › Niveau › Chapitre (matière unique : pas de « Mathématiques »),
  // vers les pages de niveau et de chapitre, avec les mots du menu (Exercices, Leçons, Devoirs (DS), Bac
  // national). Un sujet du Bac national est rangé sous « Bac national » (et c'est cette entrée du menu qui
  // s'allume). Effacé en quittant la page.
  const { setCrumbs } = useBreadcrumb();
  const studentLevel = studentLevelSlug(user);
  // Niveau de la liste d'où l'on vient (contenu sur plusieurs niveaux), sinon celui de l'élève.
  const fromLevel = levelFromState(useLocation().state);
  useEffect(() => {
    if (!content) { setCrumbs(null); return; }
    const national = contentType === 'exam' && !!(content as ContentExam).is_national_exam;
    const section = config.basePath.replace(/^\//, '');
    const { level, chapter } = contentHub(content, fromLevel ?? studentLevel);
    const cl = level ?? content.class_levels?.[0];
    const chap = chapter ?? content.chapters?.[0];
    const query = (f: Record<string, string | undefined>) => {
      const p = new URLSearchParams();
      Object.entries(f).forEach(([k, v]) => { if (v) p.set(k, v); });
      return p.toString();
    };
    const crumbs: { label: string; to?: string }[] = [];
    if (national) {
      // Bac national par filière (15/12/2026) : Bac national › 2ème Bac SM › 2024 (les sujets de cette année
      // dans la filière). Sans filière connue : Bac national › Bac 2024, comme avant.
      const year = (content as ContentExam).national_year;
      const lv = content.class_levels?.find((l) => filiereBac(l.name));
      crumbs.push({ label: t('Bac national'), to: '/exams/nationaux' });
      if (lv) {
        const path = filierePath(slugify(lv.name));
        crumbs.push({ label: lv.name, to: path });
        if (year) crumbs.push({ label: String(year), to: `${path}?dateStart=${year}&dateEnd=${year}` });
      } else {
        crumbs.push(year ? { label: t('Bac {year}', { year }), to: `/exams/nationaux/${year}` }
          : { label: t('Année non précisée'), to: '/exams/nationaux/aucune' });
      }
    } else {
      const sectionLabel = contentType === 'exercise' ? t('Exercices') : contentType === 'exam' ? t('Devoirs (DS)') : t('Leçons');
      // Élève qui a indiqué sa classe : la rubrique le renverrait dans le dossier de son niveau (élément suivant du
      // fil) ; « ?niveau=tous » montre les dossiers de tous les niveaux.
      const sectionTo = studentLevel ? `${config.basePath}?niveau=tous` : config.basePath;
      crumbs.push({ label: sectionLabel, to: sectionTo });
      if (cl) crumbs.push({ label: cl.name, to: level ? hubPath(section, level.slug) : `${config.basePath}?${query({ classLevels: String(cl.id) })}` });
      if (chap) {
        crumbs.push({
          label: chap.name,
          to: level && chapter ? hubPath(section, level.slug, chapter.slug)
            : `${config.basePath}?${query({ classLevels: cl ? String(cl.id) : undefined, chapters: String(chap.id) })}`,
        });
      }
    }
    setCrumbs(crumbs, national ? '/exams/nationaux' : config.basePath);
    return () => setCrumbs(null);
  }, [content, contentType, config.basePath, setCrumbs, studentLevel, fromLevel]);

  if (isLoading || (authLoading && !content)) {
    return <DetailSkeleton maxWidth={DETAIL_MAX_WIDTH[contentType]} />;
  }

  if (error || !content) {
    return (
      <div className="min-h-screen bg-paper px-4 pt-12 sm:pt-16">
        <div className="mx-auto max-w-md rounded-2xl border border-line bg-white p-8 text-center" role="alert">
          <p className="fd-display text-[20px] text-ink">
            {error === 'error' ? t('Ce contenu n’a pas pu être chargé.') : t('Ce contenu n’existe pas ou a été retiré.')}
          </p>
          {error === 'error' && <p className="mt-1.5 text-[13.5px] text-ink-faint">{t('Vérifie ta connexion et réessaie.')}</p>}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {error === 'error' && (
              <button type="button" className="fd-btn-primary inline-flex min-h-10" onClick={() => setReloadKey((k) => k + 1)}>{t('Réessayer')}</button>
            )}
            <Link to={config.basePath} className={`${error === 'error' ? 'fd-btn-ghost' : 'fd-btn-primary'} inline-flex min-h-10`}>
              {t(config.backLabel)}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isAuthor = user && content.author?.id === user.id;
  const isLesson = contentType === 'lesson';
  // Questions évaluées : réussies, et à revoir (« En partie » et anciens « Échoué » compris).
  const successCount = leafPaths.filter((p) => questionProgress[p] === 'success').length;
  const assessedCount = leafPaths.filter((p) => questionProgress[p]).length;
  const finishProps = (placement: 'top' | 'bottom') => ({
    placement,
    followUps: finishFrom === placement,
    content,
    contentType,
    completionStatus,
    onSetCompletion: (status: 'success' | 'review' | null) => { setFinishFrom(placement); handleSetCompletion(status); },
    progress: { assessed: assessedCount, total: leafPaths.length, success: successCount, review: assessedCount - successCount },
    statusChosen,
    canAsk: !nudgeAsking,
    onFelt: (felt: Felt | null) => setContent((prev) => (prev ? { ...prev, felt } as ContentItem : prev)),
  });

  // Sous la feuille, dans l'ordre où l'élève en a besoin.
  const afterSheet = (
    <>
      {/* « Ce sujet te résiste ? » : carte ici sur téléphone, en bas à droite sur ordinateur. */}
      {isAuthenticated && !isLesson && id && (
        <RevisionNudge contentId={id} trigger={revisionNudge} kind={contentType} onAskingChange={setNudgeAsking} />
      )}
      {/* Rappel en fin de feuille (le bandeau « Où en es-tu ? » est en haut). */}
      {isAuthenticated && !examRunning && <FinishPanel key={`${content.id}-bas`} {...finishProps('bottom')} onCollect={openCollect} />}
      {!examRunning && id && <SimilarContents key={id} contentId={id} />}
      {/* Visiteur : ce qu'un compte apporterait, au moment où l'élève finit (l'examen le dit dans « Ta copie »). */}
      {!isAuthenticated && contentType !== 'exam' && (
        <SignupCard title={isLesson ? t('Garde tes leçons') : t('Suis ta progression')} tour="detail-inscription" benefits={false}
          text={isLesson
            ? t('Avec un compte, tu marques les leçons lues et tu les ranges dans ton cahier de cours.')
            : t('Avec un compte, tu vois ce que tu réussis et ce qu’il faut revoir.')} />
      )}
    </>
  );

  // Envoyer une question précise à un ami (pas pendant une épreuve).
  const envoyerQuestion = AMIS_ACTIF && isAuthenticated && !examRunning
    ? (path: string) => setAEnvoyer({ genre: 'question', id: content.id, ancre: questionAnchor(path) }) : null;
  // Clic sur une citation dans un commentaire : retour à l'énoncé, la question montrée et mise en valeur.
  const voirQuestion = (path: string) => {
    setActiveTab('exercise');
    let essais = 0;
    const montrer = () => {
      const cible = document.getElementById(questionAnchor(path));
      if (!cible) { if (essais++ < 20) window.setTimeout(montrer, 60); return; }
      const calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      cible.scrollIntoView({ block: 'center', behavior: calme ? 'auto' : 'smooth' });
      cible.classList.add('fd-cible');
      window.setTimeout(() => cible.classList.remove('fd-cible'), 2600);
    };
    window.setTimeout(montrer, 60);
  };
  return (
    <EnvoyerQuestionContext.Provider value={envoyerQuestion}>
    <div className="min-h-screen bg-paper pb-24">
      {copying && <CopyContentDialog content={content} kind={contentType} onClose={() => setCopying(false)} />}
      {/* Titre de l'onglet (le serveur envoie déjà le même titre aux moteurs de recherche : config/seo.py). */}
      <Helmet>
        <title>{`${content.title} – ${config.title} | Fidni`}</title>
        <meta name="description" content={isLesson
          ? `Leçon de maths : ${content.title}. Définitions, théorèmes, méthodes et exemples, programme marocain, sur Fidni.`
          : `${config.title} de maths : ${content.title}. Énoncé et solution détaillée étape par étape, programme marocain, sur Fidni.`} />
        <link rel="canonical" href={`https://fidni.fr${config.basePath}/${content.id}`} />
      </Helmet>
      {/* Exercice : une colonne de lecture ; examen et leçon : la feuille et sa colonne (copie, sommaire).
          Largeur calculée pour que la feuille ait les proportions de la feuille A4 imprimée (pageHelpers). */}
      <div className="mx-auto w-full px-4 pt-3 sm:pt-6 md:px-8" style={{ maxWidth: DETAIL_MAX_WIDTH[contentType] }}>
        <ContentHeader
          content={content}
          contentType={contentType}
          isSaved={isSaved}
          isSaving={isSaving}
          onToggleSave={handleSave}
          isAuthor={!!isAuthor || isModerator(user)}
          onDelete={handleDelete}
          onPrint={() => navigate(`${config.basePath}/${content.id}/pdf`)}
          onCopy={isTeacherOrAdmin(user) && !examRunning ? () => setCopying(true) : undefined}
          onReport={openReport}
          activeTab={activeTab}
          onTabChange={(tab) => {
            if (tab === 'proposals') trackAction('onglet-solutions');
            setActiveTab(tab);
          }}
          basePath={config.basePath}
          solutionCount={proposedSolutions?.length ?? 0}
          commentCount={messageCount(comments)}
          onCollect={openCollect}
          sessionCount={isLesson ? 0 : timerHook.getSessionCount()}
          onOpenHistory={isLesson ? undefined : timerHook.loadHistory}
          hideTabs={examRunning}
          onTogether={AMIS_ACTIF && isAuthenticated && !salle ? () => setChoixGroupe(true) : undefined}
          onEnvoyer={AMIS_ACTIF && isAuthenticated && !examRunning ? () => setAEnvoyer({ genre: 'contenu', id: content.id }) : undefined}
        />

        {/* « Où en es-tu ? » : en haut, au-dessus de la feuille (pas pendant l'épreuve). */}
        {activeTab === 'exercise' && isAuthenticated && !examRunning && (
          <div className="mb-5 sm:mb-6"><FinishPanel key={`${content.id}-haut`} {...finishProps('top')} /></div>
        )}

        {activeTab === 'exercise' && (
          <QuestionStatsContext.Provider value={isLesson ? null : questionStats}>
          <ContentMainCard
            content={content}
            contentType={contentType}
            voteCount={voteCount}
            likeCount={likeCounts.likes}
            dislikeCount={likeCounts.dislikes}
            userVote={userVote}
            onVote={handleVote}
            isAuthenticated={isAuthenticated}
            timer={timerHook.timer}
            isTimerRunning={timerHook.isTimerRunning}
            startTimer={timerHook.startTimer}
            stopTimer={timerHook.stopTimer}
            resetTimer={timerHook.resetTimer}
            saveSession={handleSaveSession}
            formatCurrentTime={timerHook.formatCurrentTime}
            getSessionCount={timerHook.getSessionCount}
            loadHistory={timerHook.loadHistory}
            saving={savingSession}
            questionProgress={questionProgress}
            questionDates={questionDates}
            onQuestionAssess={handleQuestionAssess}
            onAssessMany={handleAssessMany}
            onSaveExamSession={isAuthenticated ? timerHook.saveExamSession : undefined}
            onSaveExamScore={isAuthenticated ? timerHook.saveExamScore : undefined}
            onSolutionOpen={handleSolutionOpen}
            onHintOpen={handleHintOpen}
            onReport={openReport}
            onExamAttemptChange={setExamRunning}
          >
            {afterSheet}
          </ContentMainCard>
          </QuestionStatsContext.Provider>
        )}

        {/* « Corriger ma copie » : bouton flottant en bas à droite d'un examen, pour les administrateurs et les personnes
            autorisées seulement (le bouton se cache tout seul sinon). */}
        {activeTab === 'exercise' && isAuthenticated && id && contentType === 'exam' && !examRunning && (
          <CorrectionIAButton contentId={id} enabled />
        )}

        {/* Avis de l'IA sur le contenu (administrateurs) : sous la feuille, depuis la fin de l'onglet Activité. */}
        {activeTab === 'exercise' && user?.is_superuser && id && !isLesson && !examRunning && (
          <div className="mt-6 max-w-3xl"><AIVerdictPanel contentId={id} /></div>
        )}

        {activeTab === 'proposals' && !isLesson && id && (
          <div className="max-w-3xl">
            <ProposedSolutions
              contentId={id}
              solutions={proposedSolutions}
              isAuthenticated={isAuthenticated}
              onRequireLogin={() => openModal('solution')}
              onChanged={loadProposedSolutions}
            />
          </div>
        )}

        {activeTab === 'discussions' && id && (
          <div className="max-w-3xl">
            <ContentComments contentId={Number(id)} page={comments} onChanged={loadComments} questions={questionsACiter}
              onVoirQuestion={voirQuestion} />
          </div>
        )}
      </div>

      <SignupBanner contentId={id} />

      {AMIS_ACTIF && isAuthenticated && <EnvoyerAmi envoi={aEnvoyer} onClose={() => setAEnvoyer(null)} />}
      {/* Travailler à plusieurs : choisir des abonnés mutuels, puis la salle s'ouvre ici. */}
      {AMIS_ACTIF && isAuthenticated && (
        <ChoixContacts open={choixGroupe} onClose={() => setChoixGroupe(false)} titre={t('Faire ce sujet avec des amis')} action={t('Inviter')}
          sousTitre={t('Choisis jusqu’à 5 amis (vous vous suivez tous les deux).')}
          aide={(
            <ol className="mb-4 space-y-2 rounded-xl bg-[#f7f6f3] p-3.5 text-[13.5px] leading-snug text-ink">
              {[t('Ils reçoivent l’invitation dans leurs notifications.'), t('Chacun fait le sujet sur sa propre feuille.'), t('Vous voyez à quelle question est chacun.')].map((x, i) => (
                <li key={i} className="flex gap-2.5"><span className="fd-nums inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-[11.5px] font-semibold text-white">{i + 1}</span>{x}</li>
              ))}
            </ol>
          )}
          onValider={async (noms) => {
            try {
              const c = await messagerieApi.creer(noms, { contenu: content.id, groupe: true });
              setChoixGroupe(false);
              const next = new URLSearchParams(searchParams);
              next.set('salle', String(c.id));
              setSearchParams(next);
              toast.success(t('Invitation envoyée.'));
            } catch (e) { toast.error(raisonRefus(e, t('Invitation impossible pour le moment.'))); }
          }} />
      )}
      {AMIS_ACTIF && isAuthenticated && salle && user && (
        <SalleTravail conversation={salle} contenu={content.id} moi={Number(user.id)} onFermer={() => {
          const next = new URLSearchParams(searchParams);
          next.delete('salle');
          setSearchParams(next, { replace: true });
        }} />
      )}

      <ReportContentModal
        isOpen={showReport}
        onClose={() => setShowReport(false)}
        contentId={content.id}
        contentTitle={content.title}
        contentType={contentType}
        structure={content.structure}
        initialPath={reportPath}
      />

      {/* Ranger : liste de révision ou cahier de cours. */}
      {!isLesson && (
        <AddToRevisionListModal
          isOpen={collectOpen}
          onClose={() => setCollectOpen(false)}
          contentType={contentType}
          contentId={Number(content.id)}
          contentTitle={content.title}
          contentLabels={labelsFromContent(content)}
        />
      )}
      {isLesson && (
        <AddToNotebookModal
          isOpen={collectOpen}
          onClose={() => setCollectOpen(false)}
          lessonId={String(content.id)}
          lessonTitle={content.title}
          lessonChapters={content.chapters?.map((ch) => ({ id: String(ch.id), name: ch.name })) ?? []}
          lessonSubject={content.subject ? { id: content.subject.id, name: content.subject.name } : null}
          lessonLevels={(content.class_levels || []).map((l) => ({ id: l.id, name: l.name }))}
        />
      )}

      {/* Temps et passages enregistrés */}
      <SessionHistoryModal
        isOpen={timerHook.showHistoryModal}
        onClose={() => timerHook.setShowHistoryModal(false)}
        sessions={sessionHistory}
        isLoading={loadingHistory}
        onDeleteSession={handleDeleteSession}
      />
    </div>
    </EnvoyerQuestionContext.Provider>
  );
};

/** Forme de la page pendant le chargement (en-tête, feuille, trois questions). */
const DetailSkeleton: React.FC<{ maxWidth: number }> = ({ maxWidth }) => (
  <div className="min-h-screen bg-paper" aria-busy="true" aria-label={t('Chargement')}>
    <div className="mx-auto w-full animate-pulse px-4 pt-3 sm:pt-6 md:px-8" style={{ maxWidth }}>
      <div className="flex items-center justify-between">
        <div className="h-4 w-28 rounded bg-[#efece6]" />
        <div className="flex gap-2"><div className="h-9 w-9 rounded-xl bg-[#f2f1ee]" /><div className="h-9 w-9 rounded-xl bg-[#f2f1ee]" /></div>
      </div>
      <div className="mt-5 h-3 w-40 rounded bg-[#efe6d2]" />
      <div className="mt-3 h-8 w-4/5 max-w-xl rounded bg-[#efece6]" />
      <div className="mt-3 h-4 w-48 rounded bg-[#f2f1ee]" />
      <div className="mt-7 h-px w-full bg-line" />
      <div className="mt-6 rounded-3xl border border-line bg-white">
        <div className="h-[52px] border-b border-line bg-[#fcfbf9]" />
        <div className="space-y-8 px-4 py-7 sm:px-10 sm:py-9">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2.5">
              <div className="h-4 w-full rounded bg-[#f2f1ee]" />
              <div className="h-4 w-11/12 rounded bg-[#f2f1ee]" />
              <div className="h-4 w-2/3 rounded bg-[#f2f1ee]" />
              <div className="h-9 w-40 rounded-full bg-[#f5f4f1]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

export default ContentDetail;
