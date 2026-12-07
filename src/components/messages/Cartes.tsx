/**
 * Cartes des échanges (04/12/2026) : contenu ou question partagés, théorème, astuce, photo, note vocale, défi entre
 * amis, résultat, réactions « Bravo » / « Merci », et la barre du minuteur de révision commun.
 * Les cartes viennent du serveur (jamais d'un texte du navigateur) ; les formules passent par MathText (KaTeX).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen, Check, ChevronRight, Lightbulb, ListChecks, Pause, Phone, Play, Plus, Printer, Sigma, Swords, Timer, Trophy, X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { MathText } from '@/components/skilliq/MathText';
import {
  lienFichier, messagerieApi, raisonRefus, type LigneDefi, type Membre, type Message, type Minuteur,
} from '@/lib/api/messagerieApi';
import { tempsReel } from '@/lib/tempsReel';
import { t } from '@/i18n';
import { nomAffiche } from '@/lib/nomAffiche';

const TYPES: Record<string, string> = { exercise: 'Exercice', exam: 'Devoir', lesson: 'Leçon' };
const carte = 'w-[280px] max-w-full overflow-hidden rounded-[18px] border border-line bg-white text-start';
const pied = 'flex min-h-10 items-center justify-between gap-2 border-t border-line px-3.5 text-[13px] font-semibold text-brand-hover hover:bg-[#f7f6f3]';
const Pied: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <>{children}<ChevronRight className="h-4 w-4 shrink-0 text-ink-faint rtl:rotate-180" aria-hidden /></>
);

/** Combien d'exercices et de devoirs : « 4 exercices · 1 devoir ». */
function compteListe(nb: number, devoirs = 0): string {
  const exos = nb - devoirs;
  return [
    exos > 0 ? (exos > 1 ? t('{n} exercices', { n: exos }) : t('1 exercice')) : '',
    devoirs > 0 ? (devoirs > 1 ? t('{n} devoirs', { n: devoirs }) : t('1 devoir')) : '',
  ].filter(Boolean).join(' · ');
}

