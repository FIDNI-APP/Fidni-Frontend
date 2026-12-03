/**
 * Mes documents (/documents, 12/10/2026) : les documents de l'éditeur « façon Word » du membre
 * (devoirs rédigés, fiches de cours, brouillons d'exercices…). Nouveau, importer un Word, ouvrir, dupliquer, supprimer.
 * Réservé aux enseignants (déclarés) et à l'équipe pour l'instant (12/10/2026 ; serveur : IsTeacherOrAdmin).
 */
import { confirmer } from '@/lib/confirmer';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, FileDown, FilePlus2, FileText, Loader2, RotateCcw, Search, Sigma, Trash2, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { t, dateLocale } from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { isTeacherOrAdmin } from '@/lib/features';
import { useOpenSignup } from '@/components/auth/SignupPrompt';
import { CardsSkeleton, EmptyState, Page, PageHeader } from '@/components/space/Page';
import { documentsAPI, type DocumentSummary } from '@/lib/api/documentsApi';
import { useDocxImport } from './useDocxImport';
import { Excerpt } from './Excerpt';

const searchText = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const when = (iso: string) => {
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days < 1 && new Date().getDate() === d.getDate()) return t('aujourd’hui à {time}', { time: d.toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' }) });
  if (days < 2) return t('hier');
  if (days < 7) return t('il y a {n} jours', { n: days });
  return d.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
};

export const MesDocuments: React.FC = () => {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const teacherTools = isTeacherOrAdmin(user);
  const openSignup = useOpenSignup('documents');
  const navigate = useNavigate();
  const [docs, setDocs] = useState<DocumentSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);

  const load = () => {
    setFailed(false);
    documentsAPI.list().then(setDocs).catch(() => setFailed(true));
  };
  useEffect(() => { if (isAuthenticated && teacherTools) load(); }, [isAuthenticated, teacherTools]);

  const shown = useMemo(() => {
    const f = searchText(q.trim());
    return (docs ?? []).filter((d) => !f || searchText(d.title).includes(f) || searchText(d.excerpt).includes(f));
  }, [docs, q]);

  const create = async () => {
    setCreating(true);
    try {
      const doc = await documentsAPI.create({ title: 'Document sans titre', html: '' });
      navigate(`/documents/${doc.id}`);
    } catch (e) {
      const msg = (e as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(msg || t('Le document n’a pas pu être créé. Réessaie.'));
      setCreating(false);
    }
  };
  // « Copier » (03/12/2026) : on nomme la copie, puis elle s'ouvre (préparer le DS suivant à partir d'un ancien).
  const [copyOf, setCopyOf] = useState<DocumentSummary | null>(null);
  const duplicate = async (d: DocumentSummary, title: string) => {
    try {
      const copy = await documentsAPI.duplicate(d.id, title);
      toast.success(t('Copie créée. Tu peux la modifier.'));
      navigate(`/documents/${copy.id}`);
    } catch { toast.error(t('La copie n’a pas pu être créée.')); }
  };
  const remove = async (d: DocumentSummary) => {
    if (!await confirmer(t('Supprimer « {title} » ? Cette action est définitive.', { title: d.title }), { action: t('Supprimer'), danger: true })) return;
    try {
      await documentsAPI.remove(d.id);
      setDocs((list) => (list ?? []).filter((x) => x.id !== d.id));
      toast.success(t('Document supprimé'));
    } catch { toast.error(t('Le document n’a pas pu être supprimé.')); }
  };

  const docx = useDocxImport();
  const header = (
    <PageHeader eyebrow={t('Outils prof')} title={t('Mes documents')}
      subtitle={t('Rédige tes fiches, tes devoirs et tes exercices comme dans Word, avec des équations faciles à écrire : Alt+= puis tape ta formule.')}
      actions={isAuthenticated && teacherTools ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={docx.open} disabled={docx.busy} className="fd-btn-ghost min-h-10"
            title={t('Un document Word (.docx) devient un document FIDNI : équations Word et MathType comprises')}>
            {docx.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} {t('Importer un Word')}
          </button>
          <button type="button" onClick={create} disabled={creating} className="fd-btn-primary min-h-10">
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FilePlus2 className="h-4 w-4" />} {t('Nouveau document')}
          </button>
          {docx.input}
        </div>
      ) : undefined} />
  );

  if (!isAuthenticated) {
    if (authLoading) return <Page>{header}<CardsSkeleton n={3} className="sm:grid-cols-3" /></Page>;
    return (
      <Page>
        {header}
        <EmptyState icon={Sigma} title={t('Un éditeur de documents avec équations')}
          text={t('L’éditeur de documents avec équations est ouvert aux professeurs. Il le sera bientôt pour tout le monde.')}
          action={<button type="button" onClick={() => openSignup('signup')} className="fd-btn-primary min-h-10">{t('Créer un compte')}</button>}
          secondary={<button type="button" onClick={() => openSignup('login')} className="fd-btn-ghost min-h-10">{t('Se connecter')}</button>} />
      </Page>
    );
  }

  // Élève : l'éditeur est réservé aux enseignants pour l'instant.
  if (!teacherTools) {
    return (
      <Page>
        {header}
        <EmptyState icon={Sigma} tone="ink" title={t('Réservé aux enseignants pour l’instant')}
          text={t('L’éditeur de documents avec équations est ouvert aux professeurs. Il le sera bientôt pour tout le monde.')}
          action={<Link to="/" className="fd-btn-primary min-h-10">{t('Retour à l’accueil')}</Link>} />
      </Page>
    );
  }

  return (
    <Page width="wide">
      {header}
      {failed && (
        <div role="alert" className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-[#f0d5d1] bg-[#fbecea] px-4 py-3">
          <p className="flex-1 text-[13.5px] font-medium text-[#a23b34]">{t('Tes documents n’ont pas pu se charger. Vérifie ta connexion.')}</p>
          <button type="button" onClick={load} className="fd-btn-ghost min-h-10"><RotateCcw className="h-4 w-4" /> {t('Réessayer')}</button>
        </div>
      )}
      {docs === null && !failed && <CardsSkeleton n={3} className="sm:grid-cols-3" />}
      {docs && docs.length === 0 && (
        <EmptyState icon={FileText} title={t('Aucun document pour l’instant')}
          text={t('Ton premier document s’ouvre sur une page blanche, prête pour du texte, des tableaux et des équations.')}
          action={<button type="button" onClick={create} disabled={creating} className="fd-btn-primary min-h-10"><FilePlus2 className="h-4 w-4" /> {t('Nouveau document')}</button>} />
      )}
      {docs && docs.length > 0 && (
        <>
          <label className="mb-5 flex max-w-md items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:border-brand">
            <Search className="h-4 w-4 text-ink-faint" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Rechercher un document')} aria-label={t('Rechercher un document')}
              className="min-h-10 flex-1 bg-transparent text-[14px] outline-none" />
          </label>
          {shown.length > 0 && <ul className="divide-y divide-line rounded-xl border border-line bg-white">
            {shown.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-4 px-4 py-2 sm:px-5">
                <Link to={`/documents/${d.id}`} className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg py-2 text-start focus-visible:outline-brand">
                  <span className="hidden h-12 w-10 shrink-0 items-center justify-center rounded-md bg-paper text-ink-soft sm:flex" aria-hidden>
                    <FileText size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-base font-semibold text-ink group-hover:text-brand-hover">{d.title}</span>
                    <span className="mt-1 line-clamp-1 text-sm text-ink-soft">{d.excerpt ? <Excerpt text={d.excerpt} /> : t('Document vide')}</span>
                    <span className="mt-1 block text-xs text-ink-soft">{t('Modifié {when}', { when: when(d.updated_at) })}</span>
                  </span>
                </Link>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setCopyOf(d)} title={t('Faire une copie à modifier')} aria-label={t('Copier {title}', { title: d.title })}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-[13.5px] font-medium text-ink-soft hover:bg-paper hover:text-ink focus-visible:outline-brand">
                    <Copy size={16} /> <span className="hidden sm:inline">{t('Copier')}</span>
                  </button>
                  <button type="button" onClick={() => remove(d)} title={t('Supprimer')} aria-label={t('Supprimer {title}', { title: d.title })}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-[13.5px] font-medium text-ink-soft hover:bg-paper hover:text-[#a23b34] focus-visible:outline-brand">
                    <Trash2 size={16} /> <span className="hidden sm:inline">{t('Supprimer')}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>}
          {!shown.length && <p className="mt-6 text-center text-[13.5px] text-ink-faint">{t('Aucun document ne correspond à « {q} ».', { q })}</p>}
        </>
      )}
      {copyOf && <CopyNameDialog source={copyOf} onClose={() => setCopyOf(null)} onSubmit={(title) => duplicate(copyOf, title)} />}
    </Page>
  );
};

/** Nommer la copie d'un document avant de l'ouvrir. */
const CopyNameDialog: React.FC<{ source: DocumentSummary; onClose: () => void; onSubmit: (title: string) => Promise<void> }> = ({ source, onClose, onSubmit }) => {
  const [name, setName] = useState(`${source.title} (copie)`.slice(0, 200));
  const [busy, setBusy] = useState(false);
  return createPortal(
    <div className="fd-opaque fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-[rgba(20,18,16,.34)] p-3 pt-[12vh]"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <form role="dialog" aria-modal="true" aria-labelledby="copie-doc-titre"
        onSubmit={async (e) => { e.preventDefault(); setBusy(true); await onSubmit(name.trim() || `${source.title} (copie)`); setBusy(false); }}
        onKeyDown={(e) => { if (e.key === 'Escape' && !busy) onClose(); }}
        className="w-[min(480px,100%)] rounded-2xl border border-line bg-surface p-5 text-ink shadow-[0_24px_64px_-16px_rgba(20,18,16,.45)]">
        <div className="flex items-center gap-2">
          <Copy className="h-5 w-5 text-brand" aria-hidden />
          <h2 id="copie-doc-titre" className="text-[17px] font-semibold">{t('Faire une copie')}</h2>
          <button type="button" onClick={onClose} aria-label={t('Fermer')} className="ms-auto inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-faint hover:bg-paper hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1.5 text-[14px] text-ink-soft">{t('La copie s’ouvre tout de suite. L’original ne change pas.')}</p>
        <label className="mt-4 block text-[14px] font-semibold text-ink" htmlFor="copie-doc-nom">{t('Nom de la copie')}</label>
        <input id="copie-doc-nom" autoFocus onFocus={(e) => e.target.select()} value={name} maxLength={200} onChange={(e) => setName(e.target.value)}
          className="mt-1.5 h-12 w-full rounded-xl border border-line bg-white px-4 text-[16px] text-ink focus:border-brand focus:outline-none" />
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

export default MesDocuments;
