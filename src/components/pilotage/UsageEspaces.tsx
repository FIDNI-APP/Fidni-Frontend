/**
 * Pilotage › Usage › « Par espace du site » (01/12/2026, Natsu : « il y a trop de trucs, je n'arrive pas à localiser
 * chaque page ou chaque fonctionnalité »).
 *
 * Avant : trois longues listes séparées (fonctionnalités en base, gestes du navigateur, pages visitées). Maintenant :
 * un espace du site par ligne, dans l'ordre du menu (toujours au même endroit), avec ses pages, ce que les membres y
 * font et les clics mesurés ; un champ « Chercher » pour trouver une page ou une fonction (« astuces », « quiz »…).
 * Une page jamais vue ou une fonction jamais utilisée reste dans son espace, grisée. Un clic sur une ligne ouvre sa
 * courbe (SerieModal). Une clé que cette carte ne connaît pas tombe dans « Autres » : rien ne disparaît.
 */
import React, { useMemo, useState } from 'react';
import { ChevronRight, LineChart, Search, X } from 'lucide-react';
import { PAGES, pageInfo } from '@/lib/usage';
import type { SerieTarget } from './SerieModal';

export interface UsageFeature {
  key: string; label: string; source: 'base' | 'navigateur' | 'filtre';
  actions: number; users: number | null; visits?: number; previous: number | null;
}
export interface UsagePage { page: string; views: number; visits: number }
export interface CorrectionsOffertes {
  eleves: number; offertes: number; utilisees: number; eleves_utilise: number;
  recompense: { eleves: number; utilisees: number; eleves_utilise: number; fenetre_vue: number };
}

interface Espace {
  key: string;
  label: string;
  /** Motifs de route exacts (lib/usage.ts PAGES). */
  pages?: string[];
  /** Début de motif : toutes les pages qui commencent ainsi. */
  prefixes?: string[];
  /** Clés des fonctionnalités en base et des gestes du navigateur. */
  cles?: string[];
}

