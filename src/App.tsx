// src/App.tsx - Structured Content System
import { Routes, Route, Navigate, useParams, generatePath, useLocation, useNavigationType, useNavigate } from 'react-router-dom';
import { Home } from './pages/Home';
import { NotFound } from './pages/NotFound';
import { useAuth } from './contexts/AuthContext';
import { BOITE_ACTIVE, MEMBRES_OUVERT, canSeeParcours } from './lib/features';
import { MembresFerme } from './pages/communaute/MembresFerme';
import { trackPage } from './lib/usage';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider } from './contexts/AuthContext';
import { MessagerieProvider } from './contexts/MessagerieContext';
import { FenetreAppel } from './components/appels/FenetreAppel';
import { AppelEntrant } from './components/appels/AppelEntrant';
import { ThemeProvider } from './contexts/ThemeContext';
import { LangProvider, t } from './i18n';
import { Suspense, lazy, useEffect, useLayoutEffect } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { ConfirmerHote } from '@/components/ui/ConfirmerHote';
import { AuthModalProvider, useAuthModal } from '@/components/auth/AuthController';
import { FilterProvider } from './components/navbar/FilterContext';
import LegalRedirector from './components/layout/LegalRedirector';
import ConsentBanner from './components/ads/ConsentBanner';
import { NativeBridge } from './components/layout/NativeBridge';
import { TourProvider } from '@/components/tour/TourProvider';
import Footer from './components/layout/Footer';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { Toaster } from 'react-hot-toast';
import { rechargerSiNouvelleVersion, surveillerNouvelleVersion } from './lib/nouvelleVersion';

// Learning paths

// User pages

// Content pages (unified system)


// Pages chargées à la demande : l'accueil s'affiche sans télécharger l'éditeur, l'admin,
// les concours… (avant, tout arrivait d'un bloc : ~2 Mo de JavaScript avant la première page).
// Après une mise en ligne, un onglet ouvert avant demande d'anciens fichiers de page (nom haché) qui
// n'existent plus : le chargement échoue et la page restait blanche jusqu'à un rafraîchissement.
// On recharge alors une fois le site (nouvelle version) ; le drapeau évite une boucle si le serveur
// est vraiment indisponible.
const RELOAD_FLAG = 'fidni:rechargement-version';
const reloadOnceForNewVersion = () => {
  try {
    if (sessionStorage.getItem(RELOAD_FLAG)) return false;
    sessionStorage.setItem(RELOAD_FLAG, String(Date.now()));
  } catch { /* stockage indisponible : on recharge quand même une fois par page */ }
  window.location.reload();
  return true;
};
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnceForNewVersion()) event.preventDefault();
});
// Chargement réussi : on réarme pour la prochaine mise en ligne.
window.setTimeout(() => { try { sessionStorage.removeItem(RELOAD_FLAG); } catch { /* rien */ } }, 10000);
// Les anciens fichiers restant servis (cache Cloudflare), un onglet ouvert ne voyait jamais la nouvelle version :
// on la guette (lib/nouvelleVersion.tsx) et on recharge au prochain changement de page.
surveillerNouvelleVersion();

const page = <M,>(loader: () => Promise<M>, name: keyof M) =>
  lazy(async () => {
    const mod = await loader().catch((error) => {
      if (reloadOnceForNewVersion()) return undefined;
      throw error;
    });
    // undefined : rechargement en cours (ici ou via « vite:preloadError ») → on attend sans erreur.
    if (!mod) return new Promise<never>(() => {});
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { default: mod[name] as unknown as React.ComponentType<any> };
  });

