/**
 * « Faire une copie » d'un contenu (03/12/2026, Natsu : préparer un nouveau DS ou exercice sans tout recommencer ;
 * pour des profs de 40 à 60 ans, donc simple) : on nomme la copie, puis
 *  - équipe : un nouveau contenu dans l'éditeur (publié seulement avec « Publier »), ou un document ;
 *  - professeur : un document de « Mes documents » (modifier, choisir l'en-tête, imprimer, télécharger en Word).
 * L'original ne change jamais.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Copy, FileText, Loader2, PenLine, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { t } from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { canCreateContent } from '@/lib/features';
import { documentsAPI } from '@/lib/api/documentsApi';
import { exerciseToHtml, hasAnySolution, lessonToHtml } from '@/lib/contentToDocument';
import { loadPaperPrefs } from '@/components/paper/paperPrefs';
import { formatDuration } from '@/components/paper/paperBlocks';
import type { ExerciseBlock } from '@/components/content/editor/FlexibleExerciseEditor';
import type { SectionBlock } from '@/components/content/editor/FlexibleLessonEditor';

type Kind = 'exercise' | 'exam' | 'lesson';
interface CopySource {
  id: string | number;
  title: string;
  structure?: object;
  class_levels?: { name: string }[];
  duration_minutes?: number | null;
}

const BASE: Record<Kind, string> = { exercise: '/exercises', exam: '/exams', lesson: '/lessons' };

export const CopyContentDialog: React.FC<{ content: CopySource; kind: Kind; onClose: () => void }> = ({ content, kind, onClose }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const team = canCreateContent(user);
  const [name, setName] = useState(`${content.title} (copie)`.slice(0, 200));
  const [where, setWhere] = useState<'site' | 'document'>(team ? 'site' : 'document');
  const [withKey, setWithKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const st = (content.structure || {}) as { blocks?: ExerciseBlock[]; sections?: SectionBlock[] };
  const blocks = st.blocks || [];
  const sections = st.sections || [];
  const canKey = kind !== 'lesson' && hasAnySolution(blocks);

  useEffect(() => { inputRef.current?.select(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const title = name.trim() || content.title;
  const create = async () => {
    if (where === 'site') {
      navigate(`${BASE[kind]}/new`, { state: { copie: { id: content.id, title } } });
      return;
    }
    setBusy(true);
    try {
      const prefs = loadPaperPrefs<Record<string, unknown>>(String(user?.id ?? 'guest'));
      const level = content.class_levels?.length === 1 ? content.class_levels[0].name : '';
      const html = kind === 'lesson' ? lessonToHtml(sections) : exerciseToHtml(blocks, withKey);
      const doc = await documentsAPI.create({
        title,
        html,
        entete: {
          actif: true,
          type: kind === 'exam' ? 'Devoir' : kind === 'lesson' ? 'Leçon' : 'Exercice',
          ...(level ? { classe: level } : {}),
          ...(kind === 'exam' && content.duration_minutes ? { duree: formatDuration(content.duration_minutes) } : {}),
          ...(typeof prefs.school === 'string' && prefs.school ? { etablissement: prefs.school } : {}),
          ...(typeof prefs.teacher === 'string' && prefs.teacher ? { professeur: prefs.teacher } : {}),
          ...(typeof prefs.entete === 'string' ? { modele: prefs.entete } : {}),
          ...(typeof prefs.bord === 'string' ? { bord: prefs.bord } : {}),
          nom_prenom: kind !== 'lesson',
        },
      });
      toast.success(t('Copie créée. Tu peux la modifier.'));
      navigate(`/documents/${doc.id}`);
    } catch (e) {
      const msg = (e as { response?: { data?: { detail?: string; html?: string[] } } }).response?.data;
      toast.error(msg?.detail || msg?.html?.[0] || t('La copie n’a pas pu être créée. Réessaie.'));
      setBusy(false);
    }
  };

  const option = (value: 'site' | 'document', Icon: typeof FileText, label: string, hint: string) => (
    <button type="button" role="radio" aria-checked={where === value} onClick={() => setWhere(value)}
      className={`flex w-full items-start gap-3 rounded-xl border p-3 text-start transition-colors ${
        where === value ? 'border-brand bg-brand-soft' : 'border-line bg-white hover:border-ink/30'}`}>
      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${where === value ? 'border-brand' : 'border-[#cfcdc8]'}`}>
        {where === value && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-[14.5px] font-semibold text-ink"><Icon className="h-4 w-4" /> {label}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-ink-soft">{hint}</span>
      </span>
    </button>
  );

  const kindName = kind === 'exam' ? t('devoir') : kind === 'lesson' ? t('leçon') : t('exercice');
  return createPortal(
    <div className="fd-opaque fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-[rgba(20,18,16,.34)] p-3 pt-[10vh]"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <form role="dialog" aria-modal="true" aria-labelledby="copie-titre" onSubmit={(e) => { e.preventDefault(); void create(); }}
        className="w-[min(520px,100%)] rounded-2xl border border-line bg-surface p-5 text-ink shadow-[0_24px_64px_-16px_rgba(20,18,16,.45)]">
        <div className="flex items-center gap-2">
          <Copy className="h-5 w-5 text-brand" aria-hidden />
          <h2 id="copie-titre" className="text-[17px] font-semibold">{t('Faire une copie')}</h2>
          <button type="button" onClick={onClose} aria-label={t('Fermer')} className="ms-auto inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-faint hover:bg-paper hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1.5 text-[14px] leading-relaxed text-ink-soft">{t('Tu obtiens ta propre version, à modifier comme tu veux. L’original ne change pas.')}</p>

        <label className="mt-4 block text-[14px] font-semibold text-ink" htmlFor="copie-nom">{t('Nom de la copie')}</label>
        <input id="copie-nom" ref={inputRef} value={name} maxLength={200} onChange={(e) => setName(e.target.value)}
          className="mt-1.5 h-12 w-full rounded-xl border border-line bg-white px-4 text-[16px] text-ink focus:border-brand focus:outline-none" />
        <p className="mt-1 text-[12.5px] text-ink-faint">{t('Ex. : Devoir surveillé n° 2 — janvier 2027')}</p>

        {team ? (
          <div role="radiogroup" aria-label={t('Où mettre la copie')} className="mt-4 space-y-2">
            {option('site', PenLine, t('Un nouveau {type} sur Fidni', { type: kindName }), t('Il s’ouvre dans l’éditeur. Rien n’est publié avant « Publier ».'))}
            {option('document', FileText, t('Un document à imprimer'), t('Dans Mes documents : tu le modifies comme dans Word, avec ton en-tête.'))}
          </div>
        ) : (
          <p className="mt-4 flex items-start gap-2 rounded-xl border border-line bg-paper px-3 py-2.5 text-[13.5px] text-ink-soft">
            <FileText className="mt-0.5 h-4 w-4 shrink-0" />
            {t('La copie va dans Mes documents : tu la modifies comme dans Word, avec ton en-tête, puis tu l’imprimes.')}
          </p>
        )}
        {where === 'document' && canKey && (
          <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-[14px] text-ink-soft">
            <input type="checkbox" checked={withKey} onChange={(e) => setWithKey(e.target.checked)} className="h-4 w-4 accent-[#1a7a4a]" />
            {t('Garder le corrigé, à la fin du document')}
          </label>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="min-h-11 rounded-xl px-4 text-[14px] font-semibold text-ink-soft hover:bg-paper">{t('Annuler')}</button>
          <button type="submit" disabled={busy} className="fd-btn-primary min-h-11 px-5 text-[14px]">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />} {t('Créer la copie')}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
};

export default CopyContentDialog;
