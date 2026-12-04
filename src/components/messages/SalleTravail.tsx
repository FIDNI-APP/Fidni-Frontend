/**
 * « Avec des amis » (13/11/2026, sans discussion ni appel depuis le 04/12/2026 : Natsu, « WhatsApp et Instagram font
 * mieux ») : sur la page d'un sujet ouverte avec « ?salle=<groupe> », un panneau à côté de la feuille montre qui est
 * là et à quelle question en est chacun (« Voir sa question »). Chacun fait le sujet sur sa propre page (ses réponses
 * restent les siennes) ; seule la position est partagée, en direct (WebSocket ouvert ici, le temps de la salle).
 * Les invités sont prévenus par la cloche (backend apps/messagerie/amis.py, notification « salle »).
 * Ordinateur : panneau flottant à droite, repliable. Téléphone : une barre en bas, qui s'ouvre en feuille.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { tempsReel } from '@/lib/tempsReel';
import { messagerieApi, type Conversation } from '@/lib/api/messagerieApi';
import { Avatar } from '@/components/discussions/parts';
import { t } from '@/i18n';
import { nomAffiche } from '@/lib/nomAffiche';

/** Questions de la feuille, dans l'ordre de la page (ExerciseRenderer : id « question-<chemin> »). */
const ancres = () => Array.from(document.querySelectorAll<HTMLElement>('[id^="question-"]'));
const numero = (ancre: string) => {
  const i = ancres().findIndex((e) => e.id === ancre);
  return i >= 0 ? i + 1 : null;
};

/** La question en haut de l'écran, envoyée aux autres quand elle change (au plus toutes les 1,5 s). */
function usePosition(conversation: number, actif: boolean, onPosition: (ancre: string) => void) {
  const derniere = useRef('');
  useEffect(() => {
    if (!actif) return;
    let minut: number | null = null;
    const envoyer = () => {
      minut = null;
      const liste = ancres();
      const haut = liste.find((e) => e.getBoundingClientRect().bottom > 110) ?? liste[liste.length - 1];
      const id = haut?.id ?? '';
      if (id && id !== derniere.current) {
        derniere.current = id;
        onPosition(id);
        tempsReel.envoyer({ type: 'salle.question', conversation, question: id });
      }
    };
    const onScroll = () => { if (minut === null) minut = window.setTimeout(envoyer, 1500); };
    window.addEventListener('scroll', onScroll, { passive: true });
    const debut = window.setTimeout(envoyer, 1200);
    return () => { window.removeEventListener('scroll', onScroll); window.clearTimeout(debut); if (minut) window.clearTimeout(minut); };
  }, [conversation, actif]); // eslint-disable-line react-hooks/exhaustive-deps
}