const VerifyEmail = page(() => import('./pages/VerifyEmail'), 'VerifyEmail');
const ResetPassword = page(() => import('./pages/ResetPassword'), 'ResetPassword');
const ProfilePage = page(() => import('@/pages/Profile'), 'ProfilePage');
const EditProfile = page(() => import('@/pages/EditProfile'), 'EditProfile');
const OnboardingProfile = page(() => import('@/pages/OnboardingProfile'), 'default');
const TermsOfService = page(() => import('./pages/TermsOfService'), 'default');
const PrivacyPolicy = page(() => import('./pages/PrivacyPolicy'), 'default');
const MentionsLegales = page(() => import('./pages/MentionsLegales'), 'default');
const InfoPage = page(() => import('./pages/InfoPage'), 'default');
const ImportPreview = page(() => import('./pages/ImportPreview'), 'default');
const Search = page(() => import('./pages/Search'), 'Search');
const ClassroomsPage = page(() => import('./pages/Classrooms'), 'ClassroomsPage');
const ClassroomDetailPage = page(() => import('./pages/ClassroomDetail'), 'default');
const EvaluationPage = page(() => import('./pages/classrooms/EvaluationPage'), 'default');
const CorrectionCopie = page(() => import('./pages/classrooms/CorrectionCopie'), 'default');
const MaCopiePage = page(() => import('./pages/MaCopie'), 'default');
const CorrectionIAPage = page(() => import('./pages/CorrectionIA'), 'default');
const FeuilleCorrection = page(() => import('./pages/classrooms/FeuilleCorrection'), 'default');
const ConcoursListPage = page(() => import('./pages/concours/ConcoursList'), 'default');
const ConcoursExamDetailPage = page(() => import('./pages/concours/ConcoursExamDetail'), 'default');
const ConcoursSimulatePage = page(() => import('./pages/concours/ConcoursSimulate'), 'default');
const ConcoursRecapPage = page(() => import('./pages/concours/ConcoursRecap'), 'default');
const ConcoursHistoryPage = page(() => import('./pages/concours/ConcoursHistory'), 'default');
const ConcoursTipsListPage = page(() => import('./pages/concours/ConcoursTips'), 'ConcoursTipsListPage');
const ConcoursTipDetailPage = page(() => import('./pages/concours/ConcoursTips'), 'ConcoursTipDetailPage');
const ConcoursAdminPage = page(() => import('./pages/concours/ConcoursAdmin'), 'default');
const PilotagePage = page(() => import('./pages/Pilotage'), 'default');
const ConnexionAtelier = page(() => import('./pages/ConnexionAtelier'), 'default');
const ConcoursExamQuestionsPage = page(() => import('./pages/concours/ConcoursExamQuestions'), 'default');
const EditorTestPage = page(() => import('./pages/concours/EditorTest'), 'default');
const ParcoursContentEditor = page(() => import('./pages/parcours/ParcoursContentEditor'), 'ParcoursContentEditor');
const ParcoursPage = page(() => import('./pages/parcours/ParcoursPage'), 'ParcoursPage');
const ChapterVideo = page(() => import('./pages/learningpaths/ChapterVideo'), 'ChapterVideo');
const ChapterQuiz = page(() => import('./pages/learningpaths/ChapterQuiz'), 'ChapterQuiz');
const CreatePathChapter = page(() => import('./pages/learningpaths/CreatePathChapter'), 'CreatePathChapter');
const CreateLearningPath = page(() => import('./pages/learningpaths/CreateLearningPath'), 'CreateLearningPath');
const RevisionListDetail = page(() => import('./pages/RevisionListDetail'), 'RevisionListDetail');
const PaperExport = page(() => import('./pages/PaperExport'), 'PaperExport');
// Mes enregistrements (11/10/2026) : favoris et cahiers de cours réunis (remplace /saved et la liste de /notebooks).
const MesEnregistrements = page(() => import('./pages/enregistrements/MesEnregistrements'), 'MesEnregistrements');
// Réviser (11/10/2026) : prochain DS, à refaire et listes sur une seule page (remplace /revision-lists).
const Reviser = page(() => import('./pages/reviser/Reviser'), 'Reviser');
const DiscussionsHub = page(() => import('./pages/discussions/DiscussionsHub'), 'DiscussionsHub');
const DiscussionThread = page(() => import('./pages/discussions/DiscussionThread'), 'DiscussionThread');
const DiscussionForm = page(() => import('./pages/discussions/DiscussionForm'), 'DiscussionForm');
const Defis = page(() => import('./pages/defis/Defis'), 'Defis');
// Astuces par chapitre (bêta du 27/11/2026, équipe seulement : la page renvoie les autres à l'accueil).
const Astuces = page(() => import('./pages/astuces/Astuces'), 'default');
const Membres = page(() => import('./pages/communaute/Membres'), 'Membres');
// Messages, appels, travail à plusieurs entre abonnés mutuels (13/11/2026).
const MessagesPage = page(() => import('./pages/messages/Messages'), 'MessagesPage');
const DefiPasse = page(() => import('./pages/defis/Defis'), 'DefiPasse');
// Éditeur de documents « façon Word » avec équations (12/10/2026), inspiré de wordcraft.
const MesDocuments = page(() => import('./pages/documents/MesDocuments'), 'MesDocuments');
const DocumentEditor = page(() => import('./pages/documents/DocumentEditor'), 'DocumentEditor');
const TestPlanPage = page(() => import('./pages/devoirs/TestPlanPage'), 'default');
const MockExamPage = page(() => import('./pages/devoirs/MockExamPage'), 'default');
const StudentNotebook = page(() => import('@/components/profile/StudentNotebook'), 'default');
const SkillIQSection = page(() => import('@/components/profile/SkillIQSection'), 'SkillIQSection');
const ProgressionPage = page(() => import('./pages/progression/Progression'), 'default');
const LogsConsole = page(() => import('./pages/admin/LogsConsole'), 'LogsConsole');
const ContentHub = page(() => import('./pages/content/ContentHub'), 'ContentHub');
// Rubriques en dossiers (10/10/2026) : niveaux → chapitres → contenus ; Bac national par année.
const ContentSection = page(() => import('./pages/content/ContentHub'), 'ContentSection');
const NationalSection = page(() => import('./pages/content/ContentHub'), 'NationalSection');
const NationalYear = page(() => import('./pages/content/ContentHub'), 'NationalYear');
const ContentDetail = page(() => import('./pages/content/ContentDetail'), 'ContentDetail');
const ContentWizard = page(() => import('./pages/content/ContentWizard'), 'ContentWizard');

