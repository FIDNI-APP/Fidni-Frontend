/**
 * Zone d'écriture du chat (04/12/2026) : le texte (formules entre $ $), et le bouton « + » pour le reste :
 * photo d'un brouillon, formule (MiniMath), contenu du site, défi, résultat, réviser ensemble. Le micro enregistre
 * une note vocale (2 minutes au plus) quand le champ est vide.
 */
import React, { Suspense, lazy, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  BookOpen, Camera, Loader2, Mic, Plus, SendHorizontal, Sigma, Swords, Timer, Trash2, Trophy,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { FloatingPanel } from '@/components/ui/FloatingPanel';
import { ModalShell } from '@/components/enregistrements/ModalShell';
import { messagerieApi, raisonRefus, type Message, type Minuteur, type Resultat } from '@/lib/api/messagerieApi';
import { ChoixPartage } from './ChoixPartage';
import { t } from '@/i18n';

const MiniMathDialog = lazy(() => import('@/components/editor/minimath/MiniMathDialog'));

const VOCAL_MAX = 120;

function formatAudio(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const f of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported?.(f)) return f;
  }
  return '';
}

/** Enregistreur de note vocale : démarrer, temps écoulé, arrêter (envoyer) ou annuler. */
function useNoteVocale(onFini: (b: Blob, duree: number) => void) {
  const [enCours, setEnCours] = useState(false);
  const [secondes, setSecondes] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const morceaux = useRef<Blob[]>([]);
  const debut = useRef(0);
  const annule = useRef(false);
  const flux = useRef<MediaStream | null>(null);
  const finiRef = useRef(onFini);
  finiRef.current = onFini;

  useEffect(() => {
    if (!enCours) return undefined;
    const i = window.setInterval(() => {
      const s = (Date.now() - debut.current) / 1000;
      setSecondes(s);
      if (s >= VOCAL_MAX) rec.current?.stop();
    }, 250);
    return () => window.clearInterval(i);
  }, [enCours]);
  useEffect(() => () => { flux.current?.getTracks().forEach((x) => x.stop()); }, []);

  const demarrer = async () => {
    const format = formatAudio();
    if (!format || !navigator.mediaDevices?.getUserMedia) { toast.error(t('Ton navigateur ne permet pas les notes vocales.')); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      flux.current = s;
      const r = new MediaRecorder(s, { mimeType: format, audioBitsPerSecond: 32000 });
      morceaux.current = [];
      annule.current = false;
      r.ondataavailable = (e) => { if (e.data.size) morceaux.current.push(e.data); };
      r.onstop = () => {
        s.getTracks().forEach((x) => x.stop());
        setEnCours(false);
        const duree = Math.min(VOCAL_MAX, (Date.now() - debut.current) / 1000);
        if (!annule.current && duree >= 1) finiRef.current(new Blob(morceaux.current, { type: format.split(';')[0] }), duree);
      };
      rec.current = r;
      debut.current = Date.now();
      setSecondes(0);
      r.start(500);
      setEnCours(true);
    } catch {
      toast.error(t('Micro indisponible : autorise-le dans ton navigateur.'));
    }
  };
  const arreter = () => rec.current?.state === 'recording' && rec.current.stop();
  const annuler = () => { annule.current = true; arreter(); };
  return { enCours, secondes, demarrer, arreter, annuler };
}

