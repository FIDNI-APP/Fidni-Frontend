/**
 * Le fil d'une conversation (13/11/2026, sorti de la page Messages le 04/12/2026) : utilisé par la page /messages et
 * par le panneau de chat à droite (`compact`). Envoi du texte immédiat (copie « en cours » remplacée par le
 * serveur), temps réel (messages, lu, « écrit… », appels, minuteur), photos, notes vocales, partages, défis.
 */
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft, Loader2, LogOut, Maximize2, MoreHorizontal, Pencil, Phone, UserPlus, Users, Video, X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useMessagerie } from '@/contexts/MessagerieContext';
import { FloatingPanel } from '@/components/ui/FloatingPanel';
import { ModalShell } from '@/components/enregistrements/ModalShell';
import { confirmer } from '@/lib/confirmer';
import { tempsReel } from '@/lib/tempsReel';
import { messagerieApi, raisonRefus, type Conversation, type EtatAppel, type Message, type Minuteur } from '@/lib/api/messagerieApi';
import { AvatarConversation, Bulle, ChoixContacts, LigneSysteme, jour } from './parts';
import { BarreMinuteur } from './Cartes';
import { Composer } from './Composer';
import { MESSAGERIE_ACTIVE } from '@/lib/features';
import { t } from '@/i18n';
import { nomAffiche } from '@/lib/nomAffiche';

const MenuConversation: React.FC<{
  c: Conversation; moi: number; onAjouter: () => void; onRenommer: () => void; onQuitter: () => void; grand?: number;
}> = ({ c, moi, onAjouter, onRenommer, onQuitter, grand }) => {
  const [ouvert, setOuvert] = useState(false);
  const ancre = useRef<HTMLDivElement>(null);
  const autre = c.type === 'directe' ? c.membres.find((m) => m.id !== moi) : null;
  const item = 'flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-start text-[13.5px] font-medium hover:bg-[#f7f6f3]';
  const choisir = (f: () => void) => () => { setOuvert(false); f(); };
  return (
    <div ref={ancre}>
      <button type="button" onClick={() => setOuvert((v) => !v)} aria-label={t('Plus d’actions')} aria-haspopup="menu" aria-expanded={ouvert}
        className={`inline-flex h-10 ${grand ? 'w-8' : 'w-10'} shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-[#f2f1ee] hover:text-ink`}>
        <MoreHorizontal className="h-5 w-5" />
      </button>
      <FloatingPanel anchorRef={ancre} open={ouvert} onClose={() => setOuvert(false)} placement="bottom-end" offset={6} role="menu"
        className="w-[240px] rounded-2xl border border-line bg-white p-1.5 shadow-[0_14px_40px_rgba(20,18,16,.16)]">
 {grand !== undefined && <Link role="menuitem" to={`/messages/${grand}`} className={`${item} text-ink`}><Maximize2 className="h-4 w-4" /> {t('Ouvrir en grand')}</Link>}
        {autre && <Link role="menuitem" to={`/profile/${autre.username}`} className={`${item} text-ink`}><Users className="h-4 w-4" /> {t('Voir le profil')}</Link>}
        {c.type === 'groupe' && (
          <>
            <button type="button" role="menuitem" onClick={choisir(onAjouter)} className={`${item} text-ink`}><UserPlus className="h-4 w-4" /> {t('Ajouter des personnes')}</button>
            <button type="button" role="menuitem" onClick={choisir(onRenommer)} className={`${item} text-ink`}><Pencil className="h-4 w-4" /> {t('Renommer le groupe')}</button>
            <button type="button" role="menuitem" onClick={choisir(onQuitter)} className={`${item} text-[#a23b34] hover:bg-[#fbecea]`}><LogOut className="h-4 w-4" /> {t('Quitter le groupe')}</button>
          </>
        )}
      </FloatingPanel>
    </div>
  );
};

type MessageLocal = Message;

