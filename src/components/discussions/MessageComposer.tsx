// Zone d'écriture de l'espace Discussions : l'éditeur du site (formules $…$, gras, listes ; Ctrl/Cmd + Entrée
// publie), photos jointes. L'éditeur (lourd) n'est chargé qu'au premier toucher : un faux champ à sa place.
import React, { Suspense, lazy, useRef, useState } from 'react';
import { FileIcon, Image as ImageIcon, Loader2, Paperclip, Send, Sparkles, TextQuote, X } from 'lucide-react';
import { FileUpload } from '@/components/common/FileUpload';
import { FloatingPanel } from '@/components/ui/FloatingPanel';
import { MathText } from '@/components/skilliq/MathText';
import { citationHtml, type QuestionCitable } from '@/lib/citations';
import { fileAPI } from '@/lib/api/contentItemApi';
import type { FileUploadResponse } from '@/types/fileAttachment';
import { t } from '@/i18n';
import { messageCompteRecent } from '@/lib/compteRecent';

const loadEditor = () => import('@/components/editor/CompactTipTapEditor');
const CompactTipTapEditor = lazy(loadEditor);
const preload = () => { loadEditor().catch(() => {}); };

// Espaces insécables (`&nbsp;` ou le caractère lui-même, code 160) : un message qui n'en contient pas d'autre est vide.
const NBSP = new RegExp(`&nbsp;|${String.fromCharCode(160)}`, 'g');
export const isBlankHtml = (html: string) => !html.replace(/<[^>]*>/g, '').replace(NBSP, ' ').trim();

const FakeField: React.FC<{ placeholder: string; onActivate?: () => void; minHeight: string }> = ({ placeholder, onActivate, minHeight }) => (
  <button type="button" onClick={onActivate} onFocus={preload} onPointerEnter={preload} onPointerDown={preload}
    disabled={!onActivate} aria-label={placeholder}
    className="block w-full rounded-xl border border-line bg-white px-3.5 py-3 text-start text-[15px] text-ink-faint transition-colors hover:border-[#cfcdc8] focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:cursor-wait"
    style={{ minHeight }}>
    {placeholder}
  </button>
);