/** Choisir un défi : défi du jour, ou le quiz d'un chapitre de son niveau. */
const ChoixDefi: React.FC<{ open: boolean; onClose: () => void; conversation: number; onEnvoye: (m: Message) => void }> = ({ open, onClose, conversation, onEnvoye }) => {
  const id = useId();
  const [quiz, setQuiz] = useState<{ id: number; nom: string; niveau: number }[] | null>(null);
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => {
    if (!open) return;
    setQuiz(null);
    messagerieApi.mesResultats().then((r) => setQuiz(r.quiz)).catch(() => setQuiz([]));
  }, [open]);
  const lancer = async (p: Parameters<typeof messagerieApi.defi>[1]) => {
    if (envoi) return;
    setEnvoi(true);
    try { onEnvoye(await messagerieApi.defi(conversation, p)); onClose(); } catch (e) { toast.error(raisonRefus(e, t('Défi impossible pour le moment.'))); } finally { setEnvoi(false); }
  };
  const ligne = 'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-start text-[14px] font-medium text-ink hover:bg-[#f7f6f3] disabled:opacity-50';
  return (
    <ModalShell open={open} onClose={onClose} title={t('Lancer un défi')} labelId={id} subtitle={t('Chacun le fait de son côté. Les résultats s’affichent ici.')}>
      <button type="button" disabled={envoi} onClick={() => void lancer({ genre: 'jour' })} className={`${ligne} border border-line`}>
        <Swords className="h-4 w-4 text-gold" aria-hidden /> <span className="flex-1">{t('Le défi du jour')}</span>
      </button>
      <p className="mb-1.5 mt-4 text-[12.5px] font-semibold text-ink-soft">{t('Un quiz par chapitre')}</p>
      <div className="max-h-[40vh] overflow-y-auto rounded-xl border border-line">
        {quiz === null ? <p className="flex justify-center py-6"><Loader2 className="h-4 w-4 animate-spin text-ink-faint" /></p>
          : quiz.length === 0 ? <p className="px-3 py-5 text-center text-[13px] text-ink-soft">{t('Pas de quiz pour ton niveau.')}</p>
            : quiz.map((q) => (
              <button key={q.id} type="button" disabled={envoi} onClick={() => void lancer({ genre: 'quiz', chapitre: q.id, niveau: q.niveau })} className={ligne}>
                <BookOpen className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden /> <span className="min-w-0 flex-1 truncate">{q.nom}</span>
              </button>
            ))}
      </div>
    </ModalShell>
  );
};

/** Partager un de ses résultats, choisi dans la liste (jamais une note sans son choix). */
const ChoixResultat: React.FC<{ open: boolean; onClose: () => void; conversation: number; onEnvoye: (m: Message) => void }> = ({ open, onClose, conversation, onEnvoye }) => {
  const id = useId();
  const [liste, setListe] = useState<Resultat[] | null>(null);
  useEffect(() => {
    if (!open) return;
    setListe(null);
    messagerieApi.mesResultats().then((r) => setListe(r.results)).catch(() => setListe([]));
  }, [open]);
  const libelle = (r: Resultat) => (r.genre === 'defi' ? t('Défi du jour trouvé')
    : r.genre === 'serie' ? t('{n} défis d’affilée', { n: r.jours ?? 0 })
      : `${r.chapitre} · ${r.score}/${r.max}`);
  const envoyer = async (r: Resultat) => {
    try { onEnvoye(await messagerieApi.partagerResultat(conversation, r)); onClose(); } catch (e) { toast.error(raisonRefus(e, t('Envoi impossible pour le moment.'))); }
  };
  return (
    <ModalShell open={open} onClose={onClose} title={t('Partager un résultat')} labelId={id} subtitle={t('Seulement celui que tu choisis.')}>
      <div className="max-h-[50vh] overflow-y-auto rounded-xl border border-line">
        {liste === null ? <p className="flex justify-center py-6"><Loader2 className="h-4 w-4 animate-spin text-ink-faint" /></p>
          : liste.length === 0 ? <p className="px-3 py-6 text-center text-[13px] text-ink-soft">{t('Fais un quiz ou le défi du jour : ton résultat pourra être partagé ici.')}</p>
            : liste.map((r) => (
              <button key={`${r.genre}-${r.id}`} type="button" onClick={() => void envoyer(r)}
                className="flex min-h-11 w-full items-center gap-3 px-3 text-start text-[14px] text-ink hover:bg-[#f7f6f3]">
                <Trophy className="h-4 w-4 shrink-0 text-gold" aria-hidden />
                <span className="fd-nums min-w-0 flex-1 truncate">{libelle(r)}</span>
                {r.genre === 'quiz' && r.type === 'approfondissement' && <span className="text-[11.5px] text-ink-faint">{t('approfondissement')}</span>}
              </button>
            ))}
      </div>
    </ModalShell>
  );
};

