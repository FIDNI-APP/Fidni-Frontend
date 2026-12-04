/**
 * « Ajouter un contenu » — assistant en 3 étapes (refonte du 11/10/2026 ; l'ancienne page demandait niveaux,
 * matière, sous-domaines, chapitres et théorèmes avant même d'écrire, et personne ne s'en servait).
 *
 *   1. Le contenu : type, titre, niveau, chapitre (matière et sous-domaine déduits du chapitre), difficulté ;
 *      établissement d'origine et théorèmes dans « Plus d'options ».
 *   2. Écrire (refonte du 04/12/2026) : la feuille au centre, on écrit dessus ; un clic sur un élément l'ouvre dans
 *      le panneau de droite (barème, difficulté, théorèmes, indication, solution, déplacer, supprimer) ; le « + » de
 *      la marge et la barre « Ajouter » insèrent juste après l'élément choisi ; « Plein écran » = tout le document.
 *      (L'ancienne « vue formulaire » est supprimée : il fallait trop descendre pour retrouver une question.)
 *   3. Vérifier et publier : récapitulatif, points à revoir (formules, solutions manquantes), aperçu complet.
 *
 * Un contenu nouveau est gardé en brouillon dans ce navigateur au fil de l'écriture (repris au retour).
 * Sert aussi à modifier un contenu (ouvert directement sur « Écrire »), et à partir d'une COPIE d'un contenu
 * (03/12/2026, « Faire une copie » sur sa page : état `copie`) : un nouveau contenu, l'original ne change pas.
 *
 * Pendant l'écriture : le panneau MiniMath à droite (administrateurs) et la mise en page de la feuille (en-tête,
 * bordure), la même que celle de la feuille PDF.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, CornerDownRight, FileJson, FileText, GraduationCap, Heading, ListPlus, Loader2, Plus,
  LayoutTemplate, Maximize2, Minimize2, Search, Text, X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api/apiClient';
import { getClassLevels, getSubjects } from '@/lib/api';
import {
  chaptersFor, saveContent, saveDraftEdition, theoremsFor, type ChapterOption, type TheoremOption, type WizardContentType,
} from '@/lib/api/contentWriteApi';
import type { ExerciseBlock, FlexibleExerciseStructure } from '@/components/content/editor/FlexibleExerciseEditor';
import type { FlexibleLessonStructure, SectionBlock } from '@/components/content/editor/FlexibleLessonEditor';
import { newQuestion, newSection } from '@/components/content/wizard/QuestionsEditor';
import { newLessonSection } from '@/components/content/wizard/LessonSectionsEditor';
import ExerciseRenderer from '@/components/content/viewer/ExerciseRenderer';
import { LessonReader } from '@/components/content/viewer/LessonReader';
import { ReadingStyles } from '@/components/content/viewer/ReadingStyles';
import { SchoolPicker, type SchoolValue } from '@/components/common/SchoolPicker';
import { JsonImportModal } from '@/components/common/JsonImportModal';
import { SharedToolbarProvider, SharedToolbarSlot } from '@/components/editor/SharedToolbar';
import { PleinEcranDocument } from '@/components/editor/pleinEcranDocument';
import { useRailReplie } from '@/components/layout/railReplie';
import EditionPanel from '@/components/paper/EditionPanel';
import { inserer, insererLecon, type Ajout, type Selection } from '@/components/paper/edition';
import { checkStructureMath } from '@/lib/mathCheck';
import SheetEditor from '@/components/paper/SheetEditor';
import { documentToPrefill, type ContentPrefill } from '@/pages/documents/publishDraft';
import { loadSerie, nextInSerie, stopSerie } from '@/pages/documents/serie';
import type { ClassLevelModel, SubjectModel } from '@/types';
import { canCreateContent, canUseMiniMath } from '@/lib/features';
import { MiniMathDock, useMiniMathDockOpen } from '@/components/editor/minimath/MiniMathDock';
import { miniMathDock } from '@/components/editor/minimath/dock';

import { LayoutPicker } from '@/components/paper/sheetLayouts';
import { useSheetLayoutPrefs } from '@/components/paper/paperPrefs';
import { FloatingPanel } from '@/components/ui/FloatingPanel';
import { t } from '@/i18n';

type Difficulty = 'easy' | 'medium' | 'hard';

const TYPES: { key: WizardContentType; label: string; hint: string; base: string }[] = [
  { key: 'exercise', label: 'Exercice', hint: 'Quelques questions sur un chapitre.', base: '/exercises' },
  { key: 'exam', label: 'Devoir ou examen', hint: 'Un sujet en plusieurs exercices, avec durée et barème.', base: '/exams' },
  { key: 'lesson', label: 'Leçon', hint: 'Un cours en parties : définitions, théorèmes, méthodes.', base: '/lessons' },
];
const DIFFICULTIES: { key: Difficulty; label: string }[] = [
  { key: 'easy', label: 'Facile' }, { key: 'medium', label: 'Moyen' }, { key: 'hard', label: 'Difficile' },
];
const DURATIONS = [60, 90, 120, 180, 240];
const STEPS = ['Le contenu', 'Écrire', 'Vérifier et publier'];

interface Draft {
  type: WizardContentType;
  title: string;
  difficulty?: Difficulty;
  levelIds: number[];
  subjectId: number | null;
  chapterIds: number[];
  theoremIds: number[];
  school: SchoolValue;
  durationMinutes: number | null;
  isNationalExam: boolean;
  nationalYear: number | null;
  blocks: ExerciseBlock[];
  sections: SectionBlock[];
}

const starter = (type: WizardContentType): Draft => ({
  type, title: '', difficulty: undefined, levelIds: [], subjectId: null, chapterIds: [], theoremIds: [],
  school: { id: null, name: '' }, durationMinutes: type === 'exam' ? 120 : null, isNationalExam: false, nationalYear: null,
  blocks: type === 'exam' ? [newSection(1), newQuestion()] : [newQuestion()],
  sections: [newLessonSection()],
});

const text = (html?: string) => (html || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
const fmtDuration = (m: number) => (m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`);

/** Structure enregistrée : sans les indications ni solutions laissées vides. */
function buildStructure(d: Draft): FlexibleExerciseStructure | FlexibleLessonStructure {
  if (d.type === 'lesson') return { version: '1.0', sections: d.sections };
  const clean = <T extends { hint?: { html?: string }; solution?: { html?: string } }>(x: T): T => {
    const out = { ...x };
    if (!text(out.hint?.html)) delete out.hint;
    if (!text(out.solution?.html)) delete out.solution;
    return out;
  };
  return {
    version: '2.1',
    blocks: d.blocks.map((b) => (b.type === 'question'
      ? { ...clean(b), subQuestions: (b.subQuestions || []).map(clean) }
      : b)),
  } as FlexibleExerciseStructure;
}

// Un seul brouillon de contenu nouveau par compte (son type en fait partie).
const draftKey = (userId: string | number) => `fidni:brouillon-contenu:${userId}`;

