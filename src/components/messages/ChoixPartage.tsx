/**
 * Choisir quoi partager dans le chat (04/12/2026) : un contenu du site (recherche dans les titres et les textes, ou
 * son numéro), un théorème, une astuce (quand la section est ouverte). Le serveur construit la carte.
 */
import React, { useEffect, useId, useMemo, useState } from 'react';
import { BookOpen, Lightbulb, ListChecks, Loader2, Search, Sigma } from 'lucide-react';
import { ModalShell } from '@/components/enregistrements/ModalShell';
import { searchContentTags, type ContentTag } from '@/lib/api/discussionsApi';
import { getAstuces, getEtatAstuces, type Astuce } from '@/lib/api/astucesApi';
import { api } from '@/lib/api/apiClient';
import { getRevisionLists, type RevisionList } from '@/lib/api/revisionListApi';
import { MathText } from '@/components/skilliq/MathText';
import type { Partage } from '@/lib/api/messagerieApi';
import { useAuth } from '@/contexts/AuthContext';
import { t } from '@/i18n';

type Choix = { genre: Partage['genre']; id: number | string };
type Onglet = 'contenus' | 'listes' | 'theoremes' | 'astuces';
const TYPES: Record<string, string> = { exercise: 'Exercice', exam: 'Devoir', lesson: 'Leçon' };
const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

let theoremesCache: { id: number; name: string }[] | null = null;

