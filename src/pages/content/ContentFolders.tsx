/**
 * Listes en dossiers (10/10/2026) : le menu mène aux maths (seule matière), rangées comme des dossiers.
 *  - `levels`   : /exercises, /lessons, /exams — un dossier par niveau. Un élève qui a indiqué sa classe
 *                 arrive directement dans son niveau ; « ?niveau=tous » montre tous les niveaux.
 *  - `chapters` : /…/niveau/:level — un dossier par chapitre du programme ; un chapitre sans contenu est
 *                 un dossier grisé, « Vide pour l'instant », non cliquable.
 *  - `years`    : /exams/nationaux — le choix de la filière (15/12/2026 ; avant : un dossier par année).
 * Dans un dossier de chapitre ou d'année, les « fichiers » sont les cartes habituelles (ContentList).
 * Données : GET /api/hubs/niveaux/, /api/hubs/ (folders), /api/hubs/nationaux/ (backend caracteristics/hubs.py).
 * 11/10/2026 : même en-tête que la liste (FolderHeader : chemin, titre, une ligne, liens), la présentation pour
 * les moteurs de recherche en bas de page.
 */
import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigationType } from 'react-router-dom';
import { ArrowRight, Landmark, Plus, RotateCcw } from 'lucide-react';
import { Page, EmptyState } from '@/components/space/Page';
import { FolderAbout, FolderHeader, RelatedLinks } from '@/components/content/folders/FolderHeader';
import { useAuth } from '@/contexts/AuthContext';
import { useBreadcrumb } from '@/contexts/BreadcrumbContext';
import { SEO } from '@/components/layout/SEO';
import { CatchUpBanner } from '@/components/content/listing/CatchUpBanner';
import { FolderGrid, FolderSkeleton, type FolderGroup } from '@/components/content/folders/FolderGrid';
import {
  filierePath, getHub, getLevelFolders, getNationalYearsCached, hubPath, peekNationalYears, profileLevel, yearPath,
  type HubDevoirGroup, type HubFolder, type HubInfo, type LevelFolders, type NationalFiliere, type YearFolders,
} from '@/lib/api/hubApi';
import { dureeTexte, filiereBac } from '@/components/content/national/filieres';
import { canCreateContent } from '@/lib/features';
import { t } from '@/i18n';
import { trackAction, trackHubChoice } from '@/lib/usage';
import { bacNationalDecouvert } from '@/components/layout/bacNouveau';
import { LIST_SEO, NATIONAL, SECTION_OF, SECTION_TEXT, plural, type ContentKind } from './sections';

/** Retour (« Précédent ») sur une page de dossiers : la même hauteur qu'au départ (comme ContentList). */
function useScrollMemory(ready: boolean) {
  const { pathname, search } = useLocation();
  const navigationType = useNavigationType();
  const key = `fidni:dossiers:${pathname}${search}`;
  useLayoutEffect(() => {
    if (!ready || navigationType !== 'POP') return;
    try {
      const y = Number(sessionStorage.getItem(key));
      if (y > 0) window.scrollTo(0, y);
    } catch { /* stockage indisponible */ }
  }, [ready, key, navigationType]);
  useEffect(() => () => {
    try { sessionStorage.setItem(key, String(window.scrollY)); } catch { /* stockage indisponible */ }
  }, [key]);
}

export const ErrorBox: React.FC<{ onRetry: () => void }> = ({ onRetry }) => (
  <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#f0d5d1] bg-[#fbecea] px-4 py-3">
    <p className="flex-1 text-[13.5px] font-medium text-[#a23b34]">{t('Les dossiers n’ont pas pu se charger. Vérifie ta connexion.')}</p>
    <button type="button" onClick={onRetry} className="fd-btn-ghost min-h-10">
      <RotateCcw className="h-4 w-4" /> {t('Réessayer')}
    </button>
  </div>
);