/** Liste de révision envoyée (08/12/2026) : l'imprimer telle quelle, ou l'ajouter à ses listes (copie à soi). */
const CarteListe: React.FC<{ m: Message; moi: boolean }> = ({ m, moi }) => {
  const l = m.donnees.liste!;
  const [ajout, setAjout] = useState<'non' | 'encours' | { id: number }>('non');
  const ajouter = async () => {
    if (ajout !== 'non') return;
    setAjout('encours');
    try {
      const r = await messagerieApi.ajouterListe(m.id);
      setAjout({ id: r.id });
      toast.success(r.deja ? t('Déjà dans tes listes.') : t('Ajoutée à tes listes.'));
    } catch (e) {
      setAjout('non');
      toast.error(raisonRefus(e, t('Ajout impossible pour le moment.')));
    }
  };
  const action = 'flex min-h-10 w-full items-center gap-2 border-t border-line px-3.5 text-start text-[13px] font-semibold text-brand-hover hover:bg-[#f7f6f3] disabled:opacity-60';
  const reste = l.nb - l.apercu.length;
  return (
    <div className={carte}>
      <div className="px-3.5 py-3">
        <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-ink-faint">
          <ListChecks className="h-3.5 w-3.5" aria-hidden />
          <span className="truncate">{t('Liste de révision')} · {compteListe(l.nb, l.devoirs)}</span>
        </p>
        <p className="mt-1 text-[14.5px] font-semibold leading-snug text-ink">{l.nom}</p>
        {l.chapitres.length > 0 && <p className="truncate text-[12px] text-ink-soft">{l.chapitres.join(' · ')}</p>}
        <ul className="mt-2 space-y-0.5 border-s-2 border-line ps-2.5 text-[12.5px] leading-snug text-ink-soft">
          {l.apercu.map((titre, i) => <li key={i} className="truncate"><MathText text={titre} /></li>)}
          {reste > 0 && <li className="text-ink-faint">{reste > 1 ? t('et {n} autres', { n: reste }) : t('et 1 autre')}</li>}
        </ul>
      </div>
      <div>
        <Link to={`/messages/liste/${m.id}/pdf`} className={action}><Printer className="h-4 w-4 shrink-0" aria-hidden /> {t('Imprimer')}</Link>
        {!moi && (typeof ajout === 'object' ? (
          <Link to={`/profile/revision-lists/${ajout.id}`} className={action}><Check className="h-4 w-4 shrink-0" aria-hidden /> {t('Voir ma liste')}</Link>
        ) : (
          <button type="button" onClick={() => void ajouter()} disabled={ajout === 'encours'} className={action}>
            <Plus className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">{t('Ajouter à mes listes')}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

/** Leçon, exercice, devoir, question précise, théorème, astuce ou liste de révision. */
export const CartePartage: React.FC<{ m: Message; moi?: boolean }> = ({ m, moi = false }) => {
  const d = m.donnees;
  if (d.genre === 'liste' && d.liste) return <CarteListe m={m} moi={moi} />;
  if (d.genre === 'theoreme' && d.theoreme) {
    return (
      <Link to={d.theoreme.url} className={`${carte} block hover:border-ink/25`}>
        <div className="flex gap-3 px-3.5 py-3">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f4efe4] text-gold" aria-hidden><Sigma className="h-4 w-4" /></span>
          <span className="min-w-0">
            <span className="block text-[11.5px] font-medium text-ink-faint">{t('Théorème')}</span>
            <span className="block text-[14.5px] font-semibold leading-snug text-ink">{d.theoreme.nom}</span>
            <span className="block truncate text-[12px] text-ink-soft">{[d.theoreme.niveau, d.theoreme.chapitre].filter(Boolean).join(' · ')}</span>
          </span>
        </div>
      </Link>
    );
  }
  if (d.genre === 'astuce' && d.astuce) {
    return (
      <Link to={d.astuce.url} className={`${carte} block hover:border-ink/25`}>
        <div className="flex gap-3 px-3.5 py-3">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-hover" aria-hidden><Lightbulb className="h-4 w-4" /></span>
          <span className="min-w-0">
            <span className="block text-[11.5px] font-medium text-ink-faint">{t('Astuce')} · {d.astuce.chapitre}</span>
            <span className="block text-[14.5px] font-semibold leading-snug text-ink"><MathText text={d.astuce.titre} /></span>
            {d.astuce.resume && <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-soft"><MathText text={d.astuce.resume} /></span>}
          </span>
        </div>
      </Link>
    );
  }
  const c = d.contenu;
  if (!c) return null;
  const question = d.genre === 'question';
  return (
    <Link to={c.url} className={`${carte} block hover:border-ink/25`}>
      <div className="px-3.5 py-3">
        <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-ink-faint">
          <BookOpen className="h-3.5 w-3.5" aria-hidden />
          <span className="truncate">{[t(TYPES[c.type] ?? 'Contenu'), c.level, c.chapter].filter(Boolean).join(' · ')}</span>
        </p>
        <p className="mt-1 text-[14.5px] font-semibold leading-snug text-ink">{c.title}</p>
        {question && (
          <div className="mt-2 rounded-xl bg-[#f7f5f0] px-3 py-2">
            <p className="text-[12px] font-semibold text-brand-hover">{d.numero}</p>
            <p className="mt-0.5 text-[13.5px] leading-relaxed text-ink"><MathText text={d.extrait ?? ''} /></p>
          </div>
        )}
      </div>
      <span className={pied}><Pied>{question ? t('Voir la question') : t('Ouvrir')}</Pied></span>
    </Link>
  );
};

/** Photo (un brouillon) : cliquer l'ouvre en grand. */
export const CarteImage: React.FC<{ m: Message }> = ({ m }) => {
  const [grand, setGrand] = useState(false);
  const url = lienFichier(m.donnees.url);
  const l = m.donnees.largeur || 4;
  const h = m.donnees.hauteur || 3;
  if (!url) return null;
  return (
    <>
      <button type="button" onClick={() => setGrand(true)} aria-label={t('Voir la photo en grand')}
        className="block overflow-hidden rounded-[18px] bg-[#f2f1ee]" style={{ width: 'min(100%, 260px)', aspectRatio: `${l} / ${h}` }}>
        <img src={url} alt={m.texte || t('Photo')} loading="lazy" className="h-full w-full object-cover" />
      </button>
      {grand && (
        <div role="dialog" aria-modal="true" aria-label={t('Photo')} onClick={() => setGrand(false)}
          className="fd-opaque fixed inset-0 z-[95] flex items-center justify-center bg-[rgba(20,18,16,.82)] p-4">
          <img src={url} alt={m.texte || t('Photo')} className="max-h-full max-w-full rounded-lg object-contain" />
          <button type="button" onClick={() => setGrand(false)} aria-label={t('Fermer')}
            className="absolute end-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-ink hover:bg-white">
            <X className="h-5 w-5" />
          </button>
        </div>
      )}
    </>
  );
};

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Note vocale : lecture, progression, durée. */
export const CarteVocal: React.FC<{ m: Message; moi: boolean }> = ({ m, moi }) => {
  const audio = useRef<HTMLAudioElement>(null);
  const [joue, setJoue] = useState(false);
  const [pos, setPos] = useState(0);
  const duree = m.donnees.duree || 0;
  const url = lienFichier(m.donnees.url);
  if (!url) return null;
  const basculer = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) void a.play(); else a.pause();
  };
  return (
    <div className={`flex w-[min(100%,260px)] items-center gap-2.5 rounded-[18px] px-2 py-2 ${moi ? 'bg-brand text-white' : 'bg-[#f2f1ee] text-ink'}`}>
      <audio ref={audio} src={url} preload="none" onPlay={() => setJoue(true)} onPause={() => setJoue(false)}
        onEnded={() => { setJoue(false); setPos(0); }} onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} />
      <button type="button" onClick={basculer} aria-label={joue ? t('Pause') : t('Écouter')}
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${moi ? 'bg-white text-brand hover:bg-white/90' : 'bg-brand text-white hover:bg-brand-hover'}`}>
        {joue ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-[1px]" />}
      </button>
      <span className={`relative h-1 flex-1 overflow-hidden rounded-full ${moi ? 'bg-white/35' : 'bg-[#dcd8cf]'}`} aria-hidden>
        <span className={`absolute inset-y-0 start-0 rounded-full ${moi ? 'bg-white' : 'bg-brand'}`} style={{ width: `${duree ? Math.min(100, (pos / duree) * 100) : 0}%` }} />
      </span>
      <span className={`fd-nums w-9 shrink-0 text-end text-[12px] ${moi ? 'text-white/85' : 'text-ink-soft'}`}>{mmss(joue || pos ? pos : duree)}</span>
    </div>
  );
};

/** Défi entre amis : qui l'a relevé ; le détail d'un ami seulement une fois qu'on a fini soi-même. */
export const CarteDefi: React.FC<{ m: Message; membres: Membre[]; moi: number }> = ({ m, membres, moi }) => {
  const d = m.donnees;
  const [res, setRes] = useState<{ resultats: LigneDefi[]; moi_fini: boolean } | null>(null);
  useEffect(() => {
    if (m.id < 0) return undefined;
    let vivant = true;
    const lire = () => messagerieApi.resultatsDefi(m.id).then((r) => { if (vivant) setRes(r); }).catch(() => {});
    lire();
    // Relu quand on revient sur l'onglet (le défi se fait sur une autre page) et à la reconnexion.
    const f = () => { if (document.visibilityState === 'visible') lire(); };
    document.addEventListener('visibilitychange', f);
    const off = tempsReel.on('reconnecte', lire);
    return () => { vivant = false; document.removeEventListener('visibilitychange', f); off(); };
  }, [m.id]);
  const titre = d.genre === 'jour' ? t('Défi du jour') : t('Quiz : {chapitre}', { chapitre: typeof d.chapitre === 'object' && d.chapitre ? d.chapitre.nom : '' });
  const nom = (id: number) => (id === moi ? t('Toi') : nomAffiche(membres.find((x) => x.id === id)) || '?');
  const etat = (l: LigneDefi) => {
    if (l.etat === 'pas_encore') return t('pas encore');
    if (l.etat === 'en_cours') return t('en cours');
    if (l.cache) return t('a fini');
    if (l.score !== undefined) return `${l.score}/${l.max}`;
    return l.trouve ? (l.essais === 1 ? t('trouvé du premier coup') : t('trouvé en {n} essais', { n: l.essais ?? 0 })) : t('solution vue');
  };
  const moiLigne = res?.resultats.find((l) => l.user === moi);
  return (
    <div className={carte}>
      <div className="px-3.5 py-3">
        <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-ink-faint">
          <Swords className="h-3.5 w-3.5 text-gold" aria-hidden /> {m.auteur === moi ? t('Tu lances un défi') : t('Défi lancé')}
        </p>
        <p className="mt-1 text-[14.5px] font-semibold leading-snug text-ink">{titre}</p>
        {d.genre === 'jour' && d.titre && <p className="text-[12.5px] text-ink-soft">{d.titre}</p>}
        {res && (
          <ul className="mt-2 space-y-1">
            {res.resultats.map((l) => (
              <li key={l.user} className="flex items-center gap-2 text-[12.5px]">
                <span className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${l.etat === 'fini' ? 'bg-brand text-white' : 'border border-line'}`} aria-hidden>
                  {l.etat === 'fini' && <Check className="h-3 w-3" />}
                </span>
                <span className="min-w-0 flex-1 truncate text-ink">{nom(l.user)}</span>
                <span className={`fd-nums shrink-0 ${l.etat === 'fini' ? 'font-medium text-ink' : 'text-ink-faint'}`}>{etat(l)}</span>
              </li>
            ))}
          </ul>
        )}
        {res && !res.moi_fini && res.resultats.some((l) => l.cache) && (
          <p className="mt-1.5 text-[11.5px] text-ink-faint">{t('Finis-le pour voir les résultats des autres.')}</p>
        )}
      </div>
      {moiLigne?.etat !== 'fini' && <Link to={d.url ?? '/defis'} className={pied}><Pied>{t('Relever le défi')}</Pied></Link>}
    </div>
  );
};