/** Pendant le chargement d'une page : un repère discret, la barre latérale reste en place. */
const PageLoader = () => (
  <div className="flex items-center justify-center py-24" role="status" aria-label={t('Chargement de la page')}>
    <div className="h-6 w-6 rounded-full border-2 border-line border-t-brand animate-spin" />
  </div>
);

// /signup et /login : ouvrent la fenêtre de connexion commune puis reviennent à l'accueil.
// La fenêtre vit au-dessus des routes : elle reste ouverte après la navigation. On l'ouvre
// tout de suite (pas de minuteur : la redirection démonterait ce composant et l'annulerait).
const AuthRedirect = ({ tab }: { tab: 'login' | 'signup' }) => {
  const { openModal, setInitialTab } = useAuthModal();
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      setInitialTab(tab);
      openModal();
    }
    navigate('/', { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading]);

  return null;
};
const SignUpRedirect = () => <AuthRedirect tab="signup" />;
const LoginRedirect = () => <AuthRedirect tab="login" />;

// Une page qui plante affiche un message (la barre latérale et le menu restent) ; une autre adresse réessaie.
const PageBoundary = ({ children }: { children: React.ReactNode }) => {
  const { pathname, search } = useLocation();
  return <ErrorBoundary variant="page" resetKey={`${pathname}${search}`}>{children}</ErrorBoundary>;
};

// Layout wrapper: the app shell (sidebar + top bar) for normal pages,
// or a bare full-width frame for chrome-less pages (legal, etc.).
const NavbarWrapper = ({ children, showNavbar = true, showFooter = true }: { children: React.ReactNode, showNavbar?: boolean, showFooter?: boolean }) => {
  if (!showNavbar) {
    return (
      <div className="flex flex-col min-h-screen">
        <main className="flex-grow"><PageBoundary><Suspense fallback={<PageLoader />}>{children}</Suspense></PageBoundary></main>
        {showFooter && <Footer />}
      </div>
    );
  }
  return <AppShell showFooter={showFooter}><PageBoundary><Suspense fallback={<PageLoader />}>{children}</Suspense></PageBoundary></AppShell>;
};

// /notebooks?nb=<id> : la liseuse d'un cahier ; /notebooks seul : l'onglet Cahiers de Mes enregistrements.
const NotebooksRoute = () => {
  const { search } = useLocation();
  if (!new URLSearchParams(search).get('nb')) return <Navigate to="/enregistrements?onglet=cahiers" replace />;
  return <NavbarWrapper showFooter={false}><StudentNotebook /></NavbarWrapper>;
};

// /revision-lists?onglet=ds|listes (ancienne page Révisions) → la section correspondante de /reviser.
const RevisionsRedirect = () => {
  const { search } = useLocation();
  const tab = new URLSearchParams(search).get('onglet');
  return <Navigate to={`/reviser${tab === 'listes' ? '#mes-listes' : tab === 'ds' ? '#prochain-ds' : ''}`} replace />;
};

// Redirect helpers for legacy /structured/* routes
const RedirectToExercise = () => {
  const { id } = useParams();
  return <Navigate to={`/exercises/${id}`} replace />;
};

/** Redirection qui recopie les paramètres (`<Navigate to="/exams/:id">` envoyait vers « /exams/:id » tel quel). */
const RedirectWithParams: React.FC<{ to: string }> = ({ to }) => {
  const params = useParams();
  return <Navigate to={generatePath(to, params)} replace />;
};