/** Publier : l'équipe seulement pour l'instant (12/10/2026). */
const CreateButton: React.FC<{ kind: ContentKind }> = ({ kind }) => {
  const { user } = useAuth();
  if (!canCreateContent(user)) return null;
  const st = SECTION_TEXT[kind];
  return (
    <Link to={`${st.basePath}/new`} className="fd-btn-ghost min-h-10 flex-shrink-0" aria-label={t(st.createLabel)}>
      <Plus className="h-4 w-4" /> <span>{t(st.createLabel)}</span>
    </Link>
  );
};

/* ───────────────────────── Niveaux ───────────────────────── */

const LevelsView: React.FC<{ kind: ContentKind }> = ({ kind }) => {
  const section = SECTION_OF[kind];
  const st = SECTION_TEXT[kind];
  const location = useLocation();
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();
  const myLevel = profileLevel(user);
  const allLevels = new URLSearchParams(location.search).get('niveau') === 'tous';
  const redirect = !allLevels && !authLoading && isAuthenticated && myLevel ? hubPath(section, myLevel.slug) : null;
  const [data, setData] = useState<LevelFolders | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Visiteur (et robot de Google) : seulement les niveaux qui ont du contenu, sans « 3 chapitres sur 12 ».
  const member = useMemberView();

  useEffect(() => {
    if (redirect) return;
    let cancelled = false;
    setError(false);
    getLevelFolders(section)
      .then((d) => { if (!cancelled) setData(d); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [section, redirect, attempt]);
  useScrollMemory(!!data && !redirect);

  // Élève qui a indiqué sa classe : directement les chapitres de son niveau (il remonte d'un cran pour les autres).
  if (redirect) return <Navigate to={redirect} replace state={{ auto: true }} />;

  const groups: FolderGroup[] = data ? [{
    title: null,
    items: data.levels.filter((lv) => member || lv.count > 0).map((lv) => ({
      key: lv.id,
      name: lv.name,
      to: lv.url,
      count: lv.count,
      countLabel: plural(lv.count, st.noun),
      sub: !lv.chapters_total ? undefined
        : member ? (lv.chapters_filled > 1 ? t('{n} chapitres sur {total}', { n: lv.chapters_filled, total: lv.chapters_total }) : t('{n} chapitre sur {total}', { n: lv.chapters_filled, total: lv.chapters_total }))
          : (lv.chapters_filled > 1 ? t('{n} chapitres', { n: lv.chapters_filled }) : t('{n} chapitre', { n: lv.chapters_filled })),
      badge: myLevel && String(lv.id) === myLevel.id ? t('Ton niveau') : undefined,
      onOpen: () => trackAction('dossier-niveau'),
    })),
  }] : [];
  const total = data ? data.levels.reduce((n, lv) => n + lv.count, 0) : 0;

  return (
    <Page width="wide">
      <SEO title={LIST_SEO[kind].title} description={LIST_SEO[kind].description} canonicalUrl={st.basePath} />
      <FolderHeader title={t(st.title)} count={data ? total : null}
        summary={<p>{t(st.intro)}</p>}
        actions={<CreateButton kind={kind} />} />
      {error ? <ErrorBox onRetry={() => setAttempt((n) => n + 1)} />
        : !data || (authLoading && !allLevels) ? <FolderSkeleton n={4} />
          : <FolderGrid groups={groups} label={t('Niveaux – {title}', { title: t(st.title) })} />}
      {data && <LevelSommaires kind={kind} levels={data.levels.filter((lv) => lv.count > 0)} />}
      {kind === 'exam' && (
        <Link to="/exams/nationaux"
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-2xl border border-line bg-white px-4 py-3 text-[13.5px] text-ink-soft transition-[border-color,box-shadow] hover:border-[#cfc9bf] hover:shadow-[0_6px_16px_rgba(20,18,16,.06)]">
          <Landmark className="h-4 w-4 text-ink-faint" />
          {t('Les sujets du Bac national ont leur rubrique :')}{' '}<b className="font-semibold text-ink">{t('Bac national')}</b>
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </Page>
  );
};

/**
 * Sommaire de chaque niveau sous ses dossiers (11/11/2026 : la page des niveaux montrait quatre dossiers sur un
 * écran vide). Comme la table des matières d'un manuel : chapitres numérotés dans l'ordre du programme, avec leur
 * nombre de contenus ; un clic mène au chapitre. Chapitres vides omis. Données : GET /api/hubs/ par niveau.
 */
const LevelSommaires: React.FC<{ kind: ContentKind; levels: LevelFolders['levels'] }> = ({ kind, levels }) => {
  const section = SECTION_OF[kind];
  const st = SECTION_TEXT[kind];
  const [hubs, setHubs] = useState<Record<string, HubInfo | null>>({});
  const slugs = levels.map((lv) => lv.slug).join(',');

  useEffect(() => {
    let cancelled = false;
    for (const lv of levels) {
      getHub(section, lv.slug)
        .then((h) => { if (!cancelled) setHubs((m) => ({ ...m, [lv.slug]: h })); })
        .catch(() => { if (!cancelled) setHubs((m) => ({ ...m, [lv.slug]: null })); });
    }
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, slugs]);

  if (levels.length === 0) return null;
  return (
    <section aria-labelledby="sommaires-titre" className="mt-12">
      <h2 id="sommaires-titre" className="mb-4 text-[15px] font-semibold text-ink">{t('Sommaire par niveau')}</h2>
      <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 xl:grid-cols-4">
        {levels.map((lv) => {
          const hub = hubs[lv.slug];
          const chapters = hub?.chapters.filter((c) => c.count > 0) ?? [];
          return (
            <div key={lv.id} className="min-w-0">
              <Link to={lv.url} className="group flex items-baseline justify-between gap-2 border-b border-line pb-2">
                <span className="text-[14.5px] font-semibold text-ink group-hover:text-brand-hover">{lv.name}</span>
                <span className="fd-nums shrink-0 text-[12.5px] text-ink-faint">{plural(lv.count, st.noun)}</span>
              </Link>
              {hub === undefined ? (
                <div className="mt-3 flex flex-col gap-3" aria-hidden>
                  {[0, 1, 2, 3].map((i) => <span key={i} className="h-3.5 animate-pulse rounded bg-[#efece6]" style={{ width: `${80 - i * 12}%` }} />)}
                </div>
              ) : hub === null ? (
                <p className="mt-3 text-[13px] text-ink-faint">{t('Le sommaire n’a pas pu s’afficher.')}</p>
              ) : (
                <ol className="mt-1">
                  {chapters.map((c, i) => (
                    <li key={c.id}>
                      <Link to={c.url}
                        className="group flex items-baseline gap-3 rounded-md py-2 text-[13.5px] transition-colors hover:text-brand-hover">
                        <span className="fd-nums w-5 shrink-0 text-[12px] text-ink-faint" style={{ fontFamily: 'var(--fd-mono)' }}>
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span className="min-w-0 flex-1 text-ink-soft group-hover:text-brand-hover">{c.name}</span>
                        <span className="fd-nums shrink-0 text-[12px] text-ink-faint">{c.count}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

/** Vue « membre » (carte complète du programme, dossiers vides compris) : connecté, ou session en cours de
 *  chargement (pas de dossiers qui disparaissent puis reviennent au démarrage). */
function useMemberView() {
  const { isAuthenticated, isLoading } = useAuth();
  const hadSession = useMemo(() => { try { return !!localStorage.getItem('token'); } catch { return false; } }, []);
  return isAuthenticated || (isLoading && hadSession);
}

/* ───────────────────────── Chapitres d'un niveau ───────────────────────── */

/** Dossiers regroupés par sous-domaine, dans l'ordre reçu (le serveur les trie dans l'ordre du programme officiel). */
function groupFolders(folders: HubFolder[], kind: ContentKind): FolderGroup[] {
  const st = SECTION_TEXT[kind];
  const groups: FolderGroup[] = [];
  for (const f of folders) {
    const title = f.subfield ?? null;
    let g = groups.find((x) => x.title === title);
    if (!g) { g = { title, items: [] }; groups.push(g); }
    g.items.push({
      key: f.id,
      name: f.name,
      to: f.url,
      count: f.count,
      countLabel: plural(f.count, st.noun),
      progress: f.mine ?? null,
      doneWord: st.doneWord,
      aussi: f.aussi,
      // Le chapitre choisi est compté à l'ouverture de sa liste (ContentList, trackHubChoice).
      onOpen: () => trackAction('dossier-chapitre'),
    });
  }
  return groups;
}

/* ───────────────────────── Devoirs : par numéro ou par chapitre ───────────────────────── */

// Devoirs d'un niveau (Natsu, 16/11/2026, retours d'élèves) : rangés d'abord par semestre puis par numéro
// (« Devoir surveillé n° 2 » du semestre 1), les chapitres en second choix. Choix gardé sur cet appareil.
type Rangement = 'numero' | 'chapitre';
const RANGEMENT_KEY = 'fidni:devoirs:rangement';

function useRangement(): [Rangement, (r: Rangement) => void] {
  const [value, setValue] = useState<Rangement>(() => {
    try { return localStorage.getItem(RANGEMENT_KEY) === 'chapitre' ? 'chapitre' : 'numero'; } catch { return 'numero'; }
  });
  const choose = (r: Rangement) => {
    setValue(r);
    try { localStorage.setItem(RANGEMENT_KEY, r); } catch { /* stockage indisponible */ }
  };
  return [value, choose];
}

const RangementToggle: React.FC<{ value: Rangement; onChange: (r: Rangement) => void }> = ({ value, onChange }) => (
  <div role="radiogroup" aria-label={t('Ranger les devoirs')} className="mb-4 inline-flex rounded-xl border border-line bg-white p-0.5">
    {([['numero', 'Par numéro'], ['chapitre', 'Par chapitre']] as const).map(([r, label]) => (
      <button key={r} type="button" role="radio" aria-checked={value === r}
        onClick={() => { if (value !== r) { onChange(r); trackAction(r === 'numero' ? 'devoirs-par-numero' : 'devoirs-par-chapitre'); } }}
        className={`inline-flex h-9 items-center rounded-[10px] px-3.5 text-[13.5px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
          value === r ? 'bg-[#f2f1ee] text-ink' : 'text-ink-faint hover:text-ink'}`}>
        {t(label)}
      </button>
    ))}
  </div>
);

/** Dossiers « Devoir surveillé n° 1, n° 2… » de chaque semestre (hubs.py `devoirs`). */
function devoirGroups(groups: HubDevoirGroup[]): FolderGroup[] {
  const st = SECTION_TEXT.exam;
  // Les deux semestres toujours affichés : un semestre sans devoir encore est « À venir » (Natsu, 16/11/2026).
  const all = [1, 2].map((n) => groups.find((g) => g.semestre === n) ?? { semestre: n, folders: [] });
  return all.map((g) => ({
    title: t('Semestre {n}', { n: g.semestre }),
    emptyNote: t('À venir'),
    items: g.folders.map((f) => ({
      key: f.slug,
      name: f.numero ? t('Devoir surveillé n° {n}', { n: f.numero }) : t('Autres devoirs'),
      to: f.url,
      count: f.count,
      countLabel: plural(f.count, st.noun),
      progress: f.mine ?? null,
      doneWord: st.doneWord,
      onOpen: () => trackAction('dossier-devoir'),
    })),
  }));
}

const ChaptersView: React.FC<{ kind: ContentKind; hub: HubInfo; onProgress?: () => void }> = ({ kind, hub, onProgress }) => {
  const st = SECTION_TEXT[kind];
  const section = SECTION_OF[kind];
  const location = useLocation();
  const navigationType = useNavigationType();
  const { isAuthenticated, user } = useAuth();
  const canCreate = canCreateContent(user);
  const { setCrumbs } = useBreadcrumb();
  const levelsPath = `${st.basePath}?niveau=tous`;

  // Barre du haut (téléphone : « ‹ Exercices » remonte aux niveaux) et entrée du menu.
  useEffect(() => {
    setCrumbs([{ label: t(st.title), to: levelsPath }, { label: hub.level.name }], st.basePath);
    return () => setCrumbs(null);
  }, [hub.level.name, st.title, st.basePath, levelsPath, setCrumbs]);

  // Niveau choisi depuis le site, mesuré comme un filtre. Pas une arrivée directe (location.key « default »), ni un
  // retour (« Précédent »), ni la redirection automatique de l'élève vers son niveau (state.auto).
  useEffect(() => {
    const auto = (location.state as { auto?: boolean } | null)?.auto;
    if (location.key !== 'default' && navigationType !== 'POP' && !auto) trackHubChoice(kind, hub.level.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hub.level.id, kind]);
  useScrollMemory(true);

  // Serveur plus ancien (sans `folders`) : les chapitres qui ont du contenu. Visiteur (et robot de Google) :
  // pas de dossiers vides (« Vide pour l'instant » faisait site en construction) ; un membre voit tout le programme.
  const member = useMemberView();
  const folders: HubFolder[] = useMemo(
    () => (hub.folders ?? hub.chapters.map((c) => ({ ...c, subfield: null }))).filter((f) => member || f.count > 0),
    [hub.folders, hub.chapters, member],
  );
  const groups = useMemo(() => {
    const g = groupFolders(folders, kind);
    // Contenus du niveau rangés dans aucun de ses chapitres : un dossier à part, sinon introuvables d'ici.
    if (hub.unfiled) {
      g.push({ title: t('Autres'), items: [{
        key: 'sans-chapitre', name: t('Sans chapitre'), count: hub.unfiled, countLabel: plural(hub.unfiled, st.noun),
        to: `${st.basePath}?classLevels=${hub.level.id}&sansChapitre=true`, onOpen: () => trackAction('dossier-chapitre'),
      }] });
    }
    return g;
  }, [folders, kind, hub.unfiled, hub.level.id, st.noun, st.basePath]);
  const filled = folders.filter((f) => f.count > 0).length;
  // Devoirs : par numéro (défaut) ou par chapitre.
  const [rangement, setRangement] = useRangement();
  const devoirs = kind === 'exam' && hub.devoirs?.length ? hub.devoirs : null;
  const parNumero = !!devoirs && rangement === 'numero';
  const numeroGroups = useMemo(() => (devoirs ? devoirGroups(devoirs) : []), [devoirs]);
  // Où en est l'élève dans ce niveau (contenus terminés, tous chapitres confondus).
  const done = folders.reduce((n, f) => n + (f.mine?.done ?? 0), 0);
  const success = folders.reduce((n, f) => n + (f.mine?.success ?? 0), 0);

  return (
    <Page width="wide">
      <SEO title={hub.title} description={hub.description} canonicalUrl={hub.url} noindex={!hub.indexable} />
      <FolderHeader
        crumbs={[{ label: t(st.title), to: levelsPath }]}
        title={hub.h1}
        emphasis={hub.level.name}
        summary={(
          <p className="fd-nums">
            <span className="font-medium text-ink-soft">{plural(hub.count, st.noun)}</span>
            {/* Par numéro : le nombre de chapitres ne dit rien des dossiers affichés. */}
            {!parNumero && ' '}{parNumero ? null : member
              ? (filled > 1 ? t('dans {n} chapitres sur {total}', { n: filled, total: folders.length }) : t('dans {n} chapitre sur {total}', { n: filled, total: folders.length }))
              : (filled > 1 ? t('dans {n} chapitres', { n: filled }) : t('dans {n} chapitre', { n: filled }))}
            {isAuthenticated && done > 0 && (
              <>
                {' · '}<b className="font-semibold text-ink-soft">{done}</b> {t(done > 1 ? st.doneWord[1] : st.doneWord[0])}
                {kind !== 'lesson' && success > 0 && <> · <b className="font-semibold text-brand-hover">{success}</b> {success > 1 ? t('réussis') : t('réussi')}</>}
                {kind !== 'lesson' && done - success > 0 && <> · <b className="font-semibold text-gold-strong">{done - success}</b> {t('à revoir')}</>}
              </>
            )}
          </p>
        )}
        actions={hub.related.length > 0 || canCreate ? <><RelatedLinks related={hub.related} /><CreateButton kind={kind} /></> : undefined}
      />
      {/* À évaluer : seulement ce niveau ; une évaluation met à jour les dossiers (« 3 faits »). */}
      {isAuthenticated && kind !== 'lesson' && (
        <CatchUpBanner kind={kind} level={hub.level.id} onEvaluated={onProgress} />
      )}
      {devoirs && <RangementToggle value={rangement} onChange={setRangement} />}
      {parNumero ? (
        <FolderGrid alwaysTitled groups={numeroGroups} label={t('Devoirs par numéro – {level}', { level: hub.level.name })} />
      ) : folders.length === 0 ? (
        <EmptyState icon={Landmark} tone="ink" compact title={t('Aucun chapitre pour l’instant')}
          text={t('Aucun chapitre n’est encore rattaché à ce niveau.')} />
      ) : (
        <FolderGrid groups={groups} label={t('Chapitres – {level}', { level: hub.level.name })} />
      )}
      {section === 'exams' && (
        <p className="mt-6 text-[13px] text-ink-faint">
          {t('Les sujets du Bac national sont dans')}{' '}<Link to="/exams/nationaux" className="font-semibold text-brand-hover hover:underline">{t('Bac national')}</Link>.
        </p>
      )}
      {/* Présentation pour les moteurs de recherche (même texte que la page pré-remplie), en bas de page. */}
      {hub.intro && <FolderAbout>{hub.intro}</FolderAbout>}
    </Page>
  );
};

/* ───────────────────────── Bac national : filières ───────────────────────── */

/** Carte d'une filière, à la manière de l'en-tête d'un sujet national : la filière, puis sujets, durée, coefficient. */
const FiliereCard: React.FC<{ f: NationalFiliere; mine: boolean }> = ({ f, mine }) => {
  const info = filiereBac(f.name);
  const dated = f.years.map((y) => y.year).filter((y): y is number => y != null);
  const lo = dated.length ? Math.min(...dated) : null;
  const hi = dated.length ? Math.max(...dated) : null;
  const sessions = lo == null ? null : lo === hi ? t('Session {y}', { y: lo }) : t('Sessions {a} à {b}', { a: lo, b: hi! });
  const cell = 'flex flex-col gap-0.5 px-4 py-3 sm:px-5';
  const label = 'text-[12px] font-medium text-ink-faint';
  const value = 'fd-nums text-[17px] font-semibold text-ink';
  return (
    <Link to={filierePath(f.slug)} onClick={() => trackAction('dossier-filiere')}
      aria-label={t('{name} : {count}', { name: f.name, count: plural(f.count, ['sujet', 'sujets']) })}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white transition-colors hover:border-[#cfc9bf] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper">
      <div className="relative px-4 pb-4 pt-4 sm:px-5 sm:pt-5">
        <p className="text-[12.5px] text-ink-faint">{t('Examen national unifié du baccalauréat')}</p>
        <p className="fd-display mt-1.5 text-ink" style={{ fontSize: 'clamp(24px, 2.6vw, 30px)', lineHeight: 1.1 }}>{f.name}</p>
        {info && <p className="mt-1 text-[14px] text-ink-soft">{info.officiel}</p>}
        {mine && (
          <span className="absolute end-4 top-4 rounded-full bg-brand-soft px-2.5 py-0.5 text-[12px] font-semibold text-brand-hover sm:end-5 sm:top-5">{t('Ta filière')}</span>
        )}
      </div>
      <div className="grid grid-cols-3 divide-x divide-line border-y border-line rtl:divide-x-reverse">
        <div className={cell}><span className={label}>{t('Sujets')}</span><span className={value}>{f.count}</span></div>
        <div className={cell}><span className={label}>{t('Durée')}</span><span className={value}>{info ? dureeTexte(info.minutes) : '–'}</span></div>
        <div className={cell}><span className={label}>{t('Coefficient')}</span><span className={value}>{info ? info.coefficient : '–'}</span></div>
      </div>
      <div className="mt-auto flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <span className="fd-nums text-[13px] text-ink-faint">{sessions}</span>
        <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-brand-hover">
          {t('Voir les sujets')}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 motion-reduce:transform-none" aria-hidden />
        </span>
      </div>
    </Link>
  );
};

const NationalView: React.FC = () => {
  const { user } = useAuth();
  const myLevel = profileLevel(user);
  const [data, setData] = useState<YearFolders | null>(peekNationalYears);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Page ouverte : plus de « Nouveau » à côté de « Bac national » dans le menu.
  useEffect(() => { bacNationalDecouvert(); }, []);

  useEffect(() => {
    let cancelled = false;
    setError(false);
    getNationalYearsCached()
      .then((d) => { if (!cancelled) setData(d); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [attempt]);
  useScrollMemory(!!data);

  const filieres = data?.filieres ?? null;
  const years = data?.years ?? [];
  const total = data ? years.reduce((n, y) => n + y.count, 0) : 0;
  // Serveur plus ancien (sans filières) : les dossiers par année, comme avant.
  const yearGroups: FolderGroup[] = [{
    title: null,
    items: years.map((y) => ({
      key: y.year ?? 'aucune',
      name: y.year ? t('Bac {year}', { year: y.year }) : t('Année non précisée'),
      to: yearPath(y.year),
      count: y.count,
      countLabel: plural(y.count, ['sujet', 'sujets']),
      sub: y.levels.length ? y.levels.join(' · ') : undefined,
      onOpen: () => trackAction('dossier-annee'),
    })),
  }];
  const datedYears = years.filter((y) => y.year != null);

  return (
    <Page width="wide">
      <SEO title={NATIONAL.seoTitle} description={NATIONAL.seoDescription} canonicalUrl="/exams/nationaux"
        noindex={!!data && years.length === 0} />
      <FolderHeader title={t(NATIONAL.title)} count={data ? total : null}
        summary={<p>{t(NATIONAL.subtitle)} {filieres ? t('Choisis ta filière.') : t('Un dossier par année.')}</p>}
        actions={<CreateButton kind="exam" />} />
      {error ? <ErrorBox onRetry={() => setAttempt((n) => n + 1)} />
        : !data ? <FolderSkeleton n={2} />
          : years.length === 0 ? (
            <EmptyState icon={Landmark} tone="gold" title={t('Les sujets nationaux arrivent bientôt')}
              text={t('Bientôt ici : les sujets du Bac national corrigés.')}
              action={<Link to="/exams" className="fd-btn-primary min-h-10">{t('Voir les devoirs surveillés')}</Link>} />
          ) : filieres && filieres.length > 0 ? (
            <>
              <ul className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2" aria-label={t('Filières du Bac national')}>
                {filieres.map((f) => (
                  <li key={f.id}><FiliereCard f={f} mine={myLevel?.slug === f.slug} /></li>
                ))}
              </ul>
              {/* Une année, toutes filières : les anciennes adresses restent (liens, moteurs de recherche). */}
              {datedYears.length > 0 && (
                <nav aria-label={t('Par année')} className="mt-7 flex flex-wrap items-center gap-2 text-[13px] text-ink-faint">
                  <span className="pe-1">{t('Par année, toutes filières :')}</span>
                  {datedYears.map((y) => (
                    <Link key={y.year} to={yearPath(y.year)} onClick={() => trackAction('dossier-annee')}
                      className="fd-nums inline-flex min-h-9 items-center rounded-full border border-line bg-white px-3 font-medium text-ink-soft hover:border-[#cfc9bf] hover:text-ink">
                      {y.year}
                    </Link>
                  ))}
                </nav>
              )}
            </>
          ) : <FolderGrid groups={yearGroups} label={t('Années du Bac national')} />}
    </Page>
  );
};

type Props =
  | { view: 'levels'; contentType: ContentKind }
  | { view: 'chapters'; contentType: ContentKind; hub: HubInfo; onProgress?: () => void }
  | { view: 'years' };

export const ContentFolders: React.FC<Props> = (props) => {
  if (props.view === 'years') return <NationalView />;
  if (props.view === 'chapters') return <ChaptersView kind={props.contentType} hub={props.hub} onProgress={props.onProgress} />;
  return <LevelsView kind={props.contentType} />;
};

export default ContentFolders;