// Ordre du menu du site : un espace reste toujours au même endroit, quel que soit son usage.
const ESPACES: Espace[] = [
  { key: 'accueil', label: 'Accueil', pages: ['/'],
    cles: ['accueil-reprendre', 'accueil-pour-toi', 'accueil-objectif', 'accueil-progression', 'accueil-courbe', 'quiz-bandeau', 'annoncer-ds'] },
  { key: 'listes', label: 'Listes d’exercices, d’examens et de leçons',
    pages: ['/exercises', '/exercises/niveau/:level/:chapter?', '/exams', '/exams/nationaux', '/exams/nationaux/:annee',
      '/exams/niveau/:level/:chapter?', '/lessons', '/lessons/niveau/:level/:chapter?'],
    cles: ['dossier-niveau', 'dossier-chapitre', 'dossier-annee', 'dossier-devoir', 'devoirs-par-numero', 'devoirs-par-chapitre',
      'recherche-liste', 'charger-plus', 'affichage-enonces', 'rattrapage-liste', 'pas_encore_fait', 'enseignant-carte',
      'liste-progression', 'serie-ordre', 'serie-existante'] },
  { key: 'contenu', label: 'Page d’un exercice, d’un examen ou d’une leçon',
    pages: ['/exercises/:id', '/exercises/:id/pdf', '/exams/:id', '/exams/:id/pdf', '/lessons/:id', '/lessons/:id/pdf'],
    cles: ['auto_evaluation', 'termine', 'tout-reussi', 'voir-indication', 'voir-solution', 'toutes-solutions', 'solution_vue',
      'trouve-apres-solution', 'onglet-solutions', 'solution', 'jaime', 'ressenti', 'commentaire_contenu', 'commentaire',
      'signalement', 'signaler-ouvert', 'partager', 'imprimer', 'plein-ecran', 'vue-sujet-feuille', 'vue-sujet-detaillee',
      'epreuve-demarree', 'epreuve-terminee', 'chrono', 'chrono-demarre', 'similaire', 'suivant-apres-resultat',
      'retour-liste', 'lecon-interactive', 'sommaire-lecon', 'enseignant-page'] },
  { key: 'quiz', label: 'Quiz par chapitre', pages: ['/skill-iq'],
    cles: ['skilliq', 'quiz-decouvert', 'quiz-repris', 'quiz-refait', 'quiz-dernier-resultat'] },
  { key: 'progression', label: 'Ma progression', pages: ['/progression', '/statistiques'],
    cles: ['prog-onglet', 'prog-periode', 'prog-tuile', 'prog-jour', 'prog-chapitre', 'prog-temps-detail', 'prog-point-faible', 'prog-entrainer'] },
  { key: 'reviser', label: 'Réviser et DS',
    pages: ['/reviser', '/revisions', '/revision-lists', '/revision-lists/:id/pdf', '/profile/revision-lists/:id',
      '/revisions/ds/:id', '/revisions/ds/:id/blanc'],
    cles: ['ds', 'ds_blanc', 'note_ds', 'liste', 'liste_creee', 'mode-revision'] },
  { key: 'defi', label: 'Défi du jour', pages: ['/defis', '/defis/:date'],
    cles: ['defi', 'defi-repondu', 'defi-trouve', 'defi-indice', 'defi-solution', 'defi-archives'] },
  { key: 'astuces', label: 'Astuces', pages: ['/astuces'], cles: ['astuce-ouverte'] },
  { key: 'copie', label: 'Corriger ma copie', pages: ['/correction-ia/:id', '/mes-copies/:id', '/mes-copies/:id/pdf'],
    cles: ['correction_copie'] },
  { key: 'enregistrements', label: 'Enregistrements, cahiers et documents',
    pages: ['/enregistrements', '/saved', '/notebooks', '/notebooks/:id/pdf', '/documents', '/documents/:id'],
    cles: ['favoris', 'cahier', 'annotation'] },
  { key: 'communaute', label: 'Forum et communauté', pages: ['/membres', '/profile/:username'],
    prefixes: ['/discussions', '/messages'], cles: ['forum', 'reponse_discussion', 'abonnement'] },
  { key: 'classes', label: 'Classes', prefixes: ['/classrooms'], cles: ['classe'] },
  { key: 'concours', label: 'Concours', prefixes: ['/concours'], cles: ['concours'] },
  { key: 'parcours', label: 'Parcours vidéo', prefixes: ['/parcours', '/learning-path'] },
  { key: 'compte', label: 'Inscription et compte',
    pages: ['/login', '/signup', '/verify-email', '/reset-password', '/complete-profile', '/profile/:username/edit'],
    cles: ['auth-ouverte', 'connexion-google'] },
  { key: 'reglages', label: 'Recherche, réglages et aide', pages: ['/search'],
    cles: ['recherche', 'recherche-vide', 'mode-sombre', 'langue-ar', 'langue-fr', 'visite-auto', 'visite-guidee',
      'visite-finie', 'visite-passee', 'nouveautes-vue', 'nouveautes-finie', 'nouveautes-cta', 'nouveautes-passee',
      'cloche', 'barre-mobile'] },
  { key: 'autres', label: 'Autres pages' },
];

const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString('fr-FR');
const sansAccents = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function espaceDePage(pattern: string): string {
  return (ESPACES.find((e) => e.pages?.includes(pattern))
    ?? ESPACES.find((e) => e.prefixes?.some((p) => pattern === p || pattern.startsWith(`${p}/`)))
    ?? ESPACES[ESPACES.length - 1]).key;
}

type Ligne =
  | { kind: 'page'; key: string; label: string; views: number; visits: number }
  | { kind: 'base'; key: string; label: string; users: number; actions: number; previous: number | null }
  | { kind: 'navigateur'; key: string; label: string; actions: number; visits: number };

interface Bloc { espace: Espace; pages: Ligne[]; base: Ligne[]; clics: Ligne[]; vues: number; actions: number }

const poids = (l: Ligne) => (l.kind === 'page' ? l.views : l.actions);