/** Résultat choisi par l'élève : il appelle un « Bravo ». */
export const CarteResultat: React.FC<{ m: Message; de: string; moi: boolean }> = ({ m, de, moi }) => {
  const d = m.donnees;
  let titre = '';
  let detail = '';
  if (d.genre === 'defi') {
    titre = t('Défi du jour trouvé');
    detail = [d.titre, d.essais === 1 ? t('du premier coup') : t('en {n} essais', { n: d.essais ?? 0 })].filter(Boolean).join(' · ');
  } else if (d.genre === 'serie') {
    titre = t('{n} défis d’affilée', { n: d.jours ?? 0 });
    detail = t('Série en cours');
  } else if (d.genre === 'quiz') {
    titre = t('Quiz : {score}/{max}', { score: d.score ?? 0, max: d.max ?? 0 });
    detail = `${typeof d.chapitre === 'string' ? d.chapitre : ''}${d.type === 'approfondissement' ? ` · ${t('approfondissement')}` : ''}`;
  }
  return (
    <div className={`${carte} flex gap-3 px-3.5 py-3`}>
      <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f4efe4] text-gold" aria-hidden><Trophy className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0">
        <span className="block text-[11.5px] font-medium text-ink-faint">{moi ? t('Ton résultat') : t('Résultat de {name}', { name: de })}</span>
        <span className="fd-nums block text-[15px] font-semibold leading-snug text-ink">{titre}</span>
        {detail && <span className="block truncate text-[12.5px] text-ink-soft">{detail}</span>}
      </span>
    </div>
  );
};