export const SalleTravail: React.FC<{ conversation: number; contenu: number; moi: number; onFermer: () => void }> = ({ conversation, contenu, moi, onFermer }) => {
  const [conv, setConv] = useState<Conversation | null>(null);
  const [erreur, setErreur] = useState(false);
  const [ouvert, setOuvert] = useState(() => window.matchMedia('(min-width: 1024px)').matches);

  const charger = useCallback(() => {
    messagerieApi.conversation(conversation).then((c) => { setConv(c); setErreur(false); }).catch(() => setErreur(true));
  }, [conversation]);
  useEffect(() => { charger(); }, [charger]);

  // Le direct n'est ouvert que le temps de la salle (plus de messagerie sur le reste du site).
  useEffect(() => {
    const dejaOuvert = tempsReel.connecte;
    tempsReel.demarrer();
    return () => { if (!dejaOuvert) tempsReel.arreter(); };
  }, []);

  const bonSujet = !!conv && conv.contenu?.id === contenu;
  usePosition(conversation, bonSujet, (ancre) =>
    setConv((c) => c && { ...c, membres: c.membres.map((x) => (x.id === moi ? { ...x, question: ancre } : x)) }));

  useEffect(() => {
    const offs = [
      tempsReel.on('salle.question', (e) => {
        if (e.conversation !== conversation) return;
        setConv((c) => c && { ...c, membres: c.membres.map((x) => (x.id === e.user ? { ...x, question: String(e.question) } : x)) });
      }),
      tempsReel.on('conversation.maj', (e) => { if (e.conversation === conversation) charger(); }),
      tempsReel.on('reconnecte', charger),
    ];
    return () => offs.forEach((o) => o());
  }, [conversation, charger]);

  if (erreur) {
    return (
      <div className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] end-3 z-[60] flex items-center gap-2 rounded-2xl border border-line bg-white px-4 py-3 text-[13px] text-ink-soft shadow-[0_12px_32px_rgba(20,18,16,.14)] lg:bottom-5">
        {t('Cette salle de travail n’est pas accessible.')}
        <button type="button" onClick={onFermer} aria-label={t('Fermer')} className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#f2f1ee]"><X className="h-4 w-4" /></button>
      </div>
    );
  }
  if (!conv) return null;

  const aller = (ancre?: string) => {
    if (!ancre) return;
    document.getElementById(ancre)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (!window.matchMedia('(min-width: 1024px)').matches) setOuvert(false);
  };

  return (
    <aside aria-label={t('Avec des amis')}
      className={`fixed z-[60] flex flex-col overflow-hidden border border-line bg-white shadow-[0_16px_44px_rgba(20,18,16,.16)]
        inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] rounded-t-3xl lg:inset-x-auto lg:bottom-5 lg:end-5 lg:w-[320px] lg:rounded-3xl
        ${ouvert ? 'max-h-[70dvh] lg:max-h-[calc(100dvh-7rem)]' : ''}`}>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <button type="button" onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1.5 py-1 text-start hover:bg-[#f7f6f3]">
          <span className="flex -space-x-2 rtl:space-x-reverse" aria-hidden>
            {conv.membres.slice(0, 4).map((x) => <Avatar key={x.id} user={{ username: x.username, avatar: x.avatar ?? null }} size={26} ring />)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-semibold text-ink">{t('Avec des amis')}</span>
            <span className="block truncate text-[12px] text-ink-faint">
              {!bonSujet ? t('Cette salle est sur un autre sujet') : t('{n} personnes', { n: conv.membres.length })}
            </span>
          </span>
          {ouvert ? <ChevronDown className="h-4 w-4 text-ink-faint" /> : <ChevronUp className="h-4 w-4 text-ink-faint" />}
        </button>
        <button type="button" onClick={onFermer} aria-label={t('Fermer le panneau')} title={t('Fermer le panneau')}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-faint hover:bg-[#f2f1ee] hover:text-ink">
          <X className="h-4 w-4" />
        </button>
      </div>

      {ouvert && (
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-line">
          <p className="border-b border-line bg-[#f7f6f3] px-4 py-2.5 text-[12.5px] leading-snug text-ink-soft">
            {t('Chacun fait le sujet sur sa feuille. Ici, tu vois où en est chacun.')}
          </p>
          <ul className="divide-y divide-line">
            {conv.membres.map((x) => {
              const n = x.question ? numero(x.question) : null;
              return (
                <li key={x.id} className="flex items-center gap-3 px-4 py-2.5">
                  <Avatar user={{ username: x.username, avatar: x.avatar ?? null }} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-ink">{x.id === moi ? t('Toi') : nomAffiche(x)}</span>
                    <span className="block text-[12.5px] text-ink-faint">{n ? t('Question {n}', { n }) : x.id === moi ? t('Descends sur la feuille') : t('Pas encore là')}</span>
                  </span>
                  {x.id !== moi && n && (
                    <button type="button" onClick={() => aller(x.question)} className="fd-btn-ghost min-h-9 px-2.5 text-[12.5px]">{t('Voir sa question')}</button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </aside>
  );
};

export default SalleTravail;