const Trend: React.FC<{ now: number; before: number | null }> = ({ now, before }) => {
  if (before === null || (now === 0 && before === 0)) return null;
  if (before === 0) return <span className="text-brand">nouveau</span>;
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return <span className="text-ink-faint">stable</span>;
  return <span className={pct > 0 ? 'text-brand' : 'text-[#a23b34]'}>{pct > 0 ? '↑' : '↓'} {Math.abs(pct)} %</span>;
};

/** Une ligne : son nom (un clic ouvre sa courbe) et ses chiffres. Grisée si rien sur la période. */
const LigneUsage: React.FC<{ l: Ligne; onOpen: (t: SerieTarget) => void }> = ({ l, onOpen }) => {
  const vide = poids(l) === 0;
  const source = l.kind === 'page' ? 'page' : l.kind;
  return (
    <li className={`flex items-baseline justify-between gap-3 py-1 text-[13px] ${vide ? 'opacity-50' : ''}`}>
      <button type="button" onClick={() => onOpen({ source, cle: l.key, label: l.label })} title="Voir l’évolution"
        className="group inline-flex min-w-0 items-center gap-1 rounded text-start text-ink hover:text-brand-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40">
        <span className="truncate underline decoration-ink/20 decoration-dotted underline-offset-[3px] group-hover:decoration-brand">{l.label}</span>
        <LineChart className="h-3.5 w-3.5 shrink-0 text-ink-faint group-hover:text-brand" aria-hidden />
      </button>
      <span className="fd-nums shrink-0 text-[12.5px] text-ink-faint">
        {l.kind === 'page' && <><b className="text-ink">{fmt(l.views)}</b> vues · {fmt(l.visits)} visites</>}
        {l.kind === 'base' && (
          <>
            <b className="text-ink">{fmt(l.users)}</b> {l.users > 1 ? 'membres' : 'membre'} · {fmt(l.actions)} fois
            <span className="ms-2 text-[11.5px]"><Trend now={l.actions} before={l.previous} /></span>
          </>
        )}
        {l.kind === 'navigateur' && <><b className="text-ink">{fmt(l.actions)}</b> fois · {fmt(l.visits)} visites</>}
      </span>
    </li>
  );
};

const Groupe: React.FC<{ titre: string; lignes: Ligne[]; onOpen: (t: SerieTarget) => void }> = ({ titre, lignes, onOpen }) =>
  lignes.length ? (
    <div>
      <h4 className="text-[11.5px] font-semibold text-ink-faint">{titre}</h4>
      <ul className="mt-0.5 divide-y divide-[#efece6]">
        {lignes.map((l) => <LigneUsage key={`${l.kind}:${l.key}`} l={l} onOpen={onOpen} />)}
      </ul>
    </div>
  ) : null;