export const Fil: React.FC<{
  id: number; moi: number; onConversation: (c: Conversation) => void; onQuitte: () => void;
  /** Panneau de chat : retour à la liste, fermeture, ouverture en grand. */
  compact?: boolean; onRetour?: () => void; onFermer?: () => void;
}> = ({ id, moi, onConversation, onQuitte, compact = false, onRetour, onFermer }) => {
  const m = useMessagerie();
  const [conv, setConv] = useState<Conversation | null>(null);
  const [msgs, setMsgs] = useState<MessageLocal[] | null>(null);
  const [suite, setSuite] = useState(false);
  const [plus, setPlus] = useState(false);
  const [erreur, setErreur] = useState<'introuvable' | 'reseau' | null>(null);
  const [ecrit, setEcrit] = useState<Record<number, number>>({});
  const [ajout, setAjout] = useState(false);
  const [renom, setRenom] = useState(false);
  const [nom, setNom] = useState('');
  const nomId = useId();
  const zone = useRef<HTMLDivElement>(null);
  const enBas = useRef(true);
  const temp = useRef(-1);

  const charger = useCallback(() => {
    setErreur(null);
    Promise.all([messagerieApi.conversation(id), messagerieApi.messages(id)]).then(([c, r]) => {
      setConv(c); onConversation(c);
      setMsgs(r.results); setSuite(r.suite);
      enBas.current = true;
    }).catch((e) => setErreur((e as { response?: { status?: number } })?.response?.status === 404 ? 'introuvable' : 'reseau'));
  }, [id, onConversation]);

  useEffect(() => { setConv(null); setMsgs(null); charger(); }, [charger]);

  // Conversation à l'écran : ses messages ne comptent pas comme non lus ; on la marque lue.
  useEffect(() => {
    m.setOuverte(id);
    return () => m.setOuverte(null);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const marquerLu = useCallback(() => {
    if (document.visibilityState !== 'visible') return;
    messagerieApi.lu(id).then(() => m.rafraichirNonLus()).catch(() => {});
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (msgs) marquerLu(); }, [msgs?.length, marquerLu]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const f = () => { if (document.visibilityState === 'visible') marquerLu(); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [marquerLu]);

  // Temps réel.
  useEffect(() => {
    const offs = [
      tempsReel.on('message.nouveau', (e) => {
        const msg = e.message as Message;
        if (msg.conversation !== id) return;
        setMsgs((l) => {
          if (!l || l.some((x) => x.id === msg.id)) return l;
          // Mon propre message revenu avant la réponse de l'envoi : il remplace sa copie « en cours ».
          const i = msg.auteur === moi ? l.findIndex((x) => x.id < 0 && !x.echec && x.texte === msg.texte) : -1;
          if (i >= 0) { const n = [...l]; n[i] = msg; return n; }
          return [...l, msg];
        });
        setEcrit((x) => { const n = { ...x }; if (msg.auteur) delete n[msg.auteur]; return n; });
        if (msg.type === 'systeme') messagerieApi.conversation(id).then((c) => { setConv(c); onConversation(c); }).catch(() => {});
      }),
      tempsReel.on('message.maj', (e) => {
        const msg = e.message as Message;
        if (msg.conversation === id) setMsgs((l) => l?.map((x) => (x.id === msg.id ? msg : x)) ?? l);
      }),
      tempsReel.on('lu', (e) => {
        if (e.conversation !== id) return;
        setConv((c) => c && { ...c, membres: c.membres.map((x) => (x.id === e.user ? { ...x, lu_jusqu_a: e.quand as string } : x)) });
      }),
      tempsReel.on('tape', (e) => {
        if (e.conversation === id) setEcrit((x) => ({ ...x, [e.user as number]: Date.now() }));
      }),
      tempsReel.on('appel.maj', (e) => {
        if (e.conversation === id) setConv((c) => c && { ...c, appel: e.appel as EtatAppel | null });
      }),
      tempsReel.on('minuteur', (e) => {
        if (e.conversation === id) setConv((c) => c && { ...c, minuteur: (e.minuteur as Minuteur | null) ?? null });
      }),
      tempsReel.on('conversation.maj', (e) => { if (e.conversation === id) charger(); }),
      tempsReel.on('reconnecte', charger),
    ];
    return () => offs.forEach((o) => o());
  }, [id, moi, charger, onConversation]);

  // « … écrit » s'efface au bout de 5 s sans nouvelle frappe.
  useEffect(() => {
    if (!Object.keys(ecrit).length) return;
    const i = window.setTimeout(() => setEcrit((x) => Object.fromEntries(Object.entries(x).filter(([, v]) => Date.now() - v < 5000))), 5200);
    return () => window.clearTimeout(i);
  }, [ecrit]);

  // Défilement : en bas à l'ouverture et à chaque message, sauf si on relit plus haut.
  useLayoutEffect(() => {
    const z = zone.current;
    if (z && enBas.current) z.scrollTop = z.scrollHeight;
  }, [msgs, ecrit]);
  const onScroll = () => {
    const z = zone.current;
    if (z) enBas.current = z.scrollHeight - z.scrollTop - z.clientHeight < 80;
  };

  const plusAnciens = async () => {
    if (!msgs?.length || plus) return;
    setPlus(true);
    const z = zone.current;
    const avant = z ? z.scrollHeight : 0;
    try {
      const r = await messagerieApi.messages(id, msgs.find((x) => x.id > 0)?.id);
      enBas.current = false;
      setMsgs((l) => [...r.results, ...(l ?? [])]);
      setSuite(r.suite);
      requestAnimationFrame(() => { if (z) z.scrollTop = z.scrollHeight - avant; });
    } catch { toast.error(t('Impossible de charger la suite.')); } finally { setPlus(false); }
  };

  const envoyer = async (contenu: string, existant?: number) => {
    const clientId = `c${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
    const local: Message = existant !== undefined ? { ...msgs!.find((x) => x.id === existant)!, echec: false } : {
      id: temp.current--, conversation: id, auteur: moi, type: 'texte', texte: contenu, donnees: {},
      created_at: new Date().toISOString(), supprime: false, client_id: clientId,
    };
    enBas.current = true;
    setMsgs((l) => (existant !== undefined ? l?.map((x) => (x.id === existant ? local : x)) ?? l : [...(l ?? []), local]));
    try {
      const r = await messagerieApi.ecrire(id, contenu, clientId);
      setMsgs((l) => {
        if (!l) return l;
        if (l.some((x) => x.id === r.id)) return l.filter((x) => x.id !== local.id);
        return l.map((x) => (x.id === local.id ? { ...r, client_id: undefined } : x));
      });
    } catch (e) {
      setMsgs((l) => l?.map((x) => (x.id === local.id ? { ...x, echec: true } : x)) ?? l);
      toast.error(raisonRefus(e, t('Message non envoyé.')));
    }
  };

  /** Message construit par le serveur (photo, partage, défi…) : ajouté s'il n'est pas déjà arrivé par le temps réel. */
  const ajouterMessage = (msg: Message) => {
    enBas.current = true;
    setMsgs((l) => (!l || l.some((x) => x.id === msg.id) ? l : [...l, msg]));
  };

  if (erreur) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <p className="text-[15px] font-semibold text-ink">{erreur === 'introuvable' ? t('Conversation introuvable') : t('La conversation n’a pas pu se charger.')}</p>
        {erreur === 'reseau' && <button type="button" onClick={charger} className="fd-btn-ghost mt-3 min-h-10">{t('Réessayer')}</button>}
      </div>
    );
  }
  if (!conv || !msgs) {
    return <div className="flex h-full items-center justify-center" aria-busy="true"><Loader2 className="h-6 w-6 animate-spin text-ink-faint" /></div>;
  }

  const groupe = conv.type === 'groupe';
  const parId = Object.fromEntries(conv.membres.map((x) => [x.id, x]));
  const autres = conv.membres.filter((x) => x.id !== moi);
  const enAppel = m.appel?.conversation === id;
  const appelSansMoi = MESSAGERIE_ACTIVE && conv.appel && !enAppel;
  // « Vu » : sous mon dernier message, quand l'autre l'a lu (conversation à deux).
  const monDernier = [...msgs].reverse().find((x) => x.auteur === moi && x.id > 0 && x.type !== 'systeme' && x.type !== 'appel');
  const vuPar = !groupe && monDernier && autres[0]?.lu_jusqu_a && Date.parse(autres[0].lu_jusqu_a) >= Date.parse(monDernier.created_at);
  const quiEcrit = Object.keys(ecrit).map(Number).filter((u) => u !== moi).map((u) => nomAffiche(parId[u])).filter(Boolean);
  const sousTitre = groupe
    ? t('{n} personnes', { n: conv.membres.length })
    : autres[0]?.level || (autres[0]?.role === 'prof' ? t('Professeur') : '');

  const signaler = async (msg: Message) => {
    if (!await confirmer(t('Signaler ce message à l’équipe ? Elle le lira, avec les messages qui le précèdent.'), { action: t('Signaler') })) return;
    messagerieApi.signaler(msg.id, '').then(() => toast.success(t('Message signalé. Merci.'))).catch(() => toast.error(t('Signalement impossible pour le moment.')));
  };
  const supprimer = async (msg: Message) => {
    if (!await confirmer(t('Supprimer ce message pour tout le monde ?'), { action: t('Supprimer'), danger: true })) return;
    messagerieApi.supprimer(msg.id).then(() => setMsgs((l) => l?.map((x) => (x.id === msg.id ? { ...x, supprime: true, texte: '' } : x)) ?? l))
      .catch(() => toast.error(t('Suppression impossible pour le moment.')));
  };
  const renommer = () => { setNom(conv.titre_libre || ''); setRenom(true); };
  const enregistrerNom = (e: React.FormEvent) => {
    e.preventDefault();
    messagerieApi.renommer(id, nom).then((c) => { setConv(c); onConversation(c); setRenom(false); })
      .catch(() => toast.error(t('Action impossible pour le moment.')));
  };
  const quitter = async () => {
    if (!await confirmer(t('Quitter ce groupe ? Tu n’y recevras plus de messages.'), { action: t('Quitter'), danger: true })) return;
    messagerieApi.quitter(id).then(onQuitte).catch(() => toast.error(t('Action impossible pour le moment.')));
  };

  let jourPrec = '';
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className={`flex items-center border-b border-line py-2 ${compact ? 'gap-0.5 px-1' : 'gap-1.5 px-2 sm:px-4'}`}>
        {onRetour ? (
          <button type="button" onClick={onRetour} className="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-[#f2f1ee]" aria-label={t('Retour aux conversations')}>
            <ChevronLeft className="h-5 w-5 rtl:rotate-180" />
          </button>
        ) : (
          <Link to="/messages" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-[#f2f1ee] lg:hidden" aria-label={t('Retour aux conversations')}>
            <ChevronLeft className="h-5 w-5 rtl:rotate-180" />
          </Link>
        )}
        <AvatarConversation c={conv} moi={moi} taille={compact ? 34 : 38} />
        <div className={`min-w-0 flex-1 ${compact ? 'ms-1.5' : ''}`}>
          {!groupe && autres[0] ? (
            <Link to={`/profile/${autres[0].username}`} className="block truncate text-[15px] font-semibold text-ink hover:underline">{conv.titre}</Link>
          ) : <p className="truncate text-[15px] font-semibold text-ink">{conv.titre}</p>}
          {quiEcrit.length ? (
            <p className="truncate text-[12.5px] text-brand">{quiEcrit.length === 1 ? t('{name} écrit…', { name: quiEcrit[0]! }) : t('Plusieurs personnes écrivent…')}</p>
          ) : sousTitre ? <p className="truncate text-[12.5px] text-ink-faint">{sousTitre}</p> : null}
        </div>
        {MESSAGERIE_ACTIVE && !conv.lecture_seule && (
          <>
            <button type="button" onClick={() => void m.lancer(id, false)} disabled={!!m.appel && !enAppel} aria-label={t('Appel audio')} title={t('Appel audio')}
              className={`inline-flex h-10 ${compact ? 'w-8' : 'w-10'} shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-[#f2f1ee] hover:text-ink disabled:opacity-40`}>
              <Phone className="h-[18px] w-[18px]" />
            </button>
            <button type="button" onClick={() => void m.lancer(id, true)} disabled={!!m.appel && !enAppel} aria-label={t('Appel vidéo')} title={t('Appel vidéo')}
              className={`inline-flex h-10 ${compact ? 'w-8' : 'w-10'} shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-[#f2f1ee] hover:text-ink disabled:opacity-40`}>
              <Video className="h-5 w-5" />
            </button>
          </>
        )}
        <MenuConversation c={conv} moi={moi} onAjouter={() => setAjout(true)} onRenommer={renommer} onQuitter={quitter} grand={compact ? id : undefined} />
        {onFermer && (
          <button type="button" onClick={onFermer} aria-label={t('Fermer le chat')} title={t('Fermer')}
            className="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-xl text-ink-soft hover:bg-[#f2f1ee] hover:text-ink">
            <X className="h-5 w-5" />
          </button>
        )}
      </header>

      {MESSAGERIE_ACTIVE && conv.minuteur && (
        <BarreMinuteur mn={conv.minuteur}
          onArreter={() => void messagerieApi.minuteur(id, 'arreter').then(charger).catch(() => toast.error(t('Action impossible pour le moment.')))}
          onAppel={!conv.appel && !m.appel && !conv.lecture_seule ? () => void m.lancer(id, false) : undefined} />
      )}

      {(appelSansMoi || conv.contenu) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-[#fbfaf7] px-4 py-2">
          {appelSansMoi && (
            <>
              <span className="text-[13px] font-medium text-ink">{t('Appel en cours · {n} connecté(s)', { n: conv.appel!.presences.length })}</span>
              <button type="button" onClick={() => void m.lancer(id, conv.appel!.video)} className="fd-btn-primary ms-auto min-h-9 px-3 text-[13px]">
                <Phone className="h-4 w-4" /> {t('Rejoindre')}
              </button>
            </>
          )}
          {conv.contenu && !appelSansMoi && (
            <>
              <span className="min-w-0 flex-1 truncate text-[13px] text-ink-soft">{t('Sujet :')} <b className="font-semibold text-ink">{conv.contenu.title}</b></span>
              <Link to={`${conv.contenu.url}?salle=${id}`} className="fd-btn-primary min-h-9 px-3 text-[13px]"><Users className="h-4 w-4" /> {t('Rejoindre')}</Link>
            </>
          )}
        </div>
      )}

      <div ref={zone} onScroll={onScroll} className={`min-h-0 flex-1 overflow-y-auto py-3 ${compact ? 'px-2.5' : 'px-3 sm:px-5'}`} aria-live="polite" aria-relevant="additions">
        {suite && (
          <div className="mb-2 text-center">
            <button type="button" onClick={plusAnciens} disabled={plus} className="fd-btn-ghost min-h-9 px-3 text-[13px]">
              {plus && <Loader2 className="h-4 w-4 animate-spin" />} {t('Messages plus anciens')}
            </button>
          </div>
        )}
        {msgs.length === 0 && (
          <p className="mx-auto mt-10 max-w-xs text-center text-[13.5px] leading-relaxed text-ink-soft">
            {!MESSAGERIE_ACTIVE ? t('Ce que vous vous envoyez reste ici.')
              : groupe ? t('Le groupe est prêt. Dis bonjour, ou lancez un appel.') : t('Dis bonjour à {name}.', { name: conv.titre })}
          </p>
        )}
        {msgs.map((msg, i) => {
          const j = jour(msg.created_at);
          const sep = j !== jourPrec;
          jourPrec = j;
          const prec = msgs[i - 1];
          const proch = msgs[i + 1];
          const memeQue = (a?: Message) => !!a && a.auteur === msg.auteur && a.type !== 'systeme' && a.type !== 'appel'
            && Math.abs(Date.parse(a.created_at) - Date.parse(msg.created_at)) < 5 * 60000 && jour(a.created_at) === j;
          return (
            <React.Fragment key={msg.id}>
              {sep && <p className="my-3 text-center text-[12px] font-medium text-ink-faint first-letter:uppercase">{j}</p>}
              {msg.type === 'appel' || msg.type === 'systeme'
                ? <LigneSysteme m={msg} membres={conv.membres} moi={moi} />
                : (
                  <Bulle m={msg} moi={msg.auteur === moi} moiId={moi} membres={conv.membres} peutReagir={!conv.lecture_seule} groupe={groupe} auteur={msg.auteur ? parId[msg.auteur] : undefined}
                    debutGroupe={sep || !memeQue(prec)} finGroupe={!memeQue(proch)} vu={!!vuPar && msg.id === monDernier?.id}
                    onSupprimer={() => supprimer(msg)} onSignaler={() => signaler(msg)} onReessayer={() => void envoyer(msg.texte, msg.id)} />
                )}
            </React.Fragment>
          );
        })}
      </div>

      {conv.lecture_seule ? (
        <p className="border-t border-line bg-[#fbfaf7] px-4 py-3 text-center text-[13px] text-ink-soft">{t(conv.lecture_seule)}</p>
      ) : (
        <Composer conversation={id} compact={compact} onEnvoye={ajouterMessage}
          onTexte={(v) => void envoyer(v)} onTape={() => tempsReel.envoyer({ type: 'tape', conversation: id })} />
      )}

      <ModalShell open={renom} onClose={() => setRenom(false)} title={t('Renommer le groupe')} labelId={nomId} onSubmit={enregistrerNom}>
        <input value={nom} onChange={(e) => setNom(e.target.value.slice(0, 80))} aria-label={t('Nom du groupe')} placeholder={t('Nom du groupe')}
          className="h-11 w-full rounded-xl border border-line bg-white px-3 text-[14px] focus:border-brand focus:outline-none" />
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => setRenom(false)} className="fd-btn-ghost min-h-10">{t('Annuler')}</button>
          <button type="submit" className="fd-btn-primary min-h-10">{t('Enregistrer')}</button>
        </div>
      </ModalShell>
      <ChoixContacts open={ajout} onClose={() => setAjout(false)} titre={t('Ajouter au groupe')} action={t('Ajouter')}
        exclure={conv.membres.map((x) => x.id)} max={Math.max(0, 6 - conv.membres.length)}
        onValider={async (noms) => {
          try {
            const c = await messagerieApi.ajouter(id, noms);
            setConv(c); onConversation(c); setAjout(false);
          } catch (e) { toast.error(raisonRefus(e, t('Ajout impossible pour le moment.'))); }
        }} />
    </div>
  );
};
