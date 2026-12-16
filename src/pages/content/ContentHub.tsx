// Rubriques Exercices / Leçons / Devoirs / Bac national, rangées en dossiers (10/10/2026) :
//  - /exercises (/lessons, /exams)        → dossiers de niveaux (ContentFolders « levels ») ;
//  - /exercises/niveau/:level             → dossiers de chapitres du niveau (« chapters ») ;
//  - /exercises/niveau/:level/:chapter    → le dossier ouvert : les cartes habituelles (ContentList) ;
//  - /exams/nationaux                     → choix de la filière (15/12/2026) ;
//  - /exams/nationaux/:filiere            → les sujets de la filière, frise des années (« 2eme-bac-sm ») ;
//  - /exams/nationaux/:annee              → les sujets d'une année, toutes filières (anciennes adresses, sitemap).
// Une adresse avec des paramètres de liste (anciens liens, « S'entraîner », recherche) garde la liste filtrée.
// Titres et textes des pages de niveau et de chapitre : backend (apps/caracteristics/hubs.py), identiques à la
// page pré-remplie que lisent les moteurs de recherche (config/seo.py).
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ContentList } from './ContentList';
import { ContentFolders, ErrorBox } from './ContentFolders';
import { NotFound } from '@/pages/NotFound';
import { Page, CardsSkeleton } from '@/components/space/Page';
import { FolderSkeleton } from '@/components/content/folders/FolderGrid';
import { useAuth } from '@/contexts/AuthContext';
import { bacNationalDecouvert } from '@/components/layout/bacNouveau';
import { getHub, getNationalYearsCached, peekNationalYears, type HubInfo, type YearFolders } from '@/lib/api/hubApi';
import { SECTION_OF, hasListParams, type ContentKind } from './sections';
import { t } from '@/i18n';

// Pages déjà chargées dans l'onglet : un retour (« Précédent ») réaffiche les dossiers tout de suite, à la même
// hauteur, au lieu d'un chargement qui ramenait en haut de la page.
const hubCache = new Map<string, HubInfo>();
const HUB_CACHE_MAX = 20;

/** Pendant le chargement : la forme de la page (en-tête, dossiers ou cartes), pas une roue au milieu du vide. */
const Loading: React.FC<{ folders: boolean }> = ({ folders }) => (
  <Page width="wide">
    <div className="mb-5 animate-pulse sm:mb-7" role="status" aria-label={t('Chargement de la page')}>
      <div className="h-4 w-40 rounded bg-[#efece6]" />
      <div className="mt-4 h-9 w-2/3 max-w-md rounded-lg bg-[#efece6]" />
      <div className="mt-3 h-3.5 w-48 rounded bg-[#f2f1ee]" />
    </div>
    {folders ? <FolderSkeleton n={6} /> : <CardsSkeleton n={4} className="lg:grid-cols-2" />}
  </Page>
);

export const ContentHub: React.FC<{ contentType: ContentKind }> = ({ contentType }) => {
  const { level = '', chapter } = useParams<{ level: string; chapter?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const section = SECTION_OF[contentType];
  // Page d'un niveau sans paramètre de liste : ses chapitres en dossiers.
  const folders = !chapter && !hasListParams(location.search);
  // Dossiers : rechargés à la connexion et après une évaluation (ce que l'élève a terminé dans chaque chapitre).
  const viewer = folders ? user?.id ?? null : null;
  const cacheKey = `${section}|${level}|${chapter ?? ''}|${viewer ?? ''}`;
  const [hub, setHub] = useState<HubInfo | null>(() => hubCache.get(cacheKey) ?? null);
  const [missing, setMissing] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setMissing(false);
    const cached = hubCache.get(cacheKey);
    if (cached) setHub(cached);
    getHub(section, level, chapter)
      .then((data) => {
        if (cancelled) return;
        // Chapitre renommé ou absorbé (programme officiel) : on remplace l'adresse, filtres compris.
        if (data.redirect) {
          navigate(data.redirect + location.search + location.hash, { replace: true });
          return;
        }
        hubCache.delete(cacheKey);
        hubCache.set(cacheKey, data);
        if (hubCache.size > HUB_CACHE_MAX) hubCache.delete(hubCache.keys().next().value as string);
        setHub(data);
      })
      .catch(() => { if (!cancelled) setMissing(true); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, level, chapter, cacheKey, reload]);

  if (missing) return <NotFound />;
  // Autre rubrique, niveau ou chapitre : rien de l'ancien pendant le chargement (la même instance sert aux
  // trois rubriques : /exercises/niveau/… → /lessons/niveau/… garderait sinon la page des exercices).
  const current = hub && hub.section === section && hub.level.slug === level
    && (hub.chapter?.slug ?? hub.devoir?.slug ?? undefined) === (chapter || undefined) ? hub : null;
  if (!current) return <Loading folders={folders} />;
  if (folders) {
    return <ContentFolders key={current.url} view="chapters" contentType={contentType} hub={current}
      onProgress={() => setReload((n) => n + 1)} />;
  }
  // key : un autre niveau ou chapitre repart d'une liste neuve (filtres de la nouvelle page).
  return <ContentList key={current.url} contentType={contentType} hub={current} />;
};

/** /exercises, /lessons, /exams : les dossiers de niveaux (la liste filtrée si l'adresse a des filtres). */
export const ContentSection: React.FC<{ contentType: ContentKind }> = ({ contentType }) => {
  const location = useLocation();
  if (hasListParams(location.search)) return <ContentList key={`${contentType}-liste`} contentType={contentType} />;
  return <ContentFolders key={contentType} view="levels" contentType={contentType} />;
};

/** /exams/nationaux : le choix de la filière (la liste filtrée si l'adresse a des filtres). */
export const NationalSection: React.FC = () => {
  const location = useLocation();
  if (hasListParams(location.search)) return <ContentList key="nationaux" contentType="exam" national />;
  return <ContentFolders view="years" />;
};

/** /exams/nationaux/:filiere : les sujets d'une filière (niveau imposé), avec la frise de ses années. */
const NationalFilierePage: React.FC<{ slug: string }> = ({ slug }) => {
  const [data, setData] = useState<YearFolders | null>(peekNationalYears);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Filière ouverte depuis le menu : plus de « Nouveau » à côté de « Bac national ».
  useEffect(() => { bacNationalDecouvert(); }, []);
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    getNationalYearsCached()
      .then((d) => { if (!cancelled) setData(d); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [attempt]);
  // Réseau coupé ou serveur qui redémarre : réessayer, pas « page introuvable ».
  if (failed && !data) return <Page width="wide"><ErrorBox onRetry={() => setAttempt((n) => n + 1)} /></Page>;
  if (!data) return <Loading folders={false} />;
  const filiere = data.filieres?.find((f) => f.slug === slug);
  if (!filiere) return <NotFound />;
  return <ContentList key={`nationaux-${slug}`} contentType="exam" national nationalFiliere={filiere} filieres={data.filieres} />;
};

/** /exams/nationaux/:annee : les sujets d'une année (« aucune » : sujets sans année) ; un nom de filière : sa page. */
export const NationalYear: React.FC = () => {
  const { annee = '' } = useParams<{ annee: string }>();
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(annee) && !/^(\d{4}|aucune)$/.test(annee)) return <NationalFilierePage slug={annee} />;
  if (!/^(\d{4}|aucune)$/.test(annee)) return <NotFound />;
  return <ContentList key={`nationaux-${annee}`} contentType="exam" national nationalYear={annee} />;
};

export default ContentHub;