export const UsageEspaces: React.FC<{
  features: UsageFeature[]; pages: UsagePage[]; days: number; since: string;
  corrections?: CorrectionsOffertes; onOpenSerie: (t: SerieTarget) => void;
}> = ({ features, pages, days, since, corrections, onOpenSerie }) => {
  const [q, setQ] = useState('');
  const [ouverts, setOuverts] = useState<Set<string>>(() => new Set());

  const blocs = useMemo<Bloc[]>(() => {
    const parEspace = new Map<string, Bloc>(ESPACES.map((e) => [e.key, { espace: e, pages: [], base: [], clics: [], vues: 0, actions: 0 }]));
    const autres = parEspace.get('autres') as Bloc;
    // Toutes les pages connues, même jamais vues (pour les trouver), puis celles que le serveur a vues en plus.
    const vues = new Map(pages.map((p) => [p.page, p]));
    const motifs = [...PAGES.map((p) => p.pattern), ...pages.map((p) => p.page).filter((p) => !PAGES.some((x) => x.pattern === p))];
    for (const m of motifs) {
      const v = vues.get(m);
      const b = parEspace.get(espaceDePage(m)) as Bloc;
      b.pages.push({ kind: 'page', key: m, label: pageInfo(m).label, views: v?.views ?? 0, visits: v?.visits ?? 0 });
      b.vues += v?.views ?? 0;
    }
    const espaceDeCle = new Map<string, string>();
    ESPACES.forEach((e) => e.cles?.forEach((c) => espaceDeCle.set(c, e.key)));
    for (const f of features) {
      if (f.source === 'filtre') continue; // les filtres ont leur vue « Listes et recherches »
      const b = parEspace.get(espaceDeCle.get(f.key) ?? '') ?? autres;
      if (f.source === 'base') b.base.push({ kind: 'base', key: f.key, label: f.label, users: f.users ?? 0, actions: f.actions, previous: f.previous });
      else b.clics.push({ kind: 'navigateur', key: f.key, label: f.label, actions: f.actions, visits: f.visits ?? 0 });
      b.actions += f.actions;
    }
    const tri = (a: Ligne, b: Ligne) => Number(poids(b) > 0) - Number(poids(a) > 0) || poids(b) - poids(a);
    parEspace.forEach((b) => { b.pages.sort(tri); b.base.sort(tri); b.clics.sort(tri); });
    return [...parEspace.values()].filter((b) => b.pages.length + b.base.length + b.clics.length > 0);
  }, [features, pages]);

  const recherche = sansAccents(q.trim());
  const filtres = recherche
    ? blocs.map((b) => {
      if (sansAccents(b.espace.label).includes(recherche)) return b;
      const garde = (l: Ligne) => sansAccents(l.label).includes(recherche);
      return { ...b, pages: b.pages.filter(garde), base: b.base.filter(garde), clics: b.clics.filter(garde) };
    }).filter((b) => b.pages.length + b.base.length + b.clics.length > 0)
    : blocs;
  const max = Math.max(1, ...blocs.map((b) => b.vues + b.actions));

  const basculer = (k: string) => setOuverts((s) => {
    const n = new Set(s);
    if (n.has(k)) n.delete(k); else n.add(k);
    return n;
  });
  const ouvrir = (k: string) => {
    setQ('');
    setOuverts((s) => new Set(s).add(k));
    requestAnimationFrame(() => document.getElementById(`espace-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const bloc = (k: string) => blocs.find((b) => b.espace.key === k);
  const astuces = bloc('astuces');
  const pageAstuces = astuces?.pages.find((l) => l.key === '/astuces');
  const astucesOuvertes = astuces?.clics.find((l) => l.key === 'astuce-ouverte');
  const r = corrections?.recompense;

  return (
    <div className="space-y-4">
      {/* Les deux fonctions récentes, en un coup d'œil. */}
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={() => ouvrir('astuces')}
          className="fd-card p-4 text-start transition-colors hover:border-brand/40">
          <div className="text-[13.5px] font-semibold text-ink">Astuces</div>
          <p className="fd-nums mt-1 text-[13px] text-ink-soft">
            <b className="text-ink">{fmt(pageAstuces?.kind === 'page' ? pageAstuces.visits : 0)}</b> visites de la page ·{' '}
            <b className="text-ink">{fmt(astucesOuvertes?.kind === 'navigateur' ? astucesOuvertes.actions : 0)}</b> astuces ouvertes
          </p>
          <p className="mt-0.5 text-[12px] text-ink-faint">Sur {days} j.</p>
        </button>
        <button type="button" onClick={() => ouvrir('copie')}
          className="fd-card p-4 text-start transition-colors hover:border-brand/40">
          <div className="text-[13.5px] font-semibold text-ink">Corriger ma copie</div>
          {r && r.eleves > 0 ? (
            <>
              <p className="fd-nums mt-1 text-[13px] text-ink-soft">
                Cadeau du 29/11 : <b className="text-ink">{fmt(r.utilisees)}</b> {r.utilisees > 1 ? 'corrections utilisées' : 'correction utilisée'},{' '}
                par <b className="text-ink">{fmt(r.eleves_utilise)}</b> élève{r.eleves_utilise > 1 ? 's' : ''} sur {fmt(r.eleves)}
              </p>
              <p className="fd-nums mt-0.5 text-[12px] text-ink-faint">{fmt(r.fenetre_vue)} ont vu la fenêtre du cadeau. Depuis le début.</p>
            </>
          ) : (
            <p className="fd-nums mt-1 text-[13px] text-ink-soft">
              <b className="text-ink">{fmt(corrections?.utilisees ?? 0)}</b> corrections utilisées sur {fmt(corrections?.offertes ?? 0)} données
            </p>
          )}
        </button>
      </div>

      <section className="fd-card p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="fd-display text-[16px] text-ink">Par espace du site</h2>
            <p className="mt-0.5 text-[12px] text-ink-faint">Sur {days} j, mesuré depuis le {since}. Clique sur un espace pour voir ses pages et ses fonctions.</p>
          </div>
          <label className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher une page ou une fonction"
              aria-label="Chercher une page ou une fonction"
              className="w-full rounded-xl border border-line bg-white py-2 ps-9 pe-8 text-[13px] text-ink placeholder:text-ink-faint focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" />
            {q && (
              <button type="button" onClick={() => setQ('')} aria-label="Effacer"
                className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-faint hover:text-ink">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>
        </div>

        {filtres.length === 0 ? (
          <p className="mt-4 text-[13px] text-ink-faint">Rien ne correspond à « {q} ».</p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {filtres.map((b) => {
              const ouvert = !!recherche || ouverts.has(b.espace.key);
              const total = b.vues + b.actions;
              const membres = Math.max(0, ...b.base.map((l) => (l.kind === 'base' ? l.users : 0)));
              return (
                <li key={b.espace.key} id={`espace-${b.espace.key}`} className="scroll-mt-24">
                  <button type="button" onClick={() => basculer(b.espace.key)} aria-expanded={ouvert}
                    className="flex w-full items-center gap-3 py-3 text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 rounded">
                    <ChevronRight className={`h-4 w-4 shrink-0 text-ink-faint transition-transform ${ouvert ? 'rotate-90' : ''}`} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[14px] font-medium ${total ? 'text-ink' : 'text-ink-faint'}`}>{b.espace.label}</span>
                      <span className="mt-1 block h-1.5 rounded-full bg-[#f2f1ee]">
                        <span className="block h-full rounded-full bg-brand/70" style={{ width: `${total ? Math.max((total / max) * 100, 2) : 0}%` }} />
                      </span>
                    </span>
                    <span className="fd-nums w-36 shrink-0 text-end text-[12.5px] text-ink-faint sm:w-auto sm:whitespace-nowrap">
                      <b className="text-ink">{fmt(b.vues)}</b> vues · <b className="text-ink">{fmt(b.actions)}</b> actions
                      {membres > 0 && <span className="hidden sm:inline"> · {fmt(membres)} membres</span>}
                    </span>
                  </button>
                  {ouvert && (
                    <div className="mb-3 ms-7 space-y-3 rounded-xl border border-line bg-[#faf9f7] px-4 py-3">
                      {b.espace.key === 'copie' && corrections && corrections.eleves > 0 && (
                        <p className="fd-nums text-[12.5px] text-ink-soft">
                          Corrections données : <b className="text-ink">{fmt(corrections.offertes)}</b> à {fmt(corrections.eleves)} élèves ·
                          utilisées : <b className="text-ink">{fmt(corrections.utilisees)}</b> par {fmt(corrections.eleves_utilise)} élève{corrections.eleves_utilise > 1 ? 's' : ''}.
                        </p>
                      )}
                      <Groupe titre="Pages" lignes={b.pages} onOpen={onOpenSerie} />
                      <Groupe titre="Ce que les membres font (en base)" lignes={b.base} onOpen={onOpenSerie} />
                      <Groupe titre="Clics mesurés dans le navigateur" lignes={b.clics} onOpen={onOpenSerie} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-[12px] text-ink-faint">
          « Vues » : pages ouvertes, visiteurs compris. « Visites » : une personne comptée une fois par jour. En gris : rien sur la période.
        </p>
      </section>
    </div>
  );
};

export default UsageEspaces;