export const ChoixPartage: React.FC<{ open: boolean; onClose: () => void; onChoisir: (c: Choix) => Promise<void> }> = ({ open, onClose, onChoisir }) => {
  const id = useId();
  const { user } = useAuth();
  const [onglet, setOnglet] = useState<Onglet>('contenus');
  const [q, setQ] = useState('');
  const [contenus, setContenus] = useState<ContentTag[] | null>([]);
  const [theoremes, setTheoremes] = useState<{ id: number; name: string }[] | null>(theoremesCache);
  const [astuces, setAstuces] = useState<Astuce[] | null>(null);
  const [astucesOuvertes, setAstucesOuvertes] = useState(false);
  const [listes, setListes] = useState<RevisionList[] | null>(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQ(''); setContenus([]); setOnglet('contenus');
    getEtatAstuces().then((e) => setAstucesOuvertes(e.ouvert || e.peut_modifier)).catch(() => setAstucesOuvertes(false));
  }, [open]);

  // Contenus : recherche au fil de la frappe (2 lettres, ou un numéro).
  useEffect(() => {
    if (!open || onglet !== 'contenus') return undefined;
    const v = q.trim();
    if (v.length < 2 && !/^#?\d+$/.test(v)) { setContenus([]); return undefined; }
    setContenus(null);
    const h = window.setTimeout(() => { searchContentTags(v).then(setContenus).catch(() => setContenus([])); }, 250);
    return () => window.clearTimeout(h);
  }, [q, onglet, open]);

  useEffect(() => {
    if (!open || onglet !== 'theoremes' || theoremes) return;
    api.get('/theorems/', { params: { page_size: 500 } })
      .then((r) => { theoremesCache = ((r.data.results ?? r.data) as { id: number; name: string }[]); setTheoremes(theoremesCache); })
      .catch(() => setTheoremes([]));
  }, [onglet, open, theoremes]);

  useEffect(() => {
    if (!open || onglet !== 'astuces' || astuces) return;
    getAstuces(user?.profile?.class_level ? String((user.profile.class_level as { name?: string }).name ?? '') : undefined)
      .then((r) => setAstuces(r.astuces)).catch(() => setAstuces([]));
  }, [onglet, open, astuces, user]);

  // Mes listes de révision (08/12/2026) : relues à chaque ouverture (on vient peut-être d'en créer une).
  useEffect(() => {
    if (!open || onglet !== 'listes') return;
    setListes(null);
    getRevisionLists().then((l) => setListes(l.filter((x) => x.item_count > 0))).catch(() => setListes([]));
  }, [onglet, open]);
  const lsFiltrees = useMemo(() => {
    const v = sansAccents(q.trim());
    return (listes ?? []).filter((x) => !v || sansAccents(x.name).includes(v));
  }, [listes, q]);

  const thFiltres = useMemo(() => {
    const v = sansAccents(q.trim());
    return (theoremes ?? []).filter((x) => !v || sansAccents(x.name).includes(v)).slice(0, 40);
  }, [theoremes, q]);
  const asFiltrees = useMemo(() => {
    const v = sansAccents(q.trim());
    return (astuces ?? []).filter((a) => !v || sansAccents(`${a.titre} ${a.chapitre}`).includes(v)).slice(0, 40);
  }, [astuces, q]);

  const choisir = async (c: Choix) => {
    if (envoi) return;
    setEnvoi(true);
    try { await onChoisir(c); } finally { setEnvoi(false); }
  };

  const onglets: { id: Onglet; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'contenus', label: t('Contenus'), icon: BookOpen },
    { id: 'listes', label: t('Mes listes'), icon: ListChecks },
    { id: 'theoremes', label: t('Théorèmes'), icon: Sigma },
    ...(astucesOuvertes ? [{ id: 'astuces' as Onglet, label: t('Astuces'), icon: Lightbulb }] : []),
  ];
  const ligne = 'flex min-h-12 w-full items-center gap-3 px-3 py-2 text-start hover:bg-[#f7f6f3] disabled:opacity-50';
  const vide = (s: string) => <p className="px-3 py-8 text-center text-[13px] text-ink-soft">{s}</p>;
  const charge = <p className="flex justify-center py-8"><Loader2 className="h-4 w-4 animate-spin text-ink-faint" /></p>;

  return (
    <ModalShell open={open} onClose={onClose} title={t('Envoyer')} labelId={id}>
      <div className="mb-3 flex gap-1 rounded-xl bg-[#f2f1ee] p-1" role="tablist">
        {onglets.map((o) => (
          <button key={o.id} type="button" role="tab" aria-selected={onglet === o.id} onClick={() => setOnglet(o.id)}
            className={`flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
              onglet === o.id ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink'}`}>
            <o.icon className="h-4 w-4" /> {o.label}
          </button>
        ))}
      </div>
      <label className="relative block">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus aria-label={t('Rechercher')}
          placeholder={onglet === 'contenus' ? t('Titre, mot ou numéro') : t('Rechercher')}
          className="h-11 w-full rounded-xl border border-line bg-white ps-9 pe-3 text-[14px] focus:border-brand focus:outline-none" />
      </label>
      <div className="mt-3 max-h-[46vh] min-h-[140px] overflow-y-auto rounded-xl border border-line">
        {onglet === 'contenus' && (contenus === null ? charge
          : contenus.length === 0 ? vide(q.trim().length < 2 ? t('Tape au moins deux lettres.') : t('Aucun résultat.'))
            : contenus.map((c) => (
              <button key={c.id} type="button" disabled={envoi} onClick={() => void choisir({ genre: 'contenu', id: c.id })} className={ligne}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium text-ink">{c.title}</span>
                  <span className="block truncate text-[12px] text-ink-faint">{[t(TYPES[c.type] ?? ''), c.level, c.chapter].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            )))}
        {onglet === 'listes' && (listes === null ? charge
          : lsFiltrees.length === 0 ? vide(listes.length ? t('Aucun résultat.') : t('Tu n’as pas encore de liste avec des exercices.'))
            : lsFiltrees.map((x) => (
              <button key={x.id} type="button" disabled={envoi} onClick={() => void choisir({ genre: 'liste', id: x.id })} className={ligne}>
                <ListChecks className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium text-ink">{x.name}</span>
                  <span className="block truncate text-[12px] text-ink-faint">{x.item_count > 1 ? t('{n} exercices', { n: x.item_count }) : t('1 exercice')}</span>
                </span>
              </button>
            )))}
        {onglet === 'theoremes' && (theoremes === null ? charge : thFiltres.length === 0 ? vide(t('Aucun résultat.'))
          : thFiltres.map((x) => (
            <button key={x.id} type="button" disabled={envoi} onClick={() => void choisir({ genre: 'theoreme', id: x.id })} className={ligne}>
              <Sigma className="h-4 w-4 shrink-0 text-gold" aria-hidden /> <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{x.name}</span>
            </button>
          )))}
        {onglet === 'astuces' && (astuces === null ? charge : asFiltrees.length === 0 ? vide(t('Aucun résultat.'))
          : asFiltrees.map((a) => (
            <button key={a.slug} type="button" disabled={envoi} onClick={() => void choisir({ genre: 'astuce', id: a.slug })} className={ligne}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium text-ink"><MathText text={a.titre} /></span>
                <span className="block truncate text-[12px] text-ink-faint">{a.chapitre}</span>
              </span>
            </button>
          )))}
      </div>
    </ModalShell>
  );
};
