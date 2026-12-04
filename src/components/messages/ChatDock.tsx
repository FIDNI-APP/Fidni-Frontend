/**
 * Le chat sur toutes les pages (04/12/2026, Natsu : « très pratique, chatter facilement dans n'importe quelle page,
 * à droite, sans cacher ni gêner ») :
 *
 *  - Ordinateur : un RAIL fin sur le bord droit (avatars des conversations récentes et des amis, pastille des non
 *    lus, appel en cours) ; un clic ouvre le PANNEAU de 360 px à côté. Sur grand écran (≥ 1024 px) le panneau pousse
 *    la page (variable --fd-chat-w, lue par AppShell ; le rail la pousse dès 768 px) : rien n’est caché. Le rail
 *    se replie en un petit onglet.
 *  - Téléphone : plein écran, ouvert par l'onglet « Messages » de la barre du bas.
 *
 * Absent : visiteurs, page /messages (la même chose en grand), pages d'écriture où le panneau MiniMath occupe la
 * droite, feuilles PDF, épreuve chronométrée (barre du bas cachée), et tant que MESSAGERIE_ACTIVE est faux.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight, MessageCircle, Phone, Plus, SquarePen, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthOptional } from '@/contexts/AuthContext';
import { useMessagerieFacultative } from '@/contexts/MessagerieContext';
import { Avatar } from '@/components/discussions/parts';
import { useMiniMathDockSelect } from '@/components/editor/minimath/dock';
import { useMobileTabBarVisible } from '@/components/layout/nav';
import { BOITE_ACTIVE, MESSAGERIE_ACTIVE } from '@/lib/features';
import { tempsReel } from '@/lib/tempsReel';
import { messagerieApi, raisonRefus, type Conversation, type EtatAppel, type Membre, type Message } from '@/lib/api/messagerieApi';
import { nomAffiche } from '@/lib/nomAffiche';
import { t } from '@/i18n';
import { AvatarConversation, ChoixContacts, apercu, quand } from './parts';
import { Fil } from './Fil';
import { PANNEAU_W, RAIL_W, chatDock, useChatDock } from './etatChat';

const RAIL_MAX = 8;
// Échanges seuls (04/12/2026) : on ne s'écrit pas, on s'envoie des exercices et des défis.
const libTitre = () => (MESSAGERIE_ACTIVE ? t('Messages') : t('Échanges'));
const libNouveau = () => (MESSAGERIE_ACTIVE ? t('Nouveau message') : t('Nouvel échange'));

const useEcran = (q: string) => {
  const [ok, setOk] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const f = () => setOk(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [q]);
  return ok;
};

/** Le chat est-il proposé sur cette page (membre connecté, hors pages exclues) ? */
export function useChatDisponible() {
  const auth = useAuthOptional();
  const { pathname } = useLocation();
  const miniMath = useMiniMathDockSelect((s) => s.mounted.length > 0);
  const barre = useMobileTabBarVisible();
  return BOITE_ACTIVE && !!auth?.isAuthenticated && !pathname.startsWith('/messages') && !/\/pdf\/?$/.test(pathname)
    && !pathname.startsWith('/documents/') && !miniMath && barre;
}

/** Conversations récentes et amis, tenus à jour par le temps réel. */
function useConversations(actif: boolean, moi: number) {
  const [convs, setConvs] = useState<Conversation[] | null>(null);
  const [amis, setAmis] = useState<Membre[]>([]);
  const charger = useCallback(() => {
    messagerieApi.conversations().then(setConvs).catch(() => setConvs((c) => c ?? []));
  }, []);
  useEffect(() => {
    if (!actif) return undefined;
    charger();
    messagerieApi.contacts().then(setAmis).catch(() => {});
    const offs = [
      tempsReel.on('message.nouveau', (e) => {
        const msg = e.message as Message;
        setConvs((l) => {
          if (!l) return l;
          const c = l.find((x) => x.id === msg.conversation);
          if (!c) { charger(); return l; }
          const ouverte = chatDock.get().ouvert && chatDock.get().conversation === c.id;
          const n = { ...c, dernier_message: msg, dernier_message_at: msg.created_at,
            non_lus: msg.auteur !== moi && !ouverte ? c.non_lus + 1 : c.non_lus };
          return [n, ...l.filter((x) => x.id !== c.id)];
        });
      }),
      tempsReel.on('lu', (e) => { if (e.user === moi) setConvs((l) => l?.map((x) => (x.id === e.conversation ? { ...x, non_lus: 0 } : x)) ?? l); }),
      tempsReel.on('appel.maj', (e) => setConvs((l) => l?.map((x) => (x.id === e.conversation ? { ...x, appel: e.appel as EtatAppel | null } : x)) ?? l)),
      tempsReel.on('conversation.maj', charger),
      tempsReel.on('reconnecte', charger),
    ];
    return () => offs.forEach((o) => o());
  }, [actif, charger, moi]);
  const maj = useCallback((c: Conversation) => {
    setConvs((l) => (l ? (l.some((x) => x.id === c.id) ? l.map((x) => (x.id === c.id ? { ...c, non_lus: 0 } : x)) : [c, ...l]) : l));
  }, []);
  return { convs, amis, charger, maj };
}