// Série de TD : un assistant neuf pour chaque exercice (clé = rang dans la série).
export const ContentWizard: React.FC<{ contentType?: WizardContentType }> = (props) => {
  const serie = (useLocation().state as { serie?: { index: number } } | null)?.serie;
  return <WizardPage key={serie ? `serie-${serie.index}` : 'contenu'} {...props} />;
};

const WizardPage: React.FC<{ contentType?: WizardContentType }> = ({ contentType = 'exercise' }) => {
  // brouillonId : un brouillon de Pilotage › À valider, modifié ici avant sa publication (15/10/2026).
  const { id, brouillonId } = useParams<{ id: string; brouillonId: string }>();
  const ficheCle = new URLSearchParams(useLocation().search).get('fiche');
  const editing = !!id || !!brouillonId;
  const navigate = useNavigate();
  const { user, isLoading: authLoading } = useAuth();

  const openOnCopy = !!(useLocation().state as { copie?: unknown } | null)?.copie;
  const [step, setStep] = useState(editing || openOnCopy ? 1 : 0);
  // « Publier sur FIDNI » depuis Mes documents : le document arrive découpé (questions, parties).
  const navState = useLocation().state as { prefill?: ContentPrefill; serie?: { index: number }; copie?: { id: string | number; title: string } } | null;
  const prefill = navState?.prefill;
  const [copie] = useState(() => (!editing && navState?.copie ? navState.copie : null));
  const [importedFrom] = useState(() => (!editing && prefill ? prefill.from : null));
  // Série de TD en cours (exercice publié l'un après l'autre).
  const [serie] = useState(() => {
    const s = !editing && navState?.serie ? loadSerie() : null;
    return s && s.index === navState?.serie?.index ? s : null;
  });
  const [d, setD] = useState<Draft>(() => {
    if (editing || !prefill) return starter(contentType);
    const base = starter(prefill.type);
    return {
      ...base, ...(serie?.carry ?? {}),
      title: prefill.title.slice(0, 200), durationMinutes: prefill.durationMinutes ?? base.durationMinutes,
      blocks: prefill.blocks?.length ? prefill.blocks : base.blocks, sections: prefill.sections?.length ? prefill.sections : base.sections,
    };
  });
  const patch = (p: Partial<Draft>) => setD((prev) => ({ ...prev, ...p }));
  const dRef = useRef(d);
  dRef.current = d;
  /** Ajoute après `apres` (le « + » de la marge, le panneau, la barre) ; le curseur va dans le nouvel élément. */
  const insererIci = useCallback((apres: Selection, quoi: Ajout | 'partie' | 'sous-partie', debut = false) => {
    const cur = dRef.current;
    if (cur.type === 'lesson') {
      if (quoi !== 'partie' && quoi !== 'sous-partie') return;
      const r = insererLecon(cur.sections, apres, quoi === 'partie' ? 'section' : 'sub');
      setD((prev) => ({ ...prev, sections: r.sections }));
      setSelection(r.sel);
      setFocusKey(r.sel ? r.sel.sub ?? r.sel.id : null);
      return;
    }
    if (quoi === 'partie' || quoi === 'sous-partie') return;
    const r = inserer(cur.blocks, apres, quoi, debut);
    setD((prev) => ({ ...prev, blocks: r.blocks }));
    setSelection(r.sel);
    setFocusKey(r.sel ? r.sel.sub ?? r.sel.id : null);
  }, []);
  /** Choisir un élément ; `aller` : la feuille défile jusqu'à lui (plan, panneau). */
  const choisir = useCallback((sel: Selection, aller = false) => {
    setSelection(sel);
    if (aller && sel) {
      window.requestAnimationFrame(() => document.querySelector(`[data-pg-row="${sel.sub ?? sel.id}"]`)
        ?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    }
  }, []);
  const [loading, setLoading] = useState(editing || !!copie);
  const [restored, setRestored] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false); // « Suivant » cliqué : les champs manquants s'affichent
  const [showJson, setShowJson] = useState(false);
  // Écrire (04/12/2026) : élément ouvert dans le panneau, curseur à poser, document en plein écran.
  const [selection, setSelection] = useState<Selection>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [plein, setPlein] = useState(false);
  // Hauteur de la barre d'outils collée en haut : le panneau de droite commence juste dessous.
  const barreRef = useRef<HTMLDivElement>(null);
  const [barreH, setBarreH] = useState(120);
  useEffect(() => {
    const el = barreRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setBarreH(Math.round(el.getBoundingClientRect().height)));
    ro.observe(el);
    return () => ro.disconnect();
  });
  const [sheetOnePage, setSheetOnePage] = useState(true);
  const [sheetSolutions, setSheetSolutions] = useState(false);
  const [sheetInfo, setSheetInfo] = useState<{ pages: number; printPages: number; density: number } | null>(null);

  const [levels, setLevels] = useState<ClassLevelModel[]>([]);
  const [subjects, setSubjects] = useState<SubjectModel[]>([]);
  const [chapters, setChapters] = useState<ChapterOption[]>([]);
  const [chapterQuery, setChapterQuery] = useState('');
  const [theorems, setTheorems] = useState<TheoremOption[]>([]);
  const [moreOpen, setMoreOpen] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<HTMLButtonElement>(null);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const sheetLayout = useSheetLayoutPrefs(user ? String(user.id) : 'guest');
  const dockOpen = useMiniMathDockOpen();
  // Grand écran : MiniMath est un onglet du panneau de droite ; ailleurs, son panneau habituel.
  const [grand, setGrand] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const f = () => setGrand(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  const avecMiniMath = canUseMiniMath(user);
  // Écrire : menu de gauche replié pour laisser la place à la feuille et au panneau.
  useRailReplie(step === 1);

  const typeDef = TYPES.find((t) => t.key === d.type)!;

  // ── Données de classement
  useEffect(() => {
    getClassLevels().then(setLevels).catch(() => {});
    getSubjects().then(setSubjects).catch(() => {});
  }, []);
  // Matière : celle du chapitre choisi ; sinon Mathématiques (le cas du site) ; un choix seulement s'il y en a plusieurs.
  const defaultSubjectId = useMemo(() => {
    const maths = subjects.find((s) => /math/i.test(s.name)) ?? subjects[0];
    return maths ? Number(maths.id) : null;
  }, [subjects]);
  const subjectId = d.subjectId ?? defaultSubjectId;
  useEffect(() => {
    chaptersFor(d.levelIds, subjects.length > 1 ? subjectId : null).then(setChapters).catch(() => setChapters([]));
  }, [d.levelIds.join(','), subjectId, subjects.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    theoremsFor(d.levelIds, subjectId, d.chapterIds).then(setTheorems).catch(() => setTheorems([]));
  }, [d.chapterIds.join(','), subjectId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Modifier : le contenu existant (ou le brouillon, au même format)
  useEffect(() => {
    if (!id && !brouillonId && !copie) return;
    (async () => {
      try {
        const { data: c } = await api.get(brouillonId
          ? `/pilotage/ia/${brouillonId}/editeur/${ficheCle ? `?fiche=${encodeURIComponent(ficheCle)}` : ''}`
          : `/contents/${id ?? copie?.id}/`);
        const st = c.json_content || c.structure || {};
        const ty: WizardContentType = c.type === 'exam' ? 'exam' : c.type === 'lesson' ? 'lesson' : 'exercise';
        setD({
          ...starter(ty),
          title: c.title || '',
          difficulty: c.difficulty || undefined,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          levelIds: (c.class_levels || []).map((l: any) => Number(l.id)),
          subjectId: c.subject?.id ? Number(c.subject.id) : null,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          chapterIds: (c.chapters || []).map((x: any) => Number(x.id)),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          theoremIds: (c.theorems || []).map((x: any) => Number(x.id)),
          school: c.school ? { id: c.school.id, name: c.school.name, city: c.school.city } : { id: null, name: '' },
          durationMinutes: c.duration_minutes ?? null,
          isNationalExam: !!c.is_national_exam,
          nationalYear: c.national_year ?? null,
          blocks: Array.isArray(st.blocks) && st.blocks.length ? st.blocks : starter(ty).blocks,
          sections: Array.isArray(st.sections) && st.sections.length ? st.sections : starter(ty).sections,
          // Copie : un nouveau contenu, sous le nom choisi ; pas l'établissement ni « examen national » de l'original.
          ...(copie ? { title: copie.title.slice(0, 200), school: { id: null, name: '' }, isNationalExam: false, nationalYear: null } : {}),
        });
        if (c.school && !copie) setMoreOpen(true);
      } catch {
        setError(brouillonId ? t('Ce brouillon n’a pas pu être chargé.') : copie ? t('La copie n’a pas pu être faite. Réessaie depuis la page du contenu.') : t('Ce contenu n’a pas pu être chargé.'));
      } finally {
        setLoading(false);
      }
    })();
  }, [id, brouillonId, ficheCle]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Nouveau contenu : brouillon gardé dans ce navigateur
  useEffect(() => {
    if (editing || !user || importedFrom || copie) return;
    try {
      const raw = localStorage.getItem(draftKey(user.id));
      if (raw) {
        const saved = JSON.parse(raw) as Draft;
        if (saved && TYPES.some((t) => t.key === saved.type)) { setD({ ...starter(saved.type), ...saved }); setRestored(true); }
      }
    } catch { /* brouillon illisible : on repart de zéro */ }
  }, [user?.id, contentType, editing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (editing || !user) return;
    const t = window.setTimeout(() => {
      try { localStorage.setItem(draftKey(user.id), JSON.stringify(d)); } catch { /* stockage plein ou bloqué */ }
    }, 600);
    return () => window.clearTimeout(t);
  }, [d, editing, user]);
  const dropDraft = () => {
    if (!user) return;
    try { localStorage.removeItem(draftKey(user.id)); } catch { /* rien */ }
  };

  useEffect(() => {
    if (step !== 1) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (selection) setSelection(null);
      else if (plein) setPlein(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, selection, plein]);
  useEffect(() => { if (step !== 1) setPlein(false); }, [step]);

  // ── Validation par étape
  const structure = useMemo(() => buildStructure(d), [d]);
  const step1Missing = [
    d.title.trim().length < 3 && t('un titre'),
    !d.levelIds.length && t('un niveau'),
    !d.chapterIds.length && t('un chapitre'),
    d.type !== 'lesson' && !d.difficulty && t('la difficulté'),
  ].filter(Boolean) as string[];
  const questions = d.blocks.filter((b) => b.type === 'question');
  const step2Missing = d.type === 'lesson'
    ? (d.sections.some((s) => text(s.content?.html) || (s.subSections || []).some((ss) => text(ss.content?.html))) ? [] : [t('le texte d’au moins une partie')])
    : (questions.some((q) => text(q.content?.html) || (q.subQuestions || []).some((s) => text(s.content?.html))) ? [] : [t('l’énoncé d’au moins une question')]);
  const mathErrors = useMemo(() => checkStructureMath(structure), [structure]);
  // Questions « feuilles » (la question, ou ses sous-questions) : solution et barème sont là.
  type Leaf = { solution?: { html?: string }; points?: number };
  const leaves: Leaf[] = questions.flatMap((q): Leaf[] => (q.subQuestions?.length ? q.subQuestions : [q]));
  const withoutSolution = leaves.filter((x) => !text(x.solution?.html)).length;
  const totalPoints = leaves.reduce((s, x) => s + (Number(x.points) || 0), 0);

  const go = (n: number) => {
    if (n > step && step === 0 && step1Missing.length) { setTried(true); return; }
    if (n > step && step === 1 && step2Missing.length) { setTried(true); return; }
    setTried(false);
    setStep(n);
    topRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };

  const publish = async () => {
    if (step1Missing.length || step2Missing.length || mathErrors.length) return;
    setSaving(true); setError(null);
    const chosen = chapters.filter((c) => d.chapterIds.includes(c.id));
    try {
      const payload = {
        type: d.type, title: d.title, structure, difficulty: d.difficulty,
        subjectId: subjectId ?? chosen[0]?.subject?.id ?? null,
        levelIds: d.levelIds, chapterIds: d.chapterIds,
        subfieldIds: [...new Set(chosen.map((c) => c.subfield?.id).filter((x): x is number => !!x))],
        theoremIds: d.theoremIds.filter((t) => theorems.some((x) => x.id === t)),
        schoolId: d.school.id, durationMinutes: d.durationMinutes, isNationalExam: d.isNationalExam, nationalYear: d.nationalYear,
      };
      // Brouillon : enregistré dans le brouillon, retour à sa relecture (la publication se fait là-bas).
      if (brouillonId) {
        await saveDraftEdition(brouillonId, ficheCle, payload);
        navigate(`/pilotage?onglet=validation&brouillon=${brouillonId}`);
        return;
      }
      const res = await saveContent(payload, id);
      if (!editing) dropDraft();
      if (serie) {
        nextInSerie(navigate, { id: res.id ?? '', title: d.title }, { levelIds: d.levelIds, subjectId: d.subjectId, chapterIds: d.chapterIds, school: d.school });
        return;
      }
      navigate(`${typeDef.base}/${res.id ?? id}`);
    } catch (e) {
      const data = (e as { response?: { data?: Record<string, unknown> } })?.response?.data;
      const first = data && Object.entries(data)[0];
      setError(first ? `${first[0] === 'detail' ? '' : `${first[0]} : `}${Array.isArray(first[1]) ? first[1][0] : String(first[1])}`
        : t('L’enregistrement a échoué. Réessaie.'));
    } finally {
      setSaving(false);
    }
  };

  // ── Garde-fous
  if (authLoading || loading) {
    return <div className="flex min-h-[60vh] items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-ink-faint" /></div>;
  }
  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <p className="mb-4 text-ink-soft">{t('Connecte-toi pour ajouter un contenu.')}</p>
        <Link to="/login" className="fd-btn-primary">{t('Se connecter')}</Link>
      </div>
    );
  }
  // Création de contenu : l'équipe seulement pour l'instant (12/10/2026 ; le serveur refuse aussi).
  if (!canCreateContent(user)) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <p className="fd-display mb-2 text-[22px] text-ink">{t('Création réservée à l’équipe')}</p>
        <p className="mb-5 text-[14.5px] leading-relaxed text-ink-soft">
          {t('Pour l’instant, seule l’équipe Fidni publie des contenus. Tu peux faire des séries avec les exercices du site.')}
        </p>
        <Link to="/exercises" className="fd-btn-primary">{t('Voir les exercices')}</Link>
      </div>
    );
  }

  const preview = (
    <div className="fd-read rounded-2xl border border-line bg-white px-4 py-5 sm:px-8 sm:py-7" data-tour="creer-apercu">
      <ReadingStyles />
      <p className="text-[12.5px] font-medium text-ink-faint">{t('Aperçu')}</p>
      <h2 className="fd-display mt-1 text-[22px] leading-tight text-ink">{d.title || <span className="text-ink-faint">{t('Sans titre')}</span>}</h2>
      <div className="mt-5">
        {d.type === 'lesson'
          ? <div className="fd-lesson"><LessonReader structure={structure as FlexibleLessonStructure} /></div>
          : <ExerciseRenderer structure={structure as FlexibleExerciseStructure} variant="reading" interactive={false} compact={false} showAllSolutions />}
      </div>
    </div>
  );

  const chosenLevels = levels.filter((l) => d.levelIds.includes(Number(l.id)));
  const chosenChapters = chapters.filter((c) => d.chapterIds.includes(c.id));
  const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const groups = Object.entries(
    chapters.filter((c) => !chapterQuery || fold(c.name).includes(fold(chapterQuery)))
      .reduce<Record<string, ChapterOption[]>>((acc, c) => { (acc[c.subfield?.name || t('Autres')] ||= []).push(c); return acc; }, {}),
  );
  const missingClass = (cond: boolean) => (tried && cond ? 'ring-2 ring-[#e3b7b1]' : '');

  return (
    <div className={`min-h-screen bg-paper pb-6 ${dockOpen && step === 1 && !grand ? 'md:pe-[360px]' : ''}`} ref={topRef}>
      {/* MiniMath (03/12/2026) : panneau à droite pendant l'écriture (administrateurs) ; sur grand écran, onglet du
          panneau de l'éditeur (04/12/2026). */}
      {step === 1 && !grand && <MiniMathDock />}
      <div className={`mx-auto w-full px-4 pt-4 sm:pt-6 md:px-8 ${step === 1 ? 'max-w-[1560px]' : 'max-w-[1180px]'}`}>
        {/* En-tête : retour, titre, étapes */}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(typeDef.base))}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] text-ink-soft hover:bg-[#f2f1ee] hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> {t('Retour')}
          </button>
          <h1 className="fd-display text-[24px] leading-tight text-ink">
            {brouillonId ? t('Modifier le brouillon') : editing ? (d.type === 'lesson' ? t('Modifier la leçon') : d.type === 'exam' ? t('Modifier le devoir') : t('Modifier l’exercice')) : t('Ajouter un contenu')}
          </h1>
        </div>
        <ol className="mt-4 grid max-w-2xl grid-cols-3 gap-1 rounded-2xl border border-line bg-white p-1" aria-label={t('Étapes')}>
          {STEPS.map((label, i) => (
            <li key={label}>
              <button type="button" onClick={() => go(i)} aria-current={step === i ? 'step' : undefined}
                className={`flex h-full min-h-11 w-full flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-center text-[12px] font-semibold leading-tight transition-colors sm:flex-row sm:gap-2 sm:px-3 sm:text-[13px] ${
                  step === i ? 'bg-brand-soft text-brand-hover' : i < step ? 'text-ink hover:bg-paper' : 'text-ink-soft hover:bg-paper'}`}>
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11.5px] font-semibold ${step === i ? 'bg-brand text-white' : i < step ? 'bg-brand-soft text-brand-hover' : 'bg-paper text-ink-soft'}`}>
                  {i < step ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                {t(label)}
              </button>
            </li>
          ))}
        </ol>

        {restored && !editing && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white px-4 py-2.5 text-[13px] text-ink-soft">
            {t('Ton brouillon a été repris là où tu l’avais laissé.')}
            <button type="button" className="font-semibold text-ink underline-offset-2 hover:underline"
              onClick={() => { dropDraft(); setD(starter(contentType)); setRestored(false); setStep(0); }}>
              {t('Recommencer à zéro')}
            </button>
          </div>
        )}
        {serie && (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-gold-line bg-gold-soft px-4 py-2.5 text-[13px] text-ink-soft" role="status">
            <span>
              {t('Série')} <strong className="text-ink">« {serie.from} »</strong> {t(': exercice')} <strong className="text-ink">{t('{n} sur {total}', { n: serie.index + 1, total: serie.items.length })}</strong>
              {serie.published.length > 0 && <> · {serie.published.length > 1 ? t('{n} publiés', { n: serie.published.length }) : t('{n} publié', { n: serie.published.length })}</>}
              {serie.carry && <> · {t('niveau et chapitre repris de l’exercice précédent : vérifie-les')}</>}
            </span>
            <span className="ms-auto flex gap-3">
              <button type="button" className="font-semibold text-ink underline-offset-2 hover:underline"
                onClick={() => { dropDraft(); nextInSerie(navigate, null); }}>{t('Passer cet exercice')}</button>
              <button type="button" className="font-semibold text-ink underline-offset-2 hover:underline"
                onClick={() => { dropDraft(); stopSerie(navigate); }}>{t('Arrêter la série')}</button>
            </span>
          </div>
        )}
        {copie && (
          <div className="mt-4 rounded-xl border border-brand-line bg-brand-soft px-4 py-2.5 text-[13px] text-ink-soft" role="status">
            {t('Copie de')} <strong className="text-ink">« {copie.title} »</strong>. {t('Modifie ce que tu veux : l’original ne change pas. Rien n’est publié avant « Publier ».')}
          </div>
        )}
        {importedFrom && !editing && !serie && (
          <div className="mt-4 rounded-xl border border-brand-line bg-brand-soft px-4 py-2.5 text-[13px] text-ink-soft">
            {t('Repris de ton document')} <strong className="text-ink">« {importedFrom} »</strong>{t(', déjà découpé')}
            {' '}{d.type === 'lesson' ? t('en parties') : t('en questions')}. {t('Choisis le niveau et le chapitre, puis vérifie le découpage à l’étape « Écrire ».')}
          </div>
        )}
        {error && <p role="alert" className="mt-4 rounded-xl border border-[#f0d4cf] bg-[#fbf1ef] px-4 py-3 text-[13px] text-[#9c3b2e]">{error}</p>}

        {/* ─────────────── Étape 1 : le contenu */}
        {step === 0 && (
          <div className="mt-6 max-w-[760px] space-y-6">
            {!editing && (
              <section aria-labelledby="w-type">
                <h2 id="w-type" className="mb-2 text-[14px] font-semibold text-ink">{t('Que veux-tu ajouter ?')}</h2>
                <div className="grid gap-2 sm:grid-cols-3">
                  {TYPES.map((ty) => (
                    <button key={ty.key} type="button" aria-pressed={d.type === ty.key}
                      onClick={() => {
                        if (ty.key === d.type) return;
                        // Contenu repris d'un document : redécoupé pour le nouveau type plutôt que perdu.
                        const re = importedFrom && prefill ? documentToPrefill(prefill.source.html, ty.key, d.title, prefill.source.duree) : null;
                        setD((p) => ({
                          ...starter(ty.key), title: p.title, levelIds: p.levelIds, chapterIds: p.chapterIds, school: p.school,
                          ...(re ? { blocks: re.blocks?.length ? re.blocks : starter(ty.key).blocks, sections: re.sections?.length ? re.sections : starter(ty.key).sections, durationMinutes: re.durationMinutes ?? starter(ty.key).durationMinutes } : {}),
                        }));
                      }}
                      className={`rounded-2xl border p-3.5 text-start transition-colors ${d.type === ty.key ? 'border-ink bg-white ring-1 ring-ink' : 'border-line bg-white hover:border-ink/40'}`}>
                      <span className="block text-[14.5px] font-semibold text-ink">{t(ty.label)}</span>
                      <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-faint">{t(ty.hint)}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section>
              <label htmlFor="w-title" className="mb-1.5 block text-[14px] font-semibold text-ink">{t('Titre')}</label>
              <input id="w-title" data-tour="creer-titre" value={d.title} onChange={(e) => patch({ title: e.target.value })} maxLength={200}
                placeholder={d.type === 'lesson' ? t('Ex. Dérivation — cours') : d.type === 'exam' ? t('Ex. Devoir surveillé n° 1 — limites et continuité') : t('Ex. Suite homographique et limite')}
                className={`h-12 w-full rounded-xl border border-line bg-white px-4 text-[16px] text-ink focus:border-brand focus:outline-none ${missingClass(d.title.trim().length < 3)}`} />
              <p className="mt-1 text-[12px] text-ink-faint">{t('Dis de quoi il s’agit, plutôt que « Exercice 3 ».')}</p>
            </section>

            <section data-tour="creer-classement" className="space-y-5">
              <div>
                <h2 className="mb-2 flex items-center gap-1.5 text-[14px] font-semibold text-ink"><GraduationCap className="h-4 w-4" /> {t('Niveau')}</h2>
                <div className={`flex flex-wrap gap-2 rounded-xl ${missingClass(!d.levelIds.length)}`}>
                  {levels.map((l) => {
                    const on = d.levelIds.includes(Number(l.id));
                    return (
                      <button key={l.id} type="button" aria-pressed={on}
                        onClick={() => patch({ levelIds: on ? d.levelIds.filter((x) => x !== Number(l.id)) : [...d.levelIds, Number(l.id)] })}
                        className={`min-h-10 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors ${on ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink-soft hover:border-ink/40 hover:text-ink'}`}>
                        {on && <Check className="-ms-0.5 me-1 inline h-3.5 w-3.5" />}{l.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {subjects.length > 1 && (
                <div>
                  <label htmlFor="w-subject" className="mb-1.5 block text-[14px] font-semibold text-ink">{t('Matière')}</label>
                  <select id="w-subject" value={subjectId ?? ''} onChange={(e) => patch({ subjectId: Number(e.target.value) || null, chapterIds: [] })}
                    className="h-11 rounded-xl border border-line bg-white px-3 text-[14px] text-ink focus:border-brand focus:outline-none">
                    {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              )}

              <div>
                <h2 className="mb-2 text-[14px] font-semibold text-ink">{t('Chapitre')}</h2>
                {!d.levelIds.length ? (
                  <p className="rounded-xl border border-dashed border-line px-4 py-3 text-[13px] text-ink-faint">{t('Choisis d’abord un niveau.')}</p>
                ) : (
                  <div className={`rounded-2xl border border-line bg-white ${missingClass(!d.chapterIds.length)}`}>
                    {chosenChapters.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 border-b border-line p-2.5">
                        {chosenChapters.map((c) => (
                          <button key={c.id} type="button" onClick={() => patch({ chapterIds: d.chapterIds.filter((x) => x !== c.id) })}
                            className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-[12.5px] font-medium text-brand-hover hover:bg-brand-line">
                            {c.name} <X className="h-3 w-3" aria-label={t('Retirer')} />
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="relative border-b border-line">
                      <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                      <input value={chapterQuery} onChange={(e) => setChapterQuery(e.target.value)} placeholder={t('Chercher un chapitre…')}
                        aria-label={t('Chercher un chapitre')} className="h-11 w-full rounded-t-2xl bg-transparent ps-9 pe-3 text-[14px] focus:outline-none" />
                    </div>
                    <div className="max-h-64 overflow-y-auto p-2">
                      {groups.length === 0 && <p className="px-2 py-3 text-[13px] text-ink-faint">{t('Aucun chapitre trouvé.')}</p>}
                      {groups.map(([group, list]) => (
                        <div key={group} className="mb-1">
                          {groups.length > 1 && <p className="px-2 pb-1 pt-2 text-[12.5px] font-medium text-ink-faint">{group}</p>}
                          {list.map((c) => {
                            const on = d.chapterIds.includes(c.id);
                            return (
                              <button key={c.id} type="button" aria-pressed={on}
                                onClick={() => patch({ chapterIds: on ? d.chapterIds.filter((x) => x !== c.id) : [...d.chapterIds, c.id] })}
                                className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start text-[13.5px] ${on ? 'bg-brand-soft text-brand-hover' : 'text-ink-soft hover:bg-paper hover:text-ink'}`}>
                                <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? 'border-brand bg-brand' : 'border-[#cfcdc8] bg-white'}`}>
                                  {on && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                                </span>
                                {c.name}
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {d.type !== 'lesson' && (
                <div>
                  <h2 className="mb-2 text-[14px] font-semibold text-ink">{t('Difficulté')}</h2>
                  <div className={`flex flex-wrap gap-2 rounded-xl ${missingClass(!d.difficulty)}`}>
                    {DIFFICULTIES.map((x) => (
                      <button key={x.key} type="button" aria-pressed={d.difficulty === x.key} onClick={() => patch({ difficulty: x.key })}
                        className={`min-h-10 rounded-full border px-4 text-[13.5px] font-medium ${d.difficulty === x.key ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-soft hover:border-ink/40 hover:text-ink'}`}>
                        {t(x.label)}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 text-[12px] text-ink-faint">{t('Pour un élève du niveau qui découvre le chapitre.')}</p>
                </div>
              )}

              {d.type === 'exam' && (
                <div className="flex flex-wrap items-end gap-5">
                  <div>
                    <h2 className="mb-2 text-[14px] font-semibold text-ink">{t('Durée')}</h2>
                    <div className="flex flex-wrap gap-2">
                      {DURATIONS.map((m) => (
                        <button key={m} type="button" aria-pressed={d.durationMinutes === m} onClick={() => patch({ durationMinutes: m })}
                          className={`min-h-10 rounded-full border px-3.5 text-[13.5px] font-medium ${d.durationMinutes === m ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-soft hover:text-ink'}`}>
                          {fmtDuration(m)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="inline-flex min-h-10 items-center gap-2 text-[13.5px] text-ink-soft">
                    <input type="checkbox" checked={d.isNationalExam} onChange={(e) => patch({ isNationalExam: e.target.checked, nationalYear: e.target.checked ? d.nationalYear ?? new Date().getFullYear() : null })}
                      className="h-4 w-4 accent-[#1a7a4a]" />
                    {t('Examen national')}
                    {d.isNationalExam && (
                      <input type="number" min={1990} max={2100} value={d.nationalYear ?? ''} aria-label={t('Année de la session')}
                        onChange={(e) => patch({ nationalYear: Number(e.target.value) || null })}
                        className="ms-1 h-9 w-24 rounded-lg border border-line bg-white px-2 text-[13.5px] focus:border-brand focus:outline-none" />
                    )}
                  </label>
                </div>
              )}
            </section>

            {/* Plus d'options : établissement d'origine, théorèmes */}
            <section className="rounded-2xl border border-line bg-white">
              <button type="button" onClick={() => setMoreOpen(!moreOpen)} aria-expanded={moreOpen}
                className="flex w-full items-center justify-between px-4 py-3 text-start text-[14px] font-semibold text-ink">
                <span>{t('Plus d’options')} <span className="font-normal text-ink-faint">{t('— établissement d’origine, théorèmes')}</span></span>
                <ChevronDown className={`h-4 w-4 text-ink-faint transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
              </button>
              {moreOpen && (
                <div className="space-y-5 border-t border-line px-4 py-4">
                  <div>
                    <label className="mb-1.5 block text-[13.5px] font-semibold text-ink">{t('Établissement d’origine')} <span className="font-normal text-ink-faint">{t('(facultatif)')}</span></label>
                    <SchoolPicker value={d.school} onChange={(school) => patch({ school })} />
                    <p className="mt-1 text-[12px] text-ink-faint">
                      {d.school.name && d.school.id === null
                        ? t('Choisis l’établissement dans la liste pour qu’il soit enregistré.')
                        : t('Le lycée où ce sujet a été donné ; il s’affiche sur la page du contenu.')}
                    </p>
                  </div>
                  <div>
                    <p className="mb-1.5 text-[13.5px] font-semibold text-ink">{t('Théorèmes utilisés')} <span className="font-normal text-ink-faint">{t('(facultatif)')}</span></p>
                    {!d.chapterIds.length ? <p className="text-[12.5px] text-ink-faint">{t('Choisis d’abord un chapitre.')}</p>
                      : !theorems.length ? <p className="text-[12.5px] text-ink-faint">{t('Aucun théorème répertorié pour ce chapitre.')}</p>
                        : (
                          <div className="flex flex-wrap gap-1.5">
                            {theorems.map((t) => {
                              const on = d.theoremIds.includes(t.id);
                              return (
                                <button key={t.id} type="button" aria-pressed={on}
                                  onClick={() => patch({ theoremIds: on ? d.theoremIds.filter((x) => x !== t.id) : [...d.theoremIds, t.id] })}
                                  className={`rounded-full border px-3 py-1 text-[12.5px] ${on ? 'border-gold-line bg-gold-soft text-gold-strong' : 'border-line bg-white text-ink-soft hover:text-ink'}`}>
                                  {t.name}
                                </button>
                              );
                            })}
                          </div>
                        )}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ─────────────── Étape 2 : écrire — la feuille, et le panneau de l'élément choisi */}
        {step === 1 && (() => {
          const lecon = d.type === 'lesson';
          const selBloc = selection ? d.blocks.find((b) => b.id === selection.id) : undefined;
          const peutSub = !lecon && selBloc?.type === 'question';
          const bouton = 'inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[13px] font-medium text-ink-soft hover:border-ink/40 hover:text-ink disabled:opacity-40 disabled:hover:border-line disabled:hover:text-ink-soft';
          const panneau = (
            <EditionPanel type={d.type} blocks={d.blocks} onBlocks={(blocks) => patch({ blocks })} sections={d.sections} onSections={(sections) => patch({ sections })}
              selection={selection} onSelect={choisir} onInsert={insererIci} levelIds={d.levelIds} chapterIds={d.chapterIds} />
          );
          return (
            <PleinEcranDocument.Provider value={{ ouvrir: () => setPlein(true), actif: plein }}>
            <div className={plein ? 'fixed inset-0 z-[65] overflow-y-auto bg-paper px-3 pb-10 sm:px-6' : 'mt-6'} data-tour="creer-blocs"
              role={plein ? 'dialog' : undefined} aria-label={plein ? t('Document en plein écran') : undefined}>
            <SharedToolbarProvider>
              {/* Barre : ajouter (après l'élément choisi), corrigé, mise en page ; puis la barre du champ actif. */}
              <div ref={barreRef} className={`sticky z-30 -mx-1 mb-3 space-y-2 bg-paper/95 px-1 pb-2 pt-2 backdrop-blur ${plein ? 'top-0' : 'top-[60px]'}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12.5px] font-medium text-ink-faint">{selection ? t('Ajouter après la sélection :') : t('Ajouter :')}</span>
                  {lecon ? (
                    <>
                      <button type="button" onClick={() => insererIci(selection, 'partie')} className="fd-btn-primary min-h-9 px-3 text-[13px]"><Plus className="h-4 w-4" /> {t('Partie')}</button>
                      <button type="button" disabled={!selection} onClick={() => insererIci(selection, 'sous-partie')} className={bouton}><ListPlus className="h-4 w-4" /> {t('Sous-partie')}</button>
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={() => insererIci(selection, 'question')} className="fd-btn-primary min-h-9 px-3 text-[13px]"><Plus className="h-4 w-4" /> {t('Question')}</button>
                      <button type="button" disabled={!peutSub} title={peutSub ? undefined : t('Choisis d’abord une question')} onClick={() => insererIci(selection, 'sub')} className={bouton}>
                        <CornerDownRight className="h-4 w-4" /> {t('Sous-question')}
                      </button>
                      <button type="button" onClick={() => insererIci(selection, 'context')} className={bouton}><Text className="h-4 w-4" /> {t('Texte')}</button>
                      {d.type === 'exam' && (
                        <button type="button" onClick={() => insererIci(selection, 'section')} className={bouton}><Heading className="h-4 w-4" /> {t('Exercice')}</button>
                      )}
                    </>
                  )}
                  <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
                  {!lecon && (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-ink-soft">
                      <input type="checkbox" className="accent-[#1a7a4a]" checked={sheetSolutions} onChange={(e) => setSheetSolutions(e.target.checked)} />
                      {t('Corrigé sur la feuille')}
                    </label>
                  )}
                  <button ref={layoutRef} type="button" onClick={() => setLayoutOpen((v) => !v)} aria-expanded={layoutOpen}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-medium ${layoutOpen ? 'border-brand bg-brand-soft text-brand-hover' : 'border-line bg-white text-ink-soft hover:border-ink/40 hover:text-ink'}`}>
                    <LayoutTemplate className="h-4 w-4" /> {t('Mise en page')}
                  </button>
                  <FloatingPanel anchorRef={layoutRef} open={layoutOpen} onClose={() => setLayoutOpen(false)} placement="bottom-start"
                    className="z-[80] w-max max-w-[calc(100vw-24px)] rounded-2xl border border-line bg-white p-4 shadow-[0_16px_40px_rgba(20,18,16,.14)]">
                    <LayoutPicker entete={sheetLayout.entete} bord={sheetLayout.bord}
                      onEntete={(e) => sheetLayout.setLayout({ entete: e === 'aucun' ? 'fidni' : e })} onBord={(b) => sheetLayout.setLayout({ bord: b })} />
                    <p className="mt-3 max-w-[340px] text-[12px] text-ink-faint">{t('Le même choix sert à la feuille PDF. Établissement et classe : dans l’aperçu PDF.')}</p>
                    <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-ink-soft" title={t('Texte, interlignes et marges se resserrent comme à l’impression (jamais sous 9 pt)')}>
                      <input type="checkbox" className="accent-[#1a7a4a]" checked={sheetOnePage} onChange={(e) => setSheetOnePage(e.target.checked)} />
                      {t('Tenir sur 1 page')}
                    </label>
                  </FloatingPanel>
                  {sheetInfo && (
                    <span className={`text-[12.5px] font-semibold ${sheetOnePage && sheetInfo.pages > 1 ? 'text-gold-strong' : 'text-brand-hover'}`}>
                      <FileText className="me-1 inline h-3.5 w-3.5" />
                      {sheetInfo.pages > 1 ? t('{n} pages', { n: sheetInfo.pages }) : t('{n} page', { n: sheetInfo.pages })}
                      {sheetOnePage && sheetInfo.density > 0 ? ` · ${t('resserrée')}` : ''}
                    </span>
                  )}
                  <span className="ms-auto flex items-center gap-1">
                    <button type="button" onClick={() => setShowJson(true)} data-tour="creer-importer"
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-ink-faint hover:bg-[#f2f1ee] hover:text-ink">
                      <FileJson className="h-3.5 w-3.5" /> {t('Importer')}
                    </button>
                    <button type="button" onClick={() => setPlein(!plein)} title={plein ? t('Quitter le plein écran (Échap)') : t('Tout le document en plein écran')}
                      className={bouton}>
                      {plein ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />} {plein ? t('Quitter') : t('Plein écran')}
                    </button>
                  </span>
                </div>
                <SharedToolbarSlot />
              </div>
              {tried && step2Missing.length > 0 && <p className="mb-3 text-[13px] text-[#9c3b2e]">{t('Écris {list}.', { list: step2Missing.join(t(' et ')) })}</p>}
              <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
                <div className="min-w-0">
                  <SheetEditor
                    type={d.type} title={d.title} kindLabel={d.type === 'exam' ? 'Examen' : d.type === 'lesson' ? 'Leçon' : 'Exercice'}
                    levels={levels.filter((l) => d.levelIds.includes(Number(l.id))).map((l) => l.name)}
                    subjects={subjects.filter((x) => Number(x.id) === subjectId).map((x) => x.name)}
                    difficultyLabel={d.type !== 'lesson' ? DIFFICULTIES.find((x) => x.key === d.difficulty)?.label : undefined}
                    durationLabel={d.type === 'exam' && d.durationMinutes ? (d.durationMinutes >= 60 ? `${Math.floor(d.durationMinutes / 60)} h${d.durationMinutes % 60 ? ` ${String(d.durationMinutes % 60).padStart(2, '0')}` : ''}` : `${d.durationMinutes} min`) : undefined}
                    blocks={d.blocks} onBlocks={(blocks) => patch({ blocks })}
                    sections={d.sections} onSections={(sections) => patch({ sections })}
                    onePage={sheetOnePage} showSolutions={sheetSolutions}
                    selection={selection} onSelect={choisir} onInsert={insererIci} focusKey={focusKey} onFocused={() => setFocusKey(null)}
                    onLayout={setSheetInfo} zoomMax={1.4}
                    entete={sheetLayout.entete} bord={sheetLayout.bord} school={sheetLayout.school} teacher={sheetLayout.teacher} />
                </div>
                <aside className="sticky hidden min-h-[420px] flex-col overflow-hidden rounded-2xl border border-line bg-white lg:flex"
                  style={{ top: (plein ? 0 : 60) + barreH + 4, height: `calc(100vh - ${(plein ? 0 : 60) + barreH + 20}px)` }}
                  aria-label={t('Réglages de l’élément choisi')}>
                  {avecMiniMath && grand && (
                    <div className="flex shrink-0 gap-1 border-b border-line bg-[#fbfaf8] p-1.5" role="tablist">
                      {([[false, t('Réglages')], [true, 'MiniMath']] as const).map(([mm, label]) => (
                        <button key={String(mm)} type="button" role="tab" aria-selected={dockOpen === mm} onClick={() => miniMathDock.setOpen(mm)}
                          className={`inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold transition-colors ${dockOpen === mm ? 'bg-white text-ink shadow-sm' : 'text-ink-faint hover:text-ink'}`}>
                          {mm && <span aria-hidden className="font-serif text-[12px] italic text-brand">√x</span>}{label}
                        </button>
                      ))}
                    </div>
                  )}
                  {grand && <MiniMathDock placement="panneau" />}
                  {!(dockOpen && grand) && <div className="min-h-0 flex-1 overflow-y-auto p-4">{panneau}</div>}
                  {/* Grand écran : précédent / vérifier au pied du panneau, la feuille reste entièrement visible. */}
                  <div className="flex shrink-0 items-center gap-2 border-t border-line bg-[#fbfaf8] p-2.5">
                    <span aria-live="polite" className="min-w-0 flex-1 text-[12px] leading-snug text-[#9c3b2e]">
                      {tried && step2Missing.length > 0 ? t('Il manque {list}.', { list: step2Missing.join(t(', ')) }) : ''}
                    </span>
                    <button type="button" onClick={() => go(0)} className="min-h-10 rounded-xl border border-line bg-white px-3 text-[13px] font-medium text-ink-soft hover:text-ink">{t('Précédent')}</button>
                    <button type="button" onClick={() => go(2)} className="fd-btn-primary min-h-10 px-4 text-[13px]">{t('Vérifier')} <ArrowRight className="h-4 w-4" /></button>
                  </div>
                </aside>
              </div>
              {/* Téléphone et tablette : le panneau monte du bas quand un élément est choisi. */}
              {selection && (
                <div className="fixed inset-x-0 bottom-0 z-[66] max-h-[62vh] overflow-y-auto rounded-t-2xl border-t border-line bg-white p-4 shadow-[0_-12px_32px_rgba(20,18,16,.14)] lg:hidden">
                  {panneau}
                </div>
              )}
            </SharedToolbarProvider>
            </div>
            </PleinEcranDocument.Provider>
          );
        })()}

        {/* ─────────────── Étape 3 : vérifier et publier */}
        {step === 2 && (
          <div className="mt-6 grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
            <aside className="space-y-4 lg:sticky lg:top-20">
              <section className="fd-card p-4">
                <h2 className="text-[14px] font-semibold text-ink">{t('Récapitulatif')}</h2>
                <dl className="mt-2 space-y-1.5 text-[13px]">
                  <Row label={t('Type')} value={t(typeDef.label)} />
                  <Row label={t('Niveau')} value={chosenLevels.map((l) => l.name).join(', ')} />
                  <Row label={t('Chapitre')} value={chosenChapters.map((c) => c.name).join(', ')} />
                  {d.type !== 'lesson' && <Row label={t('Difficulté')} value={d.difficulty ? t(DIFFICULTIES.find((x) => x.key === d.difficulty)!.label) : '—'} />}
                  {d.type === 'exam' && d.durationMinutes ? <Row label={t('Durée')} value={fmtDuration(d.durationMinutes)} /> : null}
                  {d.type === 'exam' && totalPoints > 0 && <Row label={t('Barème')} value={t('{n} points', { n: String(totalPoints).replace('.', ',') })} />}
                  {d.school.id && <Row label={t('Établissement')} value={`${d.school.name}${d.school.city ? `, ${d.school.city}` : ''}`} />}
                </dl>
                <button type="button" onClick={() => go(0)} className="mt-3 text-[12.5px] font-medium text-ink-soft underline-offset-2 hover:text-ink hover:underline">{t('Modifier ces informations')}</button>
              </section>
              <section className="fd-card p-4">
                <h2 className="text-[14px] font-semibold text-ink">{t('À vérifier')}</h2>
                <ul className="mt-2 space-y-2 text-[13px]">
                  {mathErrors.length > 0 ? mathErrors.slice(0, 6).map((m, i) => (
                    <li key={i} className="flex gap-2 text-[#9c3b2e]"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {t('Formule à corriger — {where}', { where: m.where })}</li>
                  )) : <li className="flex gap-2 text-brand-hover"><Check className="mt-0.5 h-4 w-4 shrink-0" /> {t('Toutes les formules s’affichent.')}</li>}
                  {d.type !== 'lesson' && (withoutSolution > 0
                    ? <li className="flex gap-2 text-gold-strong"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {withoutSolution > 1 ? t('{n} questions sans solution (possible, mais les élèves s’en servent beaucoup).', { n: withoutSolution }) : t('{n} question sans solution (possible, mais les élèves s’en servent beaucoup).', { n: withoutSolution })}</li>
                    : <li className="flex gap-2 text-brand-hover"><Check className="mt-0.5 h-4 w-4 shrink-0" /> {t('Chaque question a sa solution.')}</li>)}
                  {d.type === 'exam' && totalPoints > 0 && Math.abs(totalPoints - 20) > 1e-9 && (
                    <li className="flex gap-2 text-gold-strong"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {t('Barème total : {n} points (et non 20).', { n: String(totalPoints).replace('.', ',') })}</li>
                  )}
                </ul>
              </section>
              <button type="button" onClick={publish} disabled={saving || mathErrors.length > 0 || step1Missing.length > 0 || step2Missing.length > 0}
                data-tour="creer-enregistrer" className="fd-btn-primary min-h-12 w-full justify-center text-[15px] disabled:opacity-50">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {brouillonId ? t('Enregistrer le brouillon') : editing ? t('Enregistrer les modifications')
                  : serie && serie.index + 1 < serie.items.length ? t('Publier et passer au suivant ({a}/{b})', { a: serie.index + 2, b: serie.items.length }) : t('Publier')}
              </button>
              {(step1Missing.length > 0 || step2Missing.length > 0) && (
                <p className="text-[12.5px] text-[#9c3b2e]">{t('Il manque {list}.', { list: [...step1Missing, ...step2Missing].join(t(', ')) })}</p>
              )}
            </aside>
            <div className="min-w-0">{preview}</div>
          </div>
        )}
      </div>

      {/* Barre du bas : précédent / suivant (collée en bas de l'écran, dans la colonne de la page) */}
      {step < 2 && (
        <div className={`sticky bottom-[calc(var(--fd-tabbar-h,0px)+12px)] z-30 mx-auto mt-8 max-w-[1180px] px-4 md:px-8 ${step === 1 ? 'lg:hidden' : ''}`}>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white/95 px-4 py-3 shadow-[0_-6px_20px_rgba(20,18,16,.06)] backdrop-blur">
            <span aria-live="polite" className="min-w-0 text-[12.5px] leading-snug text-[#9c3b2e]">
              {tried && (step === 0 ? step1Missing : step2Missing).length > 0 ? t('Il manque {list}.', { list: (step === 0 ? step1Missing : step2Missing).join(t(', ')) }) : ''}
            </span>
            <span className="flex shrink-0 gap-2">
              {step > 0 && <button type="button" onClick={() => go(step - 1)} className="min-h-11 rounded-xl border border-line bg-white px-4 text-[14px] font-medium text-ink-soft hover:text-ink">{t('Précédent')}</button>}
              <button type="button" onClick={() => go(step + 1)} className="fd-btn-primary min-h-11 px-5 text-[14px]">
                {step === 0 ? t('Écrire') : t('Vérifier')} <ArrowRight className="h-4 w-4" />
              </button>
            </span>
          </div>
        </div>
      )}

      <JsonImportModal isOpen={showJson} onClose={() => setShowJson(false)} contentType={d.type}
        onImport={(data) => {
          if (!data) return;
          const st = data.structure || {};
          patch({
            title: d.title || data.title || '',
            difficulty: d.difficulty || (['easy', 'medium', 'hard'].includes(data.difficulty) ? data.difficulty : undefined),
            ...(d.type === 'lesson'
              ? (Array.isArray(st.sections) && st.sections.length ? { sections: st.sections } : {})
              : (Array.isArray(st.blocks) && st.blocks.length ? { blocks: st.blocks } : {})),
          });
        }} />
    </div>
  );
};

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex gap-2"><dt className="w-24 shrink-0 text-ink-faint">{label}</dt><dd className="min-w-0 text-ink">{value || '—'}</dd></div>
);

export default ContentWizard;
