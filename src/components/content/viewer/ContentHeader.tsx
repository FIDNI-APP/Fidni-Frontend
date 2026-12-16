/**
 * En-tête de la page d'un contenu (refait le 11/10/2026, identité « encre et papier ») : sur le fond papier,
 * comme les autres pages de l'espace élève.
 *  - une ligne : retour nommé à gauche ; à droite trois boutons calmes (Enregistrer, PDF, ⋯) ;
 *  - repère (or) : nature · chapitre · niveau, puis le titre serif et une ligne d'infos (difficulté, nombre
 *    de questions et durée, auteur, ton résultat) ;
 *  - onglets soulignés (Exercice · Solutions des élèves · Activité) au lieu de trois gros boutons.
 * Le reste (partager, ranger dans une liste ou un cahier, mes temps, signaler, modération) est dans « ⋯ ».
 */
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BookMarked, Bookmark, ChevronLeft, Copy, Flag, History, ListPlus, Loader2, MoreHorizontal, Pencil, Printer,
  School, Send, Share2, Trash2, UserRound, Users,
} from 'lucide-react';
import { FloatingPanel } from '@/components/ui/FloatingPanel';
import type { ContentEnseignant, ContentExercise, ContentExam, ContentLesson, NumeroContenu } from '@/types/content';
import { enseignantHref } from '@/components/content/listing/CardDetails';
import { EnseignantsPicker } from './EnseignantsPicker';
import { useAuth } from '@/contexts/AuthContext';
import { filierePath, hubPath, slugify } from '@/lib/api/hubApi';
import { filiereBac } from '@/components/content/national/filieres';
import { studentLevelSlug } from '@/components/layout/nav';
import { DifficultyChip } from '@/components/content/listing/ListingParts';
import { trackAction, trackEnseignantClick } from '@/lib/usage';
import { publicUrl, shareLink } from '@/lib/native';
import { t } from '@/i18n';
import { contentHub, levelFromState } from './pageHelpers';
import { nomAffiche } from '@/lib/nomAffiche';

type ContentItem = ContentExercise | ContentExam | ContentLesson;

// Les commentaires sont dans leur onglet.
// Plus d'onglet « Activité » (15/10/2026) : la réussite de la classe est à côté de chaque question.
/** « discussions » : l'onglet Commentaires (ce nom reste dans les adresses : « ?onglet=discussions »). */
export type ContentTab = 'exercise' | 'proposals' | 'discussions';

interface ContentHeaderProps {
  content: ContentItem;
  contentType: 'exercise' | 'exam' | 'lesson';
  isSaved: boolean;
  isSaving: boolean;
  onToggleSave: () => Promise<void>;
  isAuthor: boolean;
  onDelete?: () => Promise<void>;
  onPrint?: () => void;
  /** « Faire une copie » (03/12/2026, profs et équipe) : une version à soi, à modifier. */
  onCopy?: () => void;
  /** Ouvre « Signaler une erreur ». */
  onReport?: () => void;
  activeTab: ContentTab;
  onTabChange: (tab: ContentTab) => void;
  basePath: string;
  /** Nombre de solutions proposées par les élèves (pastille de l'onglet). */
  solutionCount?: number;
  /** Commentaires et réponses de ce contenu (pastille de l'onglet « Commentaires »). */
  commentCount?: number;
  /** Ranger le contenu : liste de révision (exercice, examen) ou cahier (leçon). */
  onCollect?: () => void;
  /** Temps (exercice) ou passages (examen) enregistrés. */
  sessionCount?: number;
  onOpenHistory?: () => void;
  /** Épreuve en cours : pas d'onglets (les solutions des élèves dévoileraient le corrigé). */
  hideTabs?: boolean;
  /** « À plusieurs » : inviter des abonnés mutuels à travailler ce sujet ensemble (13/11/2026). */
  onTogether?: () => void;
  /** Envoyer ce contenu à un ami (messagerie, 04/12/2026). */
  onEnvoyer?: () => void;
}

const timeAgo = (iso?: string) => {
  if (!iso) return '';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return t("aujourd'hui");
  if (days === 1) return t('hier');
  if (days < 7) return t('il y a {n} jours', { n: days });
  if (days < 30) { const w = Math.floor(days / 7); return w >= 2 ? t('il y a {n} semaines', { n: w }) : t('il y a {n} semaine', { n: w }); }
  if (days < 365) return t('il y a {n} mois', { n: Math.floor(days / 30) });
  const years = Math.floor(days / 365);
  return years > 1 ? t('il y a {n} ans', { n: years }) : t('il y a {n} an', { n: years });
};