const RedirectToExerciseEdit = () => {
  const { id } = useParams();
  return <Navigate to={`/exercises/${id}/edit`} replace />;
};

/** Parcours pas encore publié : pour un élève, ces adresses n'existent pas (page introuvable). */
const ParcoursGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth();
  if (isLoading) return <PageLoader />;
  return canSeeParcours(user) ? <>{children}</> : <NotFound />;
};

/** Conserve le parcours et les filtres des anciennes adresses partagées. */
const RedirectParcours = () => {
  const { id } = useParams();
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  if (id) params.set('parcours', id);
  return <Navigate to={`/parcours${params.size ? '?' + params : ''}`} replace />;
};

/** /learning-paths/… → /learning-path/… (liens déjà partagés ou en favoris). */
const RedirectLearningPaths = () => {
  const { '*': rest } = useParams();
  return <Navigate to={`/learning-path${rest ? `/${rest}` : ''}`} replace />;
};

/**
 * Nouvelle page = haut de page. Sans ça, la fenêtre gardait la position de la page précédente :
 * ouvrir un exercice depuis le bas d'une liste l'affichait déjà défilé. Le bouton « Retour »
 * (POP) et les liens vers une ancre (#partie-…) gardent leur comportement.
 */
const ScrollToTopOnNavigate = () => {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  useLayoutEffect(() => {
    if (hash || navigationType === 'POP') return;
    window.scrollTo(0, 0);
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  // Nouvelle version en ligne : la page d'arrivée se charge directement avec elle (pas sur une redirection
  // « replace », qui peut suivre un enregistrement : /documents/new → /documents/42).
  useLayoutEffect(() => {
    if (navigationType !== 'REPLACE') rechargerSiNouvelleVersion();
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  // Mesure d'usage (Pilotage) : le motif de la page seulement.
  useEffect(() => { trackPage(pathname); }, [pathname]);
  return null;
};

function App() {
  useEffect(() => {
    interface WheelEventExtended extends WheelEvent {
      wheelDeltaY?: number;
    }

    const preventDefault = (e: WheelEventExtended): void => {
      const isTouchpad = e.wheelDeltaY ?
      e.wheelDeltaY === -3 * e.deltaY :
      e.deltaMode === 0;

      if (e.ctrlKey && isTouchpad) {
        e.preventDefault();
      }
    };

    document.addEventListener('wheel', preventDefault, { passive: false });

    return () => {
      document.removeEventListener('wheel', preventDefault);
    };
  }, []);

  return (
    <div className="App">
      {/* « Réduire les animations » du système vaut aussi pour framer-motion (le CSS seul ne le couvrait pas) :
          plus de glissements, les fondus restent. */}
      <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ScrollToTopOnNavigate />
        {/* Messages brefs (« Cahier créé », « Leçon ajoutée »…) : aucun conteneur n'était monté, ils restaient muets. */}
        <Toaster position="bottom-center" toastOptions={{
          duration: 3000,
          style: { background: '#1a1a1a', color: '#fff', fontSize: '13.5px', borderRadius: '12px', padding: '10px 14px' },
        }} containerStyle={{ bottom: 'calc(16px + var(--fd-tabbar-h, 0px))' }}
          // Calque fixe sur toute la page : jamais imprimé (il recouvrait les feuilles PDF, 11/10/2026).
          containerClassName="print:hidden" />
        {/* Langue de l'interface (français / arabe, 15/10/2026) : changer de langue redessine tout. */}
        <LangProvider>
        <LegalRedirector />
        <ConsentBanner />
        <ConfirmerHote />
        <ThemeProvider>
          <NativeBridge />
          <AuthProvider>
            <MessagerieProvider>
            {/* Appel en cours et appel entrant : au-dessus de toutes les pages, l'appel continue d'une page à l'autre. */}
            <FenetreAppel />
            <AppelEntrant />
            <AuthModalProvider>
              <FilterProvider>
                <TourProvider>
                <div className="min-h-screen bg-gray-100">
                  <Suspense fallback={<PageLoader />}>
                  <Routes>
                    {/* Legal pages without navbar */}
                    <Route path="/terms-of-service" element={
                      <NavbarWrapper showNavbar={false}>
                        <TermsOfService />
                      </NavbarWrapper>
                    } />
                    <Route path="/privacy-policy" element={
                      <NavbarWrapper showNavbar={false}>
                        <PrivacyPolicy />
                      </NavbarWrapper>
                    } />
                    {/* Aperçu local d'une fiche avant import (outil éditorial, sans appel à l'API) */}
                    <Route path="/apercu-import" element={
                      <NavbarWrapper showNavbar={false} showFooter={false}>
                        <ImportPreview />
                      </NavbarWrapper>
                    } />
                    <Route path="/mentions-legales" element={
                      <NavbarWrapper showNavbar={false}>
                        <MentionsLegales />
                      </NavbarWrapper>
                    } />
                    {/* Qui fait Fidni, comment nous joindre (texte : backend config/pages.py). */}
                    <Route path="/a-propos" element={
                      <NavbarWrapper>
                        <InfoPage slug="a-propos" />
                      </NavbarWrapper>
                    } />
                    <Route path="/contact" element={
                      <NavbarWrapper>
                        <InfoPage slug="contact" />
                      </NavbarWrapper>
                    } />

                    {/* Admin */}
                    <Route path="/logs" element={
                      <NavbarWrapper>
                        <LogsConsole />
                      </NavbarWrapper>
                    } />

                    {/* Main routes */}
                    <Route path="/atelier/connexion" element={<NavbarWrapper><ConnexionAtelier /></NavbarWrapper>} />
                    <Route path="/" element={
                      <NavbarWrapper>
                        <Home />
                      </NavbarWrapper>
                    } />
                    <Route path="/search" element={
                      <NavbarWrapper>
                        <Search />
                      </NavbarWrapper>
                    } />
                    <Route path="/login" element={
                      <NavbarWrapper>
                        <LoginRedirect />
                      </NavbarWrapper>
                    } />
                    <Route path="/signup" element={
                      <NavbarWrapper>
                        <SignUpRedirect />
                      </NavbarWrapper>
                    } />
                    <Route path="/verify-email" element={
                      <NavbarWrapper>
                        <VerifyEmail />
                      </NavbarWrapper>
                    } />
                    <Route path="/reset-password" element={
                      <NavbarWrapper>
                        <ResetPassword />
                      </NavbarWrapper>
                    } />

                    {/* Profile routes */}
                    <Route path="/profile/:username" element={
                      <NavbarWrapper>
                        <ProfilePage />
                      </NavbarWrapper>
                    } />
                    <Route path="/profile/:username/edit" element={
                      <NavbarWrapper>
                        <EditProfile />
                      </NavbarWrapper>
                    } />
                    <Route path="/complete-profile" element={
                      <NavbarWrapper>
                        <OnboardingProfile />
                      </NavbarWrapper>
                    } />
                    <Route path="/profile/revision-lists/:id" element={
                      <NavbarWrapper>
                        <RevisionListDetail />
                      </NavbarWrapper>
                    } />
                    <Route path="/enregistrements" element={
                      <NavbarWrapper>
                        <MesEnregistrements />
                      </NavbarWrapper>
                    } />
                    <Route path="/saved" element={<Navigate to="/enregistrements?onglet=favoris" replace />} />
                    <Route path="/documents" element={
                      <NavbarWrapper>
                        <MesDocuments />
                      </NavbarWrapper>
                    } />
                    {/* Plein écran, comme une application : ruban, feuille A4, barre d'état. */}
                    <Route path="/documents/:id" element={
                      <NavbarWrapper showNavbar={false} showFooter={false}>
                        <DocumentEditor />
                      </NavbarWrapper>
                    } />
                    <Route path="/classrooms" element={
                      <NavbarWrapper>
                        <ClassroomsPage />
                      </NavbarWrapper>
                    } />
                    <Route path="/classrooms/:id" element={
                      <NavbarWrapper>
                        <ClassroomDetailPage />
                      </NavbarWrapper>
                    } />
                    {/* Copies des élèves (15/10/2026) : évaluation (prof), correction d'une copie, copie corrigée (élève). */}
                    <Route path="/classrooms/:id/evaluations/:eid" element={
                      <NavbarWrapper><EvaluationPage /></NavbarWrapper>
                    } />
                    <Route path="/classrooms/:id/evaluations/:eid/copies/:copieId" element={
                      <NavbarWrapper showFooter={false}><CorrectionCopie /></NavbarWrapper>
                    } />
                    {/* Correction de sa propre copie par l'IA (20/10/2026, fonction cachée : admins et personnes autorisées). */}
                    <Route path="/correction-ia/:id" element={
                      <NavbarWrapper><CorrectionIAPage /></NavbarWrapper>
                    } />
                    <Route path="/mes-copies/:id" element={
                      <NavbarWrapper><MaCopiePage /></NavbarWrapper>
                    } />
                    {/* Feuilles de correction à imprimer (18/10/2026) : pleine page, comme l'aperçu PDF des sujets. */}
                    <Route path="/classrooms/:id/evaluations/:eid/copies/:copieId/pdf" element={<FeuilleCorrection source="prof" />} />
                    <Route path="/classrooms/:id/evaluations/:eid/corrections/pdf" element={<FeuilleCorrection source="prof" />} />
                    <Route path="/mes-copies/:id/pdf" element={<FeuilleCorrection source="eleve" />} />
                    {/* Concours */}
                    <Route path="/concours" element={
                      <NavbarWrapper><ConcoursListPage /></NavbarWrapper>
                    } />
                    <Route path="/concours/exams/:id" element={
                      <NavbarWrapper><ConcoursExamDetailPage /></NavbarWrapper>
                    } />
                    <Route path="/concours/simulate/:sessionId" element={
                      <NavbarWrapper showFooter={false}><ConcoursSimulatePage /></NavbarWrapper>
                    } />
                    <Route path="/concours/sessions" element={
                      <NavbarWrapper><ConcoursHistoryPage /></NavbarWrapper>
                    } />
                    <Route path="/concours/sessions/:sessionId/recap" element={
                      <NavbarWrapper showFooter={false}><ConcoursRecapPage /></NavbarWrapper>
                    } />
                    <Route path="/concours/tips" element={
                      <NavbarWrapper><ConcoursTipsListPage /></NavbarWrapper>
                    } />
                    <Route path="/concours/tips/:id" element={
                      <NavbarWrapper><ConcoursTipDetailPage /></NavbarWrapper>
                    } />
                    <Route path="/discussions" element={<NavbarWrapper><DiscussionsHub /></NavbarWrapper>} />
                    <Route path="/discussions/nouvelle" element={<NavbarWrapper><DiscussionForm /></NavbarWrapper>} />
                    <Route path="/discussions/:id" element={<NavbarWrapper><DiscussionThread /></NavbarWrapper>} />
                    <Route path="/discussions/:id/modifier" element={<NavbarWrapper><DiscussionForm /></NavbarWrapper>} />
                    <Route path="/messages" element={BOITE_ACTIVE ? <NavbarWrapper><MessagesPage /></NavbarWrapper> : <Navigate to="/" replace />} />
                    <Route path="/messages/:id" element={BOITE_ACTIVE ? <NavbarWrapper><MessagesPage /></NavbarWrapper> : <Navigate to="/" replace />} />
                    <Route path="/membres" element={MEMBRES_OUVERT ? <NavbarWrapper><Membres /></NavbarWrapper> : <MembresFerme />} />
                    <Route path="/defis" element={<NavbarWrapper><Defis /></NavbarWrapper>} />
                    <Route path="/astuces" element={<NavbarWrapper><Astuces /></NavbarWrapper>} />
                    <Route path="/defis/:date" element={<NavbarWrapper><DefiPasse /></NavbarWrapper>} />
                    <Route path="/pilotage" element={
                      <NavbarWrapper><PilotagePage /></NavbarWrapper>
                    } />
                    <Route path="/concours/admin" element={
                      <NavbarWrapper><ConcoursAdminPage /></NavbarWrapper>
                    } />
                    <Route path="/concours/admin/exams/:id/questions" element={
                      <NavbarWrapper><ConcoursExamQuestionsPage /></NavbarWrapper>
                    } />
                    <Route path="/concours/editor-test" element={
                      <NavbarWrapper><EditorTestPage /></NavbarWrapper>
                    } />
                    <Route path="/reviser" element={
                      <NavbarWrapper>
                        <Reviser />
                      </NavbarWrapper>
                    } />
                    {/* Anciennes adresses : « Préparer un DS » et « Mes révisions » sont des sections de Réviser. */}
                    <Route path="/revision-lists" element={<RevisionsRedirect />} />
                    <Route path="/revisions" element={<Navigate to="/reviser" replace />} />
                    {/* « Mon prochain DS » : plan de révision et DS blanc */}
                    <Route path="/revisions/ds/:id" element={
                      <NavbarWrapper>
                        <TestPlanPage />
                      </NavbarWrapper>
                    } />
                    <Route path="/revisions/ds/:id/blanc" element={
                      <NavbarWrapper>
                        <MockExamPage />
                      </NavbarWrapper>
                    } />
                    {/* Mon espace — features moved out of the profile page */}
                    {/* Un cahier ouvert (?nb=<id>) : la liseuse ; sans cahier, la liste vit dans Mes enregistrements. */}
                    <Route path="/notebooks" element={<NotebooksRoute />} />
                    <Route path="/progression" element={
                      <NavbarWrapper>
                        <ProgressionPage />
                      </NavbarWrapper>
                    } />
                    {/* Ancienne adresse de la page (« Statistiques », remplacée le 07/10/2026). */}
                    <Route path="/statistiques" element={<Navigate to="/progression" replace />} />
                    <Route path="/skill-iq" element={
                      <NavbarWrapper>
                        <SkillIQSection />
                      </NavbarWrapper>
                    } />

                    {/* ================================
                        EXERCISES - Structured Format
                    ================================ */}
                    <Route path="/exercises" element={
                      <NavbarWrapper>
                        <ContentSection contentType="exercise" />
                      </NavbarWrapper>
                    } />
                    {/* Pages par niveau et par chapitre (référencement) : la liste, déjà filtrée. */}
                    <Route path="/exercises/niveau/:level/:chapter?" element={
                      <NavbarWrapper>
                        <ContentHub contentType="exercise" />
                      </NavbarWrapper>
                    } />
                    <Route path="/lessons/niveau/:level/:chapter?" element={
                      <NavbarWrapper>
                        <ContentHub contentType="lesson" />
                      </NavbarWrapper>
                    } />
                    <Route path="/exams/niveau/:level/:chapter?" element={
                      <NavbarWrapper>
                        <ContentHub contentType="exam" />
                      </NavbarWrapper>
                    } />
                    <Route path="/exercises/new" element={
                      <NavbarWrapper showFooter={false}>
                        <ContentWizard />
                      </NavbarWrapper>
                    } />
                    {/* Feuilles A4 à exporter en PDF : pleine page, sans la barre latérale */}
                    <Route path="/exercises/:id/pdf" element={<PaperExport source="content" />} />
                    <Route path="/exams/:id/pdf" element={<PaperExport source="content" />} />
                    <Route path="/revision-lists/:id/pdf" element={<PaperExport source="revision-list" />} />
                    <Route path="/messages/liste/:id/pdf" element={BOITE_ACTIVE ? <PaperExport source="liste-recue" /> : <Navigate to="/" replace />} />
                    <Route path="/lessons/:id/pdf" element={<PaperExport source="content" />} />
                    <Route path="/notebooks/:id/pdf" element={<PaperExport source="notebook" />} />
                    <Route path="/pilotage/ia/:id/pdf" element={<PaperExport source="ia-draft" />} />
                    <Route path="/exercises/:id" element={
                      <NavbarWrapper>
                        <ContentDetail />
                      </NavbarWrapper>
                    } />
                    <Route path="/exercises/:id/edit" element={
                      <NavbarWrapper showFooter={false}>
                        <ContentWizard />
                      </NavbarWrapper>
                    } />
                    {/* Brouillon de Pilotage › À valider, modifié dans l'éditeur avant publication. */}
                    <Route path="/pilotage/brouillons/:brouillonId/modifier" element={
                      <NavbarWrapper showFooter={false}>
                        <ContentWizard />
                      </NavbarWrapper>
                    } />
                    {/* Legacy redirect */}
                    <Route path="/new" element={<Navigate to="/exercises/new" replace />} />
                    <Route path="/edit/:id" element={<RedirectWithParams to="/exercises/:id/edit" />} />

                    {/* ================================
                        EXAMS - Structured Format
                        (Using same components with exam type)
                    ================================ */}
                    <Route path="/exams" element={
                      <NavbarWrapper>
                        <ContentSection contentType="exam" />
                      </NavbarWrapper>
                    } />
                    {/* Examens nationaux : section à part (la section Examens ne garde que les devoirs). */}
                    <Route path="/exams/nationaux" element={
                      <NavbarWrapper>
                        <NationalSection />
                      </NavbarWrapper>
                    } />
                    <Route path="/exams/nationaux/:annee" element={
                      <NavbarWrapper>
                        <NationalYear />
                      </NavbarWrapper>
                    } />
                    <Route path="/exams/new" element={
                      <NavbarWrapper showFooter={false}>
                        <ContentWizard contentType="exam" />
                      </NavbarWrapper>
                    } />
                    <Route path="/exams/:id" element={
                      <NavbarWrapper>
                        <ContentDetail contentType="exam" />
                      </NavbarWrapper>
                    } />
                    <Route path="/exams/:id/edit" element={
                      <NavbarWrapper showFooter={false}>
                        <ContentWizard contentType="exam" />
                      </NavbarWrapper>
                    } />
                    {/* Legacy redirect */}
                    <Route path="/new-exam" element={<Navigate to="/exams/new" replace />} />
                    <Route path="/edit-exam/:id" element={<RedirectWithParams to="/exams/:id/edit" />} />

                    {/* ================================
                        LESSONS - Structured Format (Section-based)
                    ================================ */}
                    <Route path="/lessons" element={
                      <NavbarWrapper>
                        <ContentSection contentType="lesson" />
                      </NavbarWrapper>
                    } />
                    <Route path="/lessons/new" element={
                      <NavbarWrapper showFooter={false}>
                        <ContentWizard contentType="lesson" />
                      </NavbarWrapper>
                    } />
                    <Route path="/lessons/:id" element={
                      <NavbarWrapper>
                        <ContentDetail contentType="lesson" />
                      </NavbarWrapper>
                    } />
                    <Route path="/lessons/:id/edit" element={
                      <NavbarWrapper showFooter={false}>
                        <ContentWizard contentType="lesson" />
                      </NavbarWrapper>
                    } />
                    {/* Legacy redirect */}
                    <Route path="/new-lesson" element={<Navigate to="/lessons/new" replace />} />
                    <Route path="/edit-lesson/:id" element={<RedirectWithParams to="/lessons/:id/edit" />} />

                    {/* ================================
                        LEARNING PATHS
                    ================================ */}
                    {/* Parcours (12/11/2026) : la carte de progression remplace l'ancienne liste et l'ancienne page
                        d'un parcours ; leurs adresses y mènent. Le lecteur vidéo et le quiz restent sous /learning-path. */}
                    <Route path="/parcours/:id/contenu" element={
                      <NavbarWrapper><ParcoursGate><ParcoursContentEditor /></ParcoursGate></NavbarWrapper>
                    } />
                    <Route path="/parcours" element={
                      <NavbarWrapper>
                        <ParcoursGate><ParcoursPage /></ParcoursGate>
                      </NavbarWrapper>
                    } />
                    <Route path="/learning-path" element={<RedirectParcours />} />
                    <Route path="/learning-path/:id" element={<RedirectParcours />} />
                    <Route path="/learning-path/:pathId/chapters/:chapterId/videos/:videoId" element={
                      <NavbarWrapper showFooter={false}>
                        <ParcoursGate><ChapterVideo /></ParcoursGate>
                      </NavbarWrapper>
                    } />
                    <Route path="/learning-path/:pathId/chapters/:chapterId/quiz" element={
                      <NavbarWrapper showFooter={false}>
                        <ParcoursGate><ChapterQuiz /></ParcoursGate>
                      </NavbarWrapper>
                    } />
                    <Route path="/learning-path/create" element={
                      <NavbarWrapper>
                        <ParcoursGate><CreateLearningPath /></ParcoursGate>
                      </NavbarWrapper>
                    } />
                    <Route path="/learning-path/:id/edit" element={
                      <NavbarWrapper>
                        <ParcoursGate><CreateLearningPath /></ParcoursGate>
                      </NavbarWrapper>
                    } />
                    <Route path="/learning-path/:id/chapters/create" element={
                      <NavbarWrapper>
                        <ParcoursGate><CreatePathChapter /></ParcoursGate>
                      </NavbarWrapper>
                    } />

                    {/* Legacy /structured/* routes */}
                    <Route path="/structured/exercises" element={<Navigate to="/exercises" replace />} />
                    <Route path="/structured/exercises/new" element={<Navigate to="/exercises/new" replace />} />
                    <Route path="/structured/exercises/:id" element={<RedirectToExercise />} />
                    <Route path="/structured/exercises/:id/edit" element={<RedirectToExerciseEdit />} />
                    <Route path="/structured/exams" element={<Navigate to="/exams" replace />} />
                    <Route path="/structured/exams/:id" element={<RedirectWithParams to="/exams/:id" />} />
                    <Route path="/structured/lessons" element={<Navigate to="/lessons" replace />} />
                    <Route path="/structured/lessons/:id" element={<RedirectWithParams to="/lessons/:id" />} />
                    {/* Anciennes adresses des parcours (au pluriel) */}
                    <Route path="/learning-paths/*" element={<RedirectLearningPaths />} />

                    <Route path="*" element={
                      <NavbarWrapper>
                        <NotFound />
                      </NavbarWrapper>
                    } />
                  </Routes>
                  </Suspense>
                </div>
                </TourProvider>
              </FilterProvider>
            </AuthModalProvider>
            </MessagerieProvider>
          </AuthProvider>
        </ThemeProvider>
        </LangProvider>
      </BrowserRouter>
      </MotionConfig>
    </div>
  );
}

export default App;