/** « Bravo » et « Merci » posés sur un message : pastilles cliquables (pas sur ses propres messages). */
export const Reactions: React.FC<{ m: Message; moi: number; membres: Membre[]; peut: boolean }> = ({ m, moi, membres, peut }) => {
  const r = m.reactions ?? {};
  const genres = (['bravo', 'merci'] as const).filter((g) => (r[g]?.length ?? 0) > 0);
  if (!genres.length) return null;
  const mien = m.auteur === moi;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {genres.map((g) => {
        const ids = r[g] ?? [];
        const moiAussi = ids.includes(moi);
        const noms = ids.map((id) => (id === moi ? t('Toi') : nomAffiche(membres.find((x) => x.id === id)))).filter(Boolean).join(', ');
        return (
          <button key={g} type="button" disabled={mien || !peut} title={noms}
            onClick={() => void messagerieApi.reagir(m.id, g).catch(() => {})}
            className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11.5px] font-semibold transition-colors disabled:cursor-default ${
              moiAussi ? 'border-brand bg-brand-soft text-brand-hover' : 'border-line bg-white text-ink-soft enabled:hover:border-ink/30'}`}>
            {g === 'bravo' ? t('Bravo') : t('Merci')}
            {ids.length > 1 && <span className="fd-nums">{ids.length}</span>}
          </button>
        );
      })}
    </div>
  );
};

/** Phase du minuteur commun à l'instant `maintenant` : travail ou pause, secondes restantes, numéro de la séance. */
export function phaseMinuteur(mn: Minuteur, maintenant = Date.now()) {
  const cycle = (mn.travail + mn.pause) * 60;
  const ecoule = Math.max(0, (maintenant - Date.parse(mn.debut)) / 1000);
  const dans = ecoule % cycle;
  const travail = dans < mn.travail * 60;
  return { travail, reste: Math.ceil(travail ? mn.travail * 60 - dans : cycle - dans), seance: Math.floor(ecoule / cycle) + 1 };
}

/** Barre « Révision · 18:24 » sous l'en-tête : le même minuteur chez tout le monde. */
export const BarreMinuteur: React.FC<{ mn: Minuteur; onArreter: () => void; onAppel?: () => void }> = ({ mn, onArreter, onAppel }) => {
  const [, setTic] = useState(0);
  const avant = useRef<boolean | null>(null);
  useEffect(() => {
    const i = window.setInterval(() => setTic((x) => x + 1), 1000);
    return () => window.clearInterval(i);
  }, []);
  const p = phaseMinuteur(mn);
  // Changement de phase : un petit son discret (si la page est ouverte).
  useEffect(() => {
    if (avant.current !== null && avant.current !== p.travail) {
      try {
        const ctx = new AudioContext();
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = p.travail ? 660 : 520;
        g.gain.setValueAtTime(0.08, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
        o.connect(g).connect(ctx.destination);
        o.start(); o.stop(ctx.currentTime + 0.6);
      } catch { /* pas de son */ }
    }
    avant.current = p.travail;
  }, [p.travail]);
  return (
    <div className={`flex items-center gap-2 border-b border-line px-3 py-2 ${p.travail ? 'bg-brand-soft/70' : 'bg-[#f4efe4]'}`}>
      <Timer className={`h-4 w-4 shrink-0 ${p.travail ? 'text-brand-hover' : 'text-gold'}`} aria-hidden />
      <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
        <b className="font-semibold">{p.travail ? t('Révision') : t('Pause')}</b>
        <span className="fd-nums ms-1.5 font-semibold">{mmss(p.reste)}</span>
        <span className="ms-1.5 text-ink-faint">· {t('séance {n}', { n: p.seance })}</span>
      </span>
      {onAppel && (
        <button type="button" onClick={onAppel} aria-label={t('Appel audio')} title={t('Appel audio')}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:bg-white hover:text-ink">
          <Phone className="h-4 w-4" />
        </button>
      )}
      <button type="button" onClick={onArreter} className="rounded-lg px-2 py-1 text-[12.5px] font-semibold text-ink-soft hover:bg-white hover:text-ink">{t('Arrêter')}</button>
    </div>
  );
};