const durationLabel = (min: number) => {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? (m ? t('{h} h {m}', { h, m: String(m).padStart(2, '0') }) : t('{h} h', { h })) : t('{m} min', { m });
};

// Boutons de l'en-tête : calmes, 40 px de haut (cible confortable au pouce).
const headBtn = 'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-3 text-[13.5px] font-medium text-ink-soft transition-colors hover:bg-white hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-60';

const MenuItem: React.FC<{ icon: React.ElementType; onClick: () => void; children: React.ReactNode; tone?: 'danger' | 'brand' }> = ({
  icon: Icon, onClick, children, tone,
}) => (
  <button type="button" role="menuitem" onClick={onClick}
    className={`flex min-h-11 w-full items-center gap-3 px-4 text-start text-[14px] transition-colors ${
      tone === 'danger' ? 'text-[#a23b34] hover:bg-[#fbecea]' : tone === 'brand' ? 'font-medium text-brand-hover hover:bg-brand-soft' : 'text-ink-soft hover:bg-[#f7f6f3] hover:text-ink'}`}>
    <Icon className={`h-4 w-4 shrink-0 ${tone ? '' : 'text-ink-faint'}`} aria-hidden /> {children}
  </button>
);

export const ContentHeader: React.FC<ContentHeaderProps> = ({
  content, contentType, isSaved, isSaving, onToggleSave, isAuthor, onDelete, onPrint, onCopy, onReport,
  activeTab, onTabChange, basePath, solutionCount = 0, commentCount = 0, onCollect, sessionCount = 0, onTogether, onEnvoyer,
  onOpenHistory, hideTabs = false,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const exam = contentType === 'exam' ? (content as ContentExam) : null;
  const isNational = !!exam?.is_national_exam;
  const [menuOpen, setMenuOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const isLesson = contentType === 'lesson';

  // Retour : arrivé depuis une liste (ou un autre contenu), on y revient tel quel (filtres, position) ;
  // sinon, page du chapitre au niveau de l'élève. Un examen national revient à sa section.
  const from = (location.state as { from?: string } | null)?.from;
  const hub = contentHub(content, levelFromState(location.state) ?? studentLevelSlug(user));
  const back = (() => {
    if (isNational) {
      // Sujet national : la page de sa filière (15/12/2026), sinon le choix des filières.
      const lv = content.class_levels?.find((l) => filiereBac(l.name));
      return lv ? { to: filierePath(slugify(lv.name)), label: lv.name } : { to: '/exams/nationaux', label: t('Bac national') };
    }
    const { level, chapter } = hub;
    const section = basePath.replace(/^\//, '');
    if (level && chapter) return { to: hubPath(section, level.slug, chapter.slug), label: chapter.name };
    if (level) return { to: hubPath(section, level.slug), label: level.name };
    return { to: basePath, label: isLesson ? t('Leçons') : contentType === 'exam' ? t('Devoirs (DS)') : t('Exercices') };
  })();
  const goBack = () => {
    trackAction('retour-liste');
    if (from) navigate(-1); else navigate(back.to);
  };

  const handleShare = () => {
    trackAction('partager');
    shareLink({
      title: content?.title || 'Fidni',
      text: t('{titre} – sur Fidni', { titre: content?.title }),
      url: publicUrl(),
    })
      .then((r) => { if (r === 'copied') alert(t('Lien copié')); })
      .catch((err) => console.error('Error copying link:', err));
  };
  const pick = (fn?: () => void) => () => { setMenuOpen(false); fn?.(); };
  // Enseignants (14/11/2026) : modifiables ici par l'équipe (EnseignantsPicker), sans recharger la page.
  const [enseignants, setEnseignants] = useState<ContentEnseignant[]>((content as { enseignants?: ContentEnseignant[] }).enseignants ?? []);
  useEffect(() => { setEnseignants((content as { enseignants?: ContentEnseignant[] }).enseignants ?? []); }, [content]);

  // ── Repère : nature · chapitre · niveau (liens vers la page du chapitre et du niveau, même rubrique).
  const c = content as ContentItem & { structure?: { credit?: string }; school?: { name: string; city?: string } | null; enseignants?: ContentEnseignant[] };
  const credit = c.structure?.credit;
  const school = c.school;
  const level = (hub.level ?? content.class_levels?.[0]) as { name: string; slug?: string } | undefined;
  const levelSlug = level?.slug;
  const levelUrl = levelSlug ? `${basePath}/niveau/${levelSlug}` : null;
  const chapters = (content.chapters || []) as { id: number | string; name: string; slug?: string; class_levels?: { slug?: string }[] }[];
  const chapterAtLevel = (ch: (typeof chapters)[number]) => !ch.class_levels?.length || ch.class_levels.some((l) => l.slug === levelSlug);
  // Numéro dans le niveau et le chapitre affichés (15/11/2026, backend things/numeros.py) : « Exercice 12 ».
  const levelId = Number((hub.level as { id?: number } | null | undefined)?.id ?? content.class_levels?.[0]?.id) || null;
  const numeros = (content as { numeros?: NumeroContenu[] }).numeros ?? [];
  const shownChapter = chapters.find(chapterAtLevel) ?? chapters[0];
  const numero = (numeros.find((n) => n.niveau === levelId && n.chapitre === (shownChapter ? Number(shownChapter.id) : null))
    ?? numeros.find((n) => n.niveau === levelId) ?? numeros[0])?.numero ?? null;
  // Le numéro est devant le titre (« #12 », 17/11/2026) : le repère dit seulement la nature.
  const kind = isLesson ? t('Leçon')
    : exam ? (isNational ? `${t('Bac national')}${exam.national_year ? ` ${exam.national_year}` : ''}` : t('Devoir (DS)'))
      : t('Exercice');
  const eyebrowLink = 'underline-offset-4 transition-colors hover:text-gold hover:underline';

  // ── Infos : questions et durée (estimée pour un exercice, celle du sujet pour un examen).
  const items = Number(content.item_count) || 0;
  const minutes = exam ? Number(exam.duration_minutes) || 0 : Number(content.expected_minutes) || 0;
  const sectionCount = isLesson ? ((content.structure as { sections?: unknown[] } | undefined)?.sections?.length ?? 0) : 0;
  const facts = [
    !isLesson && items > 0 ? (items > 1 ? t('{n} questions', { n: items }) : t('{n} question', { n: items })) : null,
    sectionCount > 1 ? t('{n} parties', { n: sectionCount }) : null,
    minutes > 0 ? (exam ? durationLabel(minutes) : `≈ ${durationLabel(minutes)}`) : null,
  ].filter(Boolean).join(' · ');

  // short : libellé sur téléphone, pour que les onglets tiennent sur une ligne.
  // « Commentaires » : à la place de la discussion du bas de page (08/11/2026), leçons comprises.
  const tabs: { id: ContentTab; label: string; short?: string; count?: number }[] = isLesson ? [
    { id: 'exercise', label: t('Leçon') },
    { id: 'discussions', label: t('Commentaires'), count: commentCount },
  ] : [
    { id: 'exercise', label: exam ? t('Sujet') : t('Exercice') },
    { id: 'proposals', label: t('Solutions des élèves'), short: t('Solutions'), count: solutionCount },
    { id: 'discussions', label: t('Commentaires'), count: commentCount },
  ];

  return (
    <header className="mb-6 sm:mb-8">
      {/* Retour nommé + actions */}
      <div className="-mx-1 flex items-center justify-between gap-2 print:hidden">
        {/* Téléphone : la barre du haut, juste au-dessus, a déjà ce retour vers le chapitre. « Retour » à la page d'où
            l'on vient (une autre destination) reste affiché. */}
        <button type="button" onClick={goBack} title={from ? t('Revenir à la page précédente') : back.label}
          className={`inline-flex min-h-10 min-w-0 items-center gap-1 rounded-lg px-1 text-[13px] font-medium text-ink-faint transition-colors hover:text-ink ${from ? '' : 'max-md:hidden'}`}>
          <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden />
          <span className="max-w-[46vw] truncate sm:max-w-xs">{from ? t('Retour') : back.label}</span>
        </button>

        <div className="ms-auto flex shrink-0 items-center gap-0.5">
          <button type="button" onClick={onToggleSave} disabled={isSaving} data-tour="detail-enregistrer" aria-pressed={isSaved} data-effet="neutre"
            aria-label={isSaved ? t('Retirer de mes favoris') : t('Enregistrer dans mes favoris')}
            className={`${headBtn} ${isSaved ? 'text-ink' : ''}`}>
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />}
            <span className="hidden sm:inline">{isSaved ? t('Enregistré') : t('Enregistrer')}</span>
          </button>
          {onEnvoyer && (
            <button type="button" onClick={onEnvoyer} aria-label={t('Envoyer à un ami')} title={t('Envoyer à un ami')} className={headBtn}>
              <Send className="h-4 w-4" /> <span className="hidden sm:inline">{t('Envoyer')}</span>
            </button>
          )}
          {onTogether && (
            <button type="button" onClick={onTogether} data-tour="detail-plusieurs" aria-label={t('Faire ce sujet avec des amis')} title={t('Faire ce sujet avec des amis')} className={headBtn}>
              <Users className="h-4 w-4" /> <span className="hidden sm:inline">{t('Avec des amis')}</span>
            </button>
          )}
          {onPrint && (
            <button type="button" onClick={onPrint} data-tour={isLesson ? 'lecon-imprimer' : 'detail-imprimer'}
              aria-label={isLesson ? t('Imprimer la leçon') : t('Imprimer ou télécharger en PDF')} className={headBtn}>
              <Printer className="h-4 w-4" /> <span className="hidden sm:inline">{isLesson ? t('Imprimer') : 'PDF'}</span>
            </button>
          )}
          {onCopy && (
            <button type="button" onClick={onCopy} data-tour="detail-copie" aria-label={t('Faire une copie à modifier')} title={t('Faire une copie à modifier')} className={headBtn}>
              <Copy className="h-4 w-4" /> <span className="hidden sm:inline">{t('Faire une copie')}</span>
            </button>
          )}
          <div ref={moreRef}>
            <button type="button" onClick={() => setMenuOpen((o) => !o)} data-tour="detail-plus" aria-label={t("Plus d'options")}
              aria-haspopup="menu" aria-expanded={menuOpen} className={`${headBtn} w-10 px-0`}>
              <MoreHorizontal className="h-5 w-5" />
            </button>
            <FloatingPanel anchorRef={moreRef} open={menuOpen} onClose={() => setMenuOpen(false)} placement="bottom-end" role="menu"
              className="w-max min-w-[240px] max-w-[300px] overflow-hidden rounded-2xl border border-line bg-white py-1.5 shadow-[0_16px_40px_rgba(20,18,16,.14)]">
              <p className="mb-1 border-b border-line px-4 pb-2.5 pt-1.5 text-[12.5px] leading-relaxed text-ink-faint fd-nums">
                {content.author?.username && !content.author.is_deleted ? (
                  <>{t('Par')} <Link to={`/profile/${content.author.username}`} onClick={() => setMenuOpen(false)} className="font-medium text-ink-soft hover:underline">{nomAffiche(content.author)}</Link> · </>
                ) : null}
                {[
                  content.created_at ? t('publié {quand}', { quand: timeAgo(content.created_at) }) : null,
                  typeof content.view_count === 'number' ? (content.view_count > 1 ? t('{n} vues', { n: content.view_count }) : t('{n} vue', { n: content.view_count })) : null,
                  t('n° {id}', { id: content.id }),
                ].filter(Boolean).join(' · ')}
              </p>
              <MenuItem icon={Share2} onClick={pick(handleShare)}>{t('Partager')}</MenuItem>
              {onCollect && (
                <MenuItem icon={isLesson ? BookMarked : ListPlus} onClick={pick(onCollect)}>
                  {isLesson ? t('Ajouter à mon cahier') : t('Ajouter à une liste de révision')}
                </MenuItem>
              )}
              {onOpenHistory && sessionCount > 0 && (
                <MenuItem icon={History} onClick={pick(onOpenHistory)}>
                  {exam ? t('Mes passages ({n})', { n: sessionCount }) : t('Mes temps enregistrés ({n})', { n: sessionCount })}
                </MenuItem>
              )}
              {onCopy && <MenuItem icon={Copy} onClick={pick(onCopy)}>{t('Faire une copie à modifier')}</MenuItem>}
              {onReport && <MenuItem icon={Flag} onClick={pick(onReport)}>{t('Signaler une erreur')}</MenuItem>}
              {isAuthor && (
                <>
                  <div className="my-1 border-t border-line" />
                  <MenuItem icon={Pencil} onClick={pick(() => navigate(`${basePath}/${content.id}/edit`))}>{t('Modifier')}</MenuItem>
                  <MenuItem icon={Trash2} tone="danger" onClick={pick(() => { onDelete?.(); })}>{t('Supprimer')}</MenuItem>
                </>
              )}
            </FloatingPanel>
          </div>
        </div>
      </div>

      {/* Repère, titre, infos */}
      <p className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] font-medium text-ink-faint sm:mt-4">
        <span>{kind}</span>
        {/* Bac national : pas de chapitre, un sujet couvre presque tout le programme. */}
        {!isNational && chapters.slice(0, 2).map((ch) => (
          <React.Fragment key={ch.id}>
            <span aria-hidden className="text-gold-line">·</span>
            {levelUrl && ch.slug && chapterAtLevel(ch)
              ? <Link to={`${levelUrl}/${ch.slug}`} title={t('Tous les contenus : {nom}', { nom: ch.name })} className={eyebrowLink}>{ch.name}</Link>
              : <span>{ch.name}</span>}
          </React.Fragment>
        ))}
        {!isNational && chapters.length > 2 && <span className="text-gold-strong/70">+{chapters.length - 2}</span>}
        {level && (
          <>
            <span aria-hidden className="text-gold-line">·</span>
            {levelUrl ? <Link to={levelUrl} className={eyebrowLink}>{level.name}</Link> : <span>{level.name}</span>}
          </>
        )}
      </p>
      <h1 className="fd-display mt-2 text-ink" style={{ fontSize: 'clamp(26px, 3.4vw, 36px)', lineHeight: 1.12 }}>
        {numero !== null && !isNational && <span className="fd-nums me-2 text-ink-faint">#{numero}</span>}
        {content.title}
      </h1>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13.5px] text-ink-faint">
        {/* Ressenti des élèves : dans la pastille de difficulté quand il diffère (l'examen le redit dans sa fiche). */}
        {!isLesson && content.difficulty && <DifficultyChip difficulty={content.difficulty} felt={contentType === 'exercise' ? content.felt : null} />}
        {facts && <span className="fd-nums">{facts}</span>}
        {enseignants.length > 0 ? (
          <span>
            {t('Proposé par')}{' '}
            {enseignants.map((e, i) => (
              <React.Fragment key={e.id}>
                {i > 0 && (i === enseignants.length - 1 ? ` ${t('et')} ` : ', ')}
                <Link to={enseignantHref(contentType, e.id)} onClick={() => trackEnseignantClick(contentType, e.id, 'page')}
                  className="font-medium text-ink-soft hover:text-ink hover:underline"
                  title={contentType === 'exam' ? t('Tous les devoirs de {nom}', { nom: e.nom }) : contentType === 'lesson' ? t('Tous les cours de {nom}', { nom: e.nom }) : t('Tous les exercices de {nom}', { nom: e.nom })}>
                  {e.nom}
                </Link>
                {e.profil && (
                  <Link to={`/profile/${e.profil}`} title={t('Voir le profil de {nom}', { nom: e.nom })} aria-label={t('Voir le profil de {nom}', { nom: e.nom })}
                    className="ms-1 inline-flex h-5 w-5 items-center justify-center rounded-full align-[-3px] text-ink-faint hover:bg-[#f2f1ee] hover:text-ink">
                    <UserRound className="h-3.5 w-3.5" />
                  </Link>
                )}
              </React.Fragment>
            ))}
          </span>
        ) : credit
          ? <span>{t('Proposé par {nom}', { nom: credit })}</span>
          : content.author?.is_deleted ? <span className="italic">{t('Compte supprimé')}</span>
            : content.author?.username && (
              <span className="hidden sm:inline">{t('par')} <Link to={`/profile/${content.author.username}`} className="text-ink-soft hover:text-ink hover:underline">{nomAffiche(content.author)}</Link></span>
            )}
        {user?.is_superuser && <EnseignantsPicker contentId={content.id} value={enseignants} onChange={setEnseignants} />}
        {/* Établissement d'origine (champ facultatif de l'assistant « Ajouter un contenu »). */}
        {school?.name && (
          <span className="inline-flex items-center gap-1"><School className="h-3.5 w-3.5" aria-hidden />
            {contentType === 'lesson' ? t('Cours de {lieu}', { lieu: `${school.name}${school.city ? `, ${school.city}` : ''}` }) : t('Donné au {lieu}', { lieu: `${school.name}${school.city ? `, ${school.city}` : ''}` })}
          </span>
        )}
      </div>

      {/* Onglets soulignés : l'énoncé d'abord, le reste à côté, sans voler la vedette. */}
      {tabs.length > 0 && !hideTabs && (
        <div role="tablist" aria-label={t('Sections')} data-tour="detail-onglets"
          className="mt-6 flex gap-6 overflow-x-auto border-b border-line scrollbar-hide sm:gap-8 print:hidden">
          {tabs.map(({ id, label, short, count }) => {
            const active = activeTab === id;
            return (
              <button key={id} type="button" role="tab" aria-selected={active} onClick={() => onTabChange(id)}
                className={`-mb-px inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 text-[14px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                  active ? 'border-ink text-ink' : 'border-transparent text-ink-faint hover:text-ink'}`}>
                {short ? <><span className="sm:hidden">{short}</span><span className="hidden sm:inline">{label}</span></> : label}
                {count !== undefined && count > 0 && (
                  <span className={`rounded-full px-1.5 text-[11.5px] fd-nums ${active ? 'bg-ink text-white' : 'bg-[#f2f1ee] text-ink-faint'}`}>{count}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
};
