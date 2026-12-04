/**
 * Messages (/messages, /messages/:id), 13/11/2026 : conversations privées entre abonnés mutuels, groupes (6 au plus),
 * salles de travail sur un sujet, appels audio et vidéo.
 * Ordinateur : la liste à gauche, la conversation à droite. Téléphone : l'une ou l'autre (retour en haut).
 * « /messages?avec=pseudo » (bouton « Écrire » d'un profil) ouvre la conversation avec ce membre.
 * Temps réel : lib/tempsReel (nouveaux messages, lu, « écrit… », appels) ; à la reconnexion, tout est relu.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MessageCircle, Search, SquarePen } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/contexts/AuthContext';
import { SEO } from '@/components/layout/SEO';
import { useOpenSignup } from '@/components/auth/SignupPrompt';
import { tempsReel } from '@/lib/tempsReel';
import { messagerieApi, raisonRefus, type Conversation, type EtatAppel, type Message } from '@/lib/api/messagerieApi';
import { AvatarConversation, ChoixContacts, apercu, quand } from '@/components/messages/parts';
import { Fil } from '@/components/messages/Fil';
import { t } from '@/i18n';

const Liste: React.FC<{
  convs: Conversation[] | null; moi: number; active: number | null; onNouveau: () => void; echec: boolean; onReessayer: () => void;
}> = ({ convs, moi, active, onNouveau, echec, onReessayer }) => {
  const [q, setQ] = useState('');
  const visibles = (convs ?? []).filter((c) => !q || c.titre.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 px-4 pb-3 pt-4">
        <h1 className="fd-display flex-1 text-[22px] text-ink">{t('Messages')}</h1>
        <button type="button" onClick={onNouveau} className="fd-btn-primary min-h-10" aria-label={t('Nouveau message')}>
          <SquarePen className="h-4 w-4" /> <span className="hidden sm:inline lg:hidden xl:inline">{t('Nouveau')}</span>
        </button>
      </div>
      {(convs?.length ?? 0) > 6 && (
        <label className="relative mx-4 mb-2 block">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Rechercher')} aria-label={t('Rechercher une conversation')}
            className="h-10 w-full rounded-xl border border-line bg-paper ps-9 pe-3 text-[14px] focus:border-brand focus:outline-none" />
        </label>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {echec ? (
          <div className="px-3 py-10 text-center text-[13.5px] text-ink-soft">
            <p>{t('Les conversations n’ont pas pu se charger.')}</p>
            <button type="button" onClick={onReessayer} className="mt-2 font-semibold text-brand hover:underline">{t('Réessayer')}</button>
          </div>
        ) : convs === null ? (
          <div className="space-y-2 p-2" aria-busy="true">{[0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-[#f2f1ee]" />)}</div>
        ) : convs.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <MessageCircle className="mx-auto h-7 w-7 text-ink-faint" aria-hidden />
            <p className="mt-3 text-[15px] font-semibold text-ink">{t('Aucune conversation')}</p>
            <p className="mx-auto mt-1 max-w-xs text-[13.5px] leading-relaxed text-ink-soft">
              {t('Écris à un membre que tu suis et qui te suit, appelle-le, ou proposez-vous un sujet à faire ensemble.')}
            </p>
            <button type="button" onClick={onNouveau} className="fd-btn-ghost mt-4 min-h-10">{t('Commencer une conversation')}</button>
          </div>
        ) : (
          <ul className="space-y-0.5">
            {visibles.map((c) => {
              const nl = c.non_lus > 0 && c.id !== active;
              return (
                <li key={c.id}>
                  <Link to={`/messages/${c.id}`} aria-current={c.id === active ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors ${c.id === active ? 'bg-[#efece6]' : 'hover:bg-[#f7f6f3]'}`}>
                    <AvatarConversation c={c} moi={moi} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className={`min-w-0 flex-1 truncate text-[14.5px] ${nl ? 'font-semibold text-ink' : 'font-medium text-ink'}`}>{c.titre}</span>
                        <span className="fd-nums shrink-0 text-[11.5px] text-ink-faint">{quand(c.dernier_message?.created_at ?? c.dernier_message_at)}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className={`min-w-0 flex-1 truncate text-[13px] ${nl ? 'text-ink' : 'text-ink-faint'}`}>
                          {c.appel ? <span className="font-medium text-brand">{t('Appel en cours')}</span> : apercu(c.dernier_message, moi, c.membres)}
                        </span>
                        {nl && <span className="fd-nums min-w-5 shrink-0 rounded-full bg-brand px-1.5 text-center text-[11px] font-semibold leading-5 text-white">{c.non_lus}</span>}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

export const MessagesPage: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const openSignup = useOpenSignup('messages');
  if (isLoading) return null;
  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <SEO title={`${t('Messages')} – Fidni`} description={t('Tes conversations sur Fidni.')} noindex />
        <MessageCircle className="mx-auto h-8 w-8 text-ink-faint" aria-hidden />
        <h1 className="fd-display mt-3 text-[22px] text-ink">{t('Messages')}</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{t('Connecte-toi pour écrire aux membres que tu suis, les appeler et travailler à plusieurs.')}</p>
        <button type="button" onClick={() => openSignup('login')} className="fd-btn-primary mx-auto mt-5 flex min-h-10 items-center">{t('Connexion')}</button>
      </div>
    );
  }
  return <MessagesConnecte />;
};

const MessagesConnecte: React.FC = () => {
  const { id: idParam } = useParams<{ id?: string }>();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const moi = Number(user?.id);
  const id = idParam && /^\d+$/.test(idParam) ? Number(idParam) : null;
  const [convs, setConvs] = useState<Conversation[] | null>(null);
  const [echec, setEchec] = useState(false);
  const [nouveau, setNouveau] = useState(false);

  const charger = useCallback(() => {
    setEchec(false);
    messagerieApi.conversations().then(setConvs).catch(() => setEchec(true));
  }, []);
  useEffect(() => { charger(); }, [charger]);

  // « Écrire » depuis un profil : /messages?avec=pseudo.
  const avec = params.get('avec');
  useEffect(() => {
    if (!avec) return;
    messagerieApi.creer([avec]).then((c) => navigate(`/messages/${c.id}`, { replace: true }))
      .catch((e) => { toast.error(raisonRefus(e, t('Conversation impossible.'))); setParams({}, { replace: true }); });
  }, [avec]); // eslint-disable-line react-hooks/exhaustive-deps

  // La liste suit le temps réel : dernier message, non-lus, appel en cours.
  useEffect(() => {
    const offs = [
      tempsReel.on('message.nouveau', (e) => {
        const msg = e.message as Message;
        setConvs((l) => {
          if (!l) return l;
          const c = l.find((x) => x.id === msg.conversation);
          if (!c) { charger(); return l; }
          const n = { ...c, dernier_message: msg, dernier_message_at: msg.created_at,
            non_lus: msg.auteur !== moi && msg.conversation !== id ? c.non_lus + 1 : c.non_lus };
          return [n, ...l.filter((x) => x.id !== c.id)];
        });
      }),
      tempsReel.on('appel.maj', (e) => setConvs((l) => l?.map((x) => (x.id === e.conversation ? { ...x, appel: e.appel as EtatAppel | null } : x)) ?? l)),
      tempsReel.on('conversation.maj', charger),
      tempsReel.on('reconnecte', charger),
    ];
    return () => offs.forEach((o) => o());
  }, [charger, moi, id]);

  const majConv = useCallback((c: Conversation) => {
    setConvs((l) => (l ? (l.some((x) => x.id === c.id) ? l.map((x) => (x.id === c.id ? { ...c, non_lus: 0 } : x)) : [c, ...l]) : l));
  }, []);

  const conversationsListe = useMemo(() => convs?.map((c) => (c.id === id ? { ...c, non_lus: 0 } : c)) ?? null, [convs, id]);

  return (
    <div className="mx-auto w-full max-w-6xl px-0 pt-0 sm:px-4 sm:pt-5 md:px-8">
      <SEO title={`${t('Messages')} – Fidni`} description={t('Tes conversations sur Fidni.')} noindex />
      <div className="flex h-[calc(100dvh-56px-64px-env(safe-area-inset-bottom))] overflow-hidden border-line bg-white sm:h-[calc(100dvh-7.5rem)] sm:rounded-3xl sm:border lg:h-[calc(100dvh-6.5rem)]">
        <aside className={`min-h-0 w-full border-line lg:w-[340px] lg:shrink-0 lg:border-e ${id ? 'hidden lg:block' : 'block'}`}>
          <Liste convs={conversationsListe} moi={moi} active={id} onNouveau={() => setNouveau(true)} echec={echec} onReessayer={charger} />
        </aside>
        <section className={`min-h-0 min-w-0 flex-1 ${id ? 'block' : 'hidden lg:block'}`} aria-label={t('Conversation')}>
          {id ? (
            <Fil key={id} id={id} moi={moi} onConversation={majConv} onQuitte={() => { charger(); navigate('/messages'); }} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <MessageCircle className="h-8 w-8 text-ink-faint" aria-hidden />
              <p className="mt-3 text-[15px] font-semibold text-ink">{t('Choisis une conversation')}</p>
              <p className="mt-1 max-w-sm text-[13.5px] leading-relaxed text-ink-soft">
                {t('Messages, appels et visio avec les membres que tu suis et qui te suivent. Rien n’est enregistré pendant les appels.')}
              </p>
            </div>
          )}
        </section>
      </div>
      <ChoixContacts open={nouveau} onClose={() => setNouveau(false)} titre={t('Nouveau message')} action={t('Écrire')} avecTitre
        onValider={async (noms, titre) => {
          try {
            const c = await messagerieApi.creer(noms, { titre, groupe: noms.length > 1 });
            setNouveau(false);
            majConv(c);
            navigate(`/messages/${c.id}`);
          } catch (e) { toast.error(raisonRefus(e, t('Conversation impossible.'))); }
        }} />
    </div>
  );
};

export default MessagesPage;