export const MessageComposer: React.FC<{
  placeholder: string;
  submitLabel: string;
  /** Envoi ; une erreur garde le texte et affiche l'échec. Sans `onSubmit` : le texte est remonté par `onChange`. */
  onSubmit?: (html: string, fileIds: string[], ia: boolean) => Promise<void>;
  onChange?: (html: string) => void;
  onFilesChange?: (fileIds: string[]) => void;
  onCancel?: () => void;
  initial?: string;
  autoFocus?: boolean;
  deferred?: boolean;
  attachments?: boolean;
  minHeight?: string;
  /** Envoi impossible pour une autre raison (formulaire incomplet). */
  disabled?: boolean;
  /** Bouton « Écrit avec l'IA » (nouveau message seulement) ; `onIaChange` le remonte quand il n'y a pas d'`onSubmit`. */
  iaToggle?: boolean;
  onIaChange?: (ia: boolean) => void;
  /** Questions du contenu : bouton « Question » pour en citer une en tête du message (20/12/2026). */
  questions?: QuestionCitable[];
  /** Question déjà citée (message modifié, ou « Commenter cette question » depuis l'énoncé). */
  initialCitation?: QuestionCitable | null;
}> = ({
  placeholder, submitLabel, onSubmit, onChange, onFilesChange, onCancel, initial = '', autoFocus, deferred, attachments = true,
  minHeight = '72px', disabled = false, iaToggle = false, onIaChange, questions, initialCitation = null,
}) => {
  const [active, setActive] = useState(!deferred);
  const [html, setHtml] = useState(initial);
  const [citation, setCitation] = useState<QuestionCitable | null>(initialCitation);
  const [choix, setChoix] = useState(false);
  const boutonCiter = useRef<HTMLButtonElement>(null);
  const citable = !!questions?.length;
  const [files, setFiles] = useState<FileUploadResponse[]>([]);
  const [showUpload, setShowUpload] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ia, setIaState] = useState(false);
  const setIa = (v: boolean) => { setIaState(v); onIaChange?.(v); };
  const [error, setError] = useState<string | null>(null);
  const blank = isBlankHtml(html) && files.length === 0;

  const change = (next: string) => { setHtml(next); onChange?.(next); };
  const setFileList = (next: FileUploadResponse[]) => { setFiles(next); onFilesChange?.(next.map((f) => f.id)); };

  const submit = async () => {
    if (!onSubmit || blank || busy || disabled) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit((citation ? citationHtml(citation) : '') + html, files.map((f) => f.id), iaToggle && ia);
      change('');
      setCitation(null);
      setFileList([]);
      setShowUpload(false);
      setIa(false);
    } catch (e) {
      const status = (e as { response?: { status?: number } })?.response?.status;
      setError(messageCompteRecent(e) ?? (status === 429
          ? t('Beaucoup de messages d’un coup : réessaie dans un moment (ton texte est gardé).')
          : t('Ça n’est pas parti : vérifie ta connexion et réessaie (ton texte est gardé).')));
    } finally {
      setBusy(false);
    }
  };

  const removeFile = (id: string) => {
    setFileList(files.filter((f) => f.id !== id));
    fileAPI.delete(id).catch(() => {});
  };

  if (deferred && !active) return <FakeField placeholder={placeholder} onActivate={() => setActive(true)} minHeight={minHeight} />;

  return (
    <div>
      {citation && (
        <div className="mb-2 flex items-start gap-2 rounded-xl border-s-[3px] border-brand-line bg-[#f7f6f2] py-2 ps-3 pe-1.5">
          <div className="min-w-0 flex-1 text-[13px] leading-snug">
            <p className="font-semibold text-ink-soft">{citation.label}</p>
            {citation.extrait && <p dir="auto" className="mt-0.5 line-clamp-2 text-ink-faint"><MathText text={citation.extrait} /></p>}
          </div>
          <button type="button" onClick={() => setCitation(null)} aria-label={t('Retirer la citation')} title={t('Retirer la citation')}
            className="shrink-0 rounded-md p-1 text-ink-faint hover:bg-[#ecebe6] hover:text-ink"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}
      <Suspense fallback={<FakeField placeholder={placeholder} minHeight={minHeight} />}>
        <CompactTipTapEditor
          variant="comment"
          content={html}
          onChange={change}
          placeholder={placeholder}
          ariaLabel={placeholder}
          minHeight={minHeight}
          autoFocus={autoFocus || deferred}
          onSubmit={onSubmit ? submit : undefined}
          footer={(
            <>
              {attachments && (
                <button type="button" onClick={() => setShowUpload((v) => !v)} aria-pressed={showUpload} title={t('Joindre une photo')}
                  className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-[12.5px] font-semibold transition-colors ${
                    showUpload ? 'bg-brand-soft text-brand-hover' : 'text-ink-soft hover:bg-[#f2f1ee] hover:text-ink'}`}>
                  <Paperclip className="h-4 w-4" /><span className="hidden sm:inline">{t('Photo')}</span>
                </button>
              )}
              {citable && (
                <button ref={boutonCiter} type="button" onClick={() => setChoix((v) => !v)} aria-expanded={choix} aria-haspopup="dialog"
                  title={t('Citer une question')}
                  className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-[12.5px] font-semibold transition-colors ${
                    choix || citation ? 'bg-brand-soft text-brand-hover' : 'text-ink-soft hover:bg-[#f2f1ee] hover:text-ink'}`}>
                  <TextQuote className="h-4 w-4" /><span className="hidden sm:inline">{t('Question')}</span>
                </button>
              )}
              {iaToggle && (
                <button type="button" onClick={() => setIa(!ia)} aria-pressed={ia}
                  title={t('À cocher si une IA a écrit ce message')}
                  className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-[12.5px] font-semibold transition-colors ${
                    ia ? 'bg-brand-soft text-brand-hover' : 'text-ink-soft hover:bg-[#f2f1ee] hover:text-ink'}`}>
                  <Sparkles className="h-4 w-4" /><span className="hidden sm:inline">{t('Écrit avec l’IA')}</span>
                </button>
              )}
              {onCancel && (
                <button type="button" onClick={onCancel}
                  className="inline-flex h-8 items-center rounded-lg px-2.5 text-[12.5px] font-semibold text-ink-soft hover:bg-[#f2f1ee]">
                  {t('Annuler')}
                </button>
              )}
              {onSubmit && (
                <button type="button" onClick={submit} disabled={blank || busy || disabled} title="Ctrl + Entrée"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand px-3 text-[12.5px] font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-40">
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {submitLabel}
                </button>
              )}
            </>
          )}
        />
      </Suspense>
      {files.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-1.5 rounded-lg border border-line bg-[#faf9f7] py-1 ps-2.5 pe-1 text-[12.5px] text-ink-soft">
              {f.file_type === 'image' ? <ImageIcon className="h-3.5 w-3.5" /> : <FileIcon className="h-3.5 w-3.5" />}
              <span className="max-w-[180px] truncate">{f.file_name}</span>
              <button type="button" onClick={() => removeFile(f.id)} aria-label={t('Retirer {nom}', { nom: f.file_name })}
                className="rounded p-0.5 text-ink-faint hover:bg-[#f2f1ee] hover:text-ink"><X className="h-3.5 w-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
      {showUpload && (
        <div className="mt-2">
          <FileUpload accept="image/*,.pdf" maxSizeMB={10}
            onUploadComplete={(f) => { setFileList([...files, f]); setShowUpload(false); }}
            onUploadError={(raison) => setError(raison || t('Le fichier n’a pas pu être envoyé.'))} />
        </div>
      )}
      {error && <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-[#a23b34]">{error}</p>}
      {citable && (
        <FloatingPanel anchorRef={boutonCiter} open={choix} onClose={() => setChoix(false)} placement="top-start" role="dialog"
          className="flex max-h-[min(360px,60vh)] w-[min(400px,calc(100vw-16px))] flex-col overflow-hidden rounded-xl border border-line bg-white shadow-[0_18px_48px_-12px_rgba(20,18,16,.22)]">
          <p className="shrink-0 border-b border-line px-3.5 py-2.5 text-[13px] font-semibold text-ink">{t('Quelle question ?')}</p>
          <ul className="min-h-0 overflow-y-auto p-1.5">
            {questions!.map((q) => (
              <li key={q.path}>
                <button type="button" onClick={() => { setCitation(q); setChoix(false); }} aria-pressed={citation?.path === q.path}
                  className={`flex w-full flex-col items-start gap-0.5 rounded-lg px-3 py-2 text-start transition-colors hover:bg-brand-soft/70 ${
                    citation?.path === q.path ? 'bg-brand-soft/70' : ''}`}>
                  <span className="text-[13px] font-semibold text-ink">{q.label}</span>
                  {q.extrait && <span dir="auto" className="line-clamp-2 text-[12.5px] leading-snug text-ink-faint"><MathText text={q.extrait} /></span>}
                </button>
              </li>
            ))}
          </ul>
        </FloatingPanel>
      )}
    </div>
  );
};

export default MessageComposer;