/** Écrire à un ami sans conversation encore : la conversation directe est créée au premier clic. */
async function ouvrirAvec(username: string, maj: (c: Conversation) => void) {
  try {
    const c = await messagerieApi.creer([username]);
    maj(c);
    chatDock.ouvrir(c.id);
  } catch (e) { toast.error(raisonRefus(e, t('Conversation impossible.'))); }
}

const Pastille: React.FC<{ n: number }> = ({ n }) => (n > 0
  ? <span className="fd-nums absolute -end-1 -top-1 min-w-[18px] rounded-full bg-brand px-1 text-center text-[10.5px] font-semibold leading-[18px] text-white ring-2 ring-white">{n > 9 ? '9+' : n}</span>
  : null);

/** La liste, dans le panneau : conversations, puis amis sans conversation. */
const ListePanneau: React.FC<{
  convs: Conversation[] | null; amis: Membre[]; moi: number; onNouveau: () => void; maj: (c: Conversation) => void;
}> = ({ convs, amis, moi, onNouveau, maj }) => {
  const avecConv = new Set((convs ?? []).filter((c) => c.type === 'directe').flatMap((c) => c.membres.map((x) => x.id)));
  const sansConv = amis.filter((a) => !avecConv.has(a.id));
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1 border-b border-line px-3 py-2">
        <h2 className="flex-1 text-[16px] font-semibold text-ink">{libTitre()}</h2>
        <button type="button" onClick={onNouveau} aria-label={libNouveau()} title={(MESSAGERIE_ACTIVE ? t('Nouveau message ou groupe') : t('Nouvel échange'))}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft hover:bg-[#f2f1ee] hover:text-ink">
          <SquarePen className="h-[18px] w-[18px]" />
        </button>
        <button type="button" onClick={chatDock.fermer} aria-label={t('Fermer le chat')}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft hover:bg-[#f2f1ee] hover:text-ink">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {convs === null ? (
          <div className="space-y-2 p-1.5" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-[#f2f1ee]" />)}</div>
        ) : convs.length === 0 && sansConv.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <MessageCircle className="mx-auto h-7 w-7 text-ink-faint" aria-hidden />
            <p className="mt-3 text-[14.5px] font-semibold text-ink">{t('Personne pour l’instant')}</p>
            <p className="mx-auto mt-1 max-w-[260px] text-[13px] leading-relaxed text-ink-soft">{(MESSAGERIE_ACTIVE ? t('Suivez-vous tous les deux pour vous écrire.') : t('Suivez-vous tous les deux pour vous envoyer des exercices.'))}</p>
            <Link to="/membres" onClick={chatDock.fermer} className="fd-btn-ghost mt-4 inline-flex min-h-10">{t('Trouver des membres')}</Link>
          </div>
        ) : (
          <>
            <ul>
              {convs.map((c) => {
                const nl = c.non_lus > 0;
                return (
                  <li key={c.id}>
                    <button type="button" onClick={() => chatDock.ouvrir(c.id)}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-start hover:bg-[#f7f6f3]">
                      <span className="relative"><AvatarConversation c={c} moi={moi} taille={40} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className={`min-w-0 flex-1 truncate text-[14px] ${nl ? 'font-semibold' : 'font-medium'} text-ink`}>{c.titre}</span>
                          <span className="fd-nums shrink-0 text-[11px] text-ink-faint">{quand(c.dernier_message?.created_at ?? c.dernier_message_at)}</span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className={`min-w-0 flex-1 truncate text-[12.5px] ${nl ? 'text-ink' : 'text-ink-faint'}`}>
                            {c.appel ? <span className="font-medium text-brand">{t('Appel en cours')}</span> : apercu(c.dernier_message, moi, c.membres)}
                          </span>
                          {nl && <span className="fd-nums min-w-5 shrink-0 rounded-full bg-brand px-1.5 text-center text-[11px] font-semibold leading-5 text-white">{c.non_lus}</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {sansConv.length > 0 && (
              <>
                <p className="px-2 pb-1 pt-3 text-[12px] font-semibold text-ink-faint">{t('Tes amis')}</p>
                <ul>
                  {sansConv.slice(0, 20).map((a) => (
                    <li key={a.id}>
                      <button type="button" onClick={() => void ouvrirAvec(a.username, maj)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-start hover:bg-[#f7f6f3]">
                        <Avatar user={{ username: a.username, display_name: a.display_name, avatar: a.avatar ?? null }} size={34} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-medium text-ink">{nomAffiche(a)}</span>
                          {a.level && <span className="block truncate text-[11.5px] text-ink-faint">{a.level}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export const ChatDock: React.FC = () => {
  const disponible = useChatDisponible();
  return disponible ? <ChatDockActif /> : <LargeurNulle />;
};

/** Sans chat, la page reprend toute la largeur. */
const LargeurNulle: React.FC = () => {
  useEffect(() => { document.documentElement.style.setProperty('--fd-chat-w', '0px'); }, []);
  return null;
};

const ChatDockActif: React.FC = () => {
  const auth = useAuthOptional();
  const moi = Number(auth?.user?.id);
  const messagerie = useMessagerieFacultative();
  const s = useChatDock();
  const ordinateur = useEcran('(min-width: 768px)');
  const pousse = useEcran('(min-width: 1024px)');
  const { convs, amis, charger, maj } = useConversations(true, moi);
  const [nouveau, setNouveau] = useState(false);

  // Largeur laissée à droite de la page : le rail dès la tablette, le panneau ouvert sur grand écran seulement
  // (en dessous, il passe par-dessus la page, avec une ombre).
  useEffect(() => {
    const w = !ordinateur || s.replie ? 0 : RAIL_W + (s.ouvert && pousse ? PANNEAU_W : 0);
    document.documentElement.style.setProperty('--fd-chat-w', `${w}px`);
  }, [ordinateur, pousse, s.replie, s.ouvert]);
  useEffect(() => () => { document.documentElement.style.setProperty('--fd-chat-w', '0px'); }, []);

  // Échap ferme le panneau (sauf si une fenêtre est ouverte par-dessus).
  useEffect(() => {
    if (!s.ouvert) return undefined;
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"][aria-modal="true"]')) chatDock.fermer();
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [s.ouvert]);

  // Téléphone : la page derrière le chat plein écran ne défile pas.
  useEffect(() => {
    if (ordinateur || !s.ouvert) return undefined;
    const avant = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = avant; };
  }, [ordinateur, s.ouvert]);

  const rail = useMemo(() => {
    const items: { cle: string; c?: Conversation; ami?: Membre }[] = (convs ?? []).slice(0, RAIL_MAX).map((c) => ({ cle: `c${c.id}`, c }));
    if (items.length < RAIL_MAX) {
      const avecConv = new Set((convs ?? []).filter((c) => c.type === 'directe').flatMap((c) => c.membres.map((x) => x.id)));
      amis.filter((a) => !avecConv.has(a.id)).slice(0, RAIL_MAX - items.length).forEach((ami) => items.push({ cle: `a${ami.id}`, ami }));
    }
    return items;
  }, [convs, amis]);
  const nonLus = messagerie?.nonLus ?? 0;

  const panneau = s.ouvert && (
    <aside aria-label={libTitre()}
      style={ordinateur ? { width: PANNEAU_W, insetInlineEnd: s.replie ? 0 : RAIL_W } : undefined}
      className={`fixed z-[60] flex flex-col bg-white print:hidden ${ordinateur
        ? `inset-y-0 border-s border-line ${pousse ? '' : 'shadow-[-16px_0_40px_-24px_rgba(20,18,16,.45)]'}`
        : 'inset-0'}`}>
      {s.conversation ? (
        <Fil key={s.conversation} id={s.conversation} moi={moi} compact onConversation={maj}
          onRetour={chatDock.liste} onFermer={chatDock.fermer}
          onQuitte={() => { charger(); chatDock.liste(); }} />
      ) : (
        <ListePanneau convs={convs} amis={amis} moi={moi} onNouveau={() => setNouveau(true)} maj={maj} />
      )}
    </aside>
  );

  return (
    <>
      {ordinateur && !s.replie && (
        <nav aria-label={t('Conversations')} style={{ width: RAIL_W }}
          className="fixed inset-y-0 end-0 z-[55] flex flex-col items-center gap-1.5 border-s border-line bg-white py-2.5 print:hidden">
          <button type="button" onClick={() => (s.ouvert && !s.conversation ? chatDock.fermer() : chatDock.ouvrir(null))}
            aria-label={libTitre()} title={libTitre()} aria-expanded={s.ouvert && !s.conversation}
            className={`relative inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
              s.ouvert && !s.conversation ? 'bg-brand-soft text-brand-hover' : 'text-ink-soft hover:bg-[#f2f1ee] hover:text-ink'}`}>
            <MessageCircle className="h-5 w-5" />
            <Pastille n={nonLus} />
          </button>
          <span className="my-0.5 h-px w-7 bg-line" aria-hidden />
          <ul className="flex min-h-0 flex-1 flex-col items-center gap-2 overflow-y-auto overflow-x-hidden px-1 py-0.5">
            {rail.map(({ cle, c, ami }) => {
              const actif = !!c && s.ouvert && s.conversation === c.id;
              const nom = c ? c.titre : nomAffiche(ami);
              return (
                <li key={cle}>
                  <button type="button" title={nom} aria-label={nom} aria-current={actif ? 'true' : undefined}
                    onClick={() => (c ? (actif ? chatDock.fermer() : chatDock.ouvrir(c.id)) : void ouvrirAvec(ami!.username, maj))}
                    className={`relative block rounded-full transition-shadow ${actif ? 'ring-2 ring-brand ring-offset-2' : 'hover:ring-2 hover:ring-line hover:ring-offset-1'}`}>
                    {c ? <AvatarConversation c={c} moi={moi} taille={38} />
                      : <Avatar user={{ username: ami!.username, display_name: ami!.display_name, avatar: ami!.avatar ?? null }} size={38} />}
                    {c && <Pastille n={actif ? 0 : c.non_lus} />}
                    {c?.appel && (
                      <span className="absolute -bottom-0.5 -end-0.5 inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-brand text-white ring-2 ring-white" aria-hidden>
                        <Phone className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={() => setNouveau(true)} aria-label={libNouveau()} title={(MESSAGERIE_ACTIVE ? t('Nouveau message ou groupe') : t('Nouvel échange'))}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-line text-ink-soft hover:border-ink/30 hover:text-ink">
            <Plus className="h-[18px] w-[18px]" />
          </button>
          <button type="button" onClick={() => chatDock.replier(true)} aria-label={t('Replier le chat')} title={t('Replier')}
            className="inline-flex h-8 w-10 items-center justify-center rounded-lg text-ink-faint hover:bg-[#f2f1ee] hover:text-ink">
            <ChevronRight className="h-4 w-4 rtl:rotate-180" />
          </button>
        </nav>
      )}
      {ordinateur && s.replie && !s.ouvert && (
        <button type="button" onClick={() => chatDock.replier(false)} aria-label={t('Afficher le chat')} title={libTitre()}
          className="fixed end-0 top-[55%] z-[55] inline-flex items-center gap-1 rounded-s-xl border border-e-0 border-line bg-white py-2.5 pe-1.5 ps-2 text-ink-soft shadow-[0_8px_24px_-12px_rgba(20,18,16,.4)] hover:text-ink print:hidden">
          <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
          <span className="relative"><MessageCircle className="h-5 w-5" /><Pastille n={nonLus} /></span>
        </button>
      )}
      {panneau}
      <ChoixContacts open={nouveau} onClose={() => setNouveau(false)} titre={libNouveau()} action={(MESSAGERIE_ACTIVE ? t('Écrire') : t('Ouvrir'))} avecTitre
        onValider={async (noms, titre) => {
          try {
            const c = await messagerieApi.creer(noms, { titre, groupe: noms.length > 1 });
            setNouveau(false);
            maj(c);
            chatDock.ouvrir(c.id);
          } catch (e) { toast.error(raisonRefus(e, t('Conversation impossible.'))); }
        }} />
    </>
  );
};

export default ChatDock;