export const Composer: React.FC<{
  conversation: number;
  minuteur: Minuteur | null;
  onTexte: (texte: string) => void;
  onEnvoye: (m: Message) => void;
  onTape: () => void;
  /** Minuteur lancé : la conversation est relue (sans attendre le temps réel). */
  onMinuteur?: () => void;
  /** Panneau étroit : menu « + » ouvert vers le haut, champ plus bas. */
  compact?: boolean;
}> = ({ conversation, minuteur, onTexte, onEnvoye, onTape, onMinuteur, compact = false }) => {
  const [texte, setTexte] = useState('');
  const [menu, setMenu] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [dialogue, setDialogue] = useState<'partage' | 'defi' | 'resultat' | 'formule' | null>(null);
  const champ = useRef<HTMLTextAreaElement>(null);
  const plus = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLInputElement>(null);
  const dernierTape = useRef(0);

  const envoyerFichier = async (genre: 'image' | 'vocal', f: Blob, duree?: number) => {
    setEnvoi(true);
    try {
      onEnvoye(await messagerieApi.fichier(conversation, genre, f, { duree, nom: f instanceof File ? f.name : undefined }));
    } catch (e) { toast.error(raisonRefus(e, genre === 'image' ? t('Photo non envoyée.') : t('Note vocale non envoyée.'))); } finally { setEnvoi(false); }
  };
  const vocal = useNoteVocale((b, d) => void envoyerFichier('vocal', b, d));

  useLayoutEffect(() => {
    const c = champ.current;
    if (!c) return;
    c.style.height = 'auto';
    c.style.height = `${Math.min(c.scrollHeight, 150)}px`;
  }, [texte]);

  const soumettre = () => {
    const v = texte.trim();
    if (!v) return;
    setTexte('');
    onTexte(v);
    champ.current?.focus();
  };
  const changer = (v: string) => {
    setTexte(v.slice(0, 2000));
    if (v && Date.now() - dernierTape.current > 3000) { dernierTape.current = Date.now(); onTape(); }
  };
  const insererFormule = (latex: string, display: boolean) => {
    const c = champ.current;
    const f = display ? `$$${latex}$$` : `$${latex}$`;
    const a = c?.selectionStart ?? texte.length;
    const b = c?.selectionEnd ?? texte.length;
    const v = `${texte.slice(0, a)}${f}${texte.slice(b)}`;
    setTexte(v.slice(0, 2000));
    requestAnimationFrame(() => { c?.focus(); c?.setSelectionRange(a + f.length, a + f.length); });
  };
  const reviser = async () => {
    try {
      await messagerieApi.minuteur(conversation, 'lancer', 25, 5);
      onMinuteur?.();
    } catch (e) { toast.error(raisonRefus(e, t('Action impossible pour le moment.'))); }
  };

  const choisir = (f: () => void) => () => { setMenu(false); f(); };
  const item = 'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-start text-[14px] font-medium text-ink hover:bg-[#f7f6f3]';
  const rond = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors';

  if (vocal.enCours) {
    return (
      <div className="flex items-center gap-2 border-t border-line px-3 py-2.5">
        <button type="button" onClick={vocal.annuler} aria-label={t('Annuler la note vocale')} className={`${rond} text-ink-soft hover:bg-[#f2f1ee] hover:text-[#a23b34]`}>
          <Trash2 className="h-5 w-5" />
        </button>
        <span className="flex min-h-11 flex-1 items-center gap-2.5 rounded-2xl border border-line bg-paper px-3.5">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#a23b34]" aria-hidden />
          <span className="fd-nums text-[14px] font-semibold text-ink">{Math.floor(vocal.secondes / 60)}:{String(Math.floor(vocal.secondes % 60)).padStart(2, '0')}</span>
          <span className="truncate text-[12.5px] text-ink-faint">{t('2 minutes au plus')}</span>
        </span>
        <button type="button" onClick={vocal.arreter} aria-label={t('Envoyer la note vocale')} className={`${rond} bg-brand text-white hover:bg-brand-hover`}>
          <SendHorizontal className="h-5 w-5 rtl:rotate-180" />
        </button>
      </div>
    );
  }

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); soumettre(); }} className={`flex items-end gap-1.5 border-t border-line ${compact ? 'px-2 py-2' : 'px-3 py-2.5 sm:px-4'}`}>
        <div ref={plus}>
          <button type="button" onClick={() => setMenu((v) => !v)} aria-label={t('Ajouter')} aria-haspopup="menu" aria-expanded={menu} title={t('Photo, formule, contenu, défi…')}
            className={`${rond} border border-line bg-white text-ink-soft hover:border-ink/30 hover:text-ink ${menu ? 'border-brand text-brand' : ''}`}>
            {envoi ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className={`h-5 w-5 transition-transform ${menu ? 'rotate-45' : ''}`} />}
          </button>
          <FloatingPanel anchorRef={plus} open={menu} onClose={() => setMenu(false)} placement="top-start" offset={8} role="menu"
            className="w-[270px] rounded-2xl border border-line bg-white p-1.5 shadow-[0_14px_40px_rgba(20,18,16,.16)]">
            <button type="button" role="menuitem" onClick={choisir(() => photo.current?.click())} className={item}><Camera className="h-[18px] w-[18px] text-ink-soft" /> {t('Photo de mon brouillon')}</button>
            <button type="button" role="menuitem" onClick={choisir(() => setDialogue('formule'))} className={item}><Sigma className="h-[18px] w-[18px] text-ink-soft" /> {t('Formule')}</button>
            <button type="button" role="menuitem" onClick={choisir(() => setDialogue('partage'))} className={item}><BookOpen className="h-[18px] w-[18px] text-ink-soft" /> {t('Leçon, exercice, théorème…')}</button>
            <div className="my-1 border-t border-line" />
            <button type="button" role="menuitem" onClick={choisir(() => setDialogue('defi'))} className={item}><Swords className="h-[18px] w-[18px] text-gold" /> {t('Lancer un défi')}</button>
            <button type="button" role="menuitem" onClick={choisir(() => setDialogue('resultat'))} className={item}><Trophy className="h-[18px] w-[18px] text-gold" /> {t('Partager un résultat')}</button>
            {!minuteur && (
              <button type="button" role="menuitem" onClick={choisir(() => void reviser())} className={item}><Timer className="h-[18px] w-[18px] text-brand" /> {t('Réviser ensemble (25 min)')}</button>
            )}
          </FloatingPanel>
        </div>
        <input ref={photo} type="file" accept="image/*" hidden onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void envoyerFichier('image', f);
        }} />
        <textarea ref={champ} value={texte} onChange={(e) => changer(e.target.value)} rows={1}
          onKeyDown={(e) => {
            // Entrée envoie (Maj+Entrée : nouvelle ligne) ; sur téléphone, Entrée fait une nouvelle ligne.
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !window.matchMedia('(pointer: coarse)').matches) {
              e.preventDefault(); soumettre();
            }
          }}
          placeholder={t('Écris un message…')} title={t('Formules entre $ $, par exemple $x^2$')} aria-label={t('Message')} dir="auto"
          className="max-h-[150px] min-h-11 min-w-0 flex-1 resize-none rounded-2xl border border-line bg-paper px-3.5 py-2.5 text-[14.5px] leading-snug focus:border-brand focus:bg-white focus:outline-none" />
        {texte.trim() ? (
          <button type="submit" aria-label={t('Envoyer')} className={`${rond} bg-brand text-white hover:bg-brand-hover`}>
            <SendHorizontal className="h-5 w-5 rtl:rotate-180" />
          </button>
        ) : (
          <button type="button" onClick={() => void vocal.demarrer()} disabled={envoi} aria-label={t('Note vocale')} title={t('Note vocale (2 min au plus)')}
            className={`${rond} border border-line bg-white text-ink-soft hover:border-ink/30 hover:text-ink disabled:opacity-50`}>
            <Mic className="h-5 w-5" />
          </button>
        )}
      </form>

      <ChoixPartage open={dialogue === 'partage'} onClose={() => setDialogue(null)}
        onChoisir={async (p) => {
          try { onEnvoye(await messagerieApi.partager(conversation, p)); setDialogue(null); } catch (e) { toast.error(raisonRefus(e, t('Envoi impossible pour le moment.'))); }
        }} />
      <ChoixDefi open={dialogue === 'defi'} onClose={() => setDialogue(null)} conversation={conversation} onEnvoye={onEnvoye} />
      <ChoixResultat open={dialogue === 'resultat'} onClose={() => setDialogue(null)} conversation={conversation} onEnvoye={onEnvoye} />
      {dialogue === 'formule' && (
        <Suspense fallback={null}>
          <MiniMathDialog mode="insert" onClose={() => setDialogue(null)} onSubmit={({ latex, display }) => { insererFormule(latex, display); setDialogue(null); }} />
        </Suspense>
      )}
    </>
  );
};
