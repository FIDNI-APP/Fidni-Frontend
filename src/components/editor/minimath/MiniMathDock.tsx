/**
 * Le panneau MiniMath (03/12/2026) : sur le côté de la page d'écriture, il reste ouvert pendant qu'on écrit
 * (pas de fenêtre qui cache la feuille). Fermé, un onglet vert « √x MiniMath » reste collé au bord de l'écran :
 * un clic le rouvre. Ouvert d'office la première fois sur un grand écran ; le choix est retenu.
 *
 * `placement` : « page » = panneau fixe à droite de l'écran (assistant « Ajouter un contenu ») ; « inline » = une
 * colonne dans une mise en page plein écran (éditeur de documents) ; « panneau » = un onglet du panneau de droite de
 * l'éditeur de contenu (04/12/2026 : deux panneaux à droite écrasaient la feuille). Téléphone : en bas de l'écran.
 * Réservé à qui peut utiliser MiniMath (lib/features.ts › canUseMiniMath).
 */
import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useAuthOptional } from '@/contexts/AuthContext';
import { canUseMiniMath } from '@/lib/features';
import { miniMathDock, useMiniMathDock } from './dock';

/** Bas de la barre du haut (elle est collante, mais un bandeau peut s'afficher au-dessus) : le panneau commence dessous. */
function useTopBarBottom() {
  const [top, setTop] = useState(60);
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const bar = document.querySelector('header.fd-chrome');
        setTop(bar ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0);
      });
    };
    measure();
    window.addEventListener('scroll', measure, { passive: true, capture: true });
    window.addEventListener('resize', measure);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(document.body);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', measure, { capture: true }); window.removeEventListener('resize', measure); ro?.disconnect(); };
  }, []);
  return top;
}

const MiniMathEditor = lazy(() => import('./MiniMathDialog').then((m) => ({ default: m.MiniMathEditor })));

/** Le panneau est-il affiché et ouvert (pour laisser la place à côté, sur grand écran) ? */
export function useMiniMathDockOpen() {
  const allowed = canUseMiniMath(useAuthOptional()?.user);
  const s = useMiniMathDock();
  return allowed && s.open && s.mounted.length > 0;
}

export const MiniMathDock: React.FC<{ placement?: 'page' | 'inline' | 'panneau' }> = ({ placement = 'page' }) => {
  const allowed = canUseMiniMath(useAuthOptional()?.user);
  const [id, setId] = useState<number | null>(null);
  useEffect(() => {
    if (!allowed) return undefined;
    const mine = miniMathDock.mount();
    setId(mine);
    return () => miniMathDock.unmount(mine);
  }, [allowed]);
  const s = useMiniMathDock();
  const top = useTopBarBottom();
  if (!allowed || id === null || s.mounted[s.mounted.length - 1] !== id) return null;

  const req = s.request;
  const close = () => {
    miniMathDock.setOpen(false);
    const ed = (req?.target ?? s.target)?.editor;
    if (ed && !ed.isDestroyed) ed.commands.focus();
  };

  if (!s.open) {
    if (placement === 'panneau') return null; // l'onglet du panneau de droite le rouvre
    return (
      <button type="button" onClick={() => miniMathDock.setOpen(true)} title="Ouvrir MiniMath : écrire une formule en grand"
        className={`mm-tab fixed z-[45] inline-flex items-center gap-2 bg-brand font-semibold text-white shadow-[0_8px_24px_-8px_rgba(20,18,16,.45)] transition-colors hover:bg-brand-hover
          bottom-[calc(var(--fd-tabbar-h,0px)+84px)] end-3 rounded-full px-3.5 py-2.5 text-[13.5px]
          md:bottom-auto md:top-[55%] md:end-0 md:rounded-e-none md:rounded-s-xl md:px-3 md:py-3`}>
        <span aria-hidden className="inline-flex h-6 w-7 items-center justify-center rounded-md bg-white/20 font-serif text-[12px] italic">√x</span>
        MiniMath
      </button>
    );
  }

  const panel = (
    <Suspense fallback={<div className="p-4 text-[13px] text-ink-faint">Chargement de MiniMath…</div>}>
      <MiniMathEditor key={s.seq} docked
        initial={req ? { latex: req.latex, display: req.display } : undefined}
        mode={req?.pos !== undefined ? 'edit' : 'insert'}
        noTarget={!s.target || s.target.editor.isDestroyed}
        onSubmit={(v) => miniMathDock.insert(v)}
        onCancelEdit={() => miniMathDock.clearRequest()}
        onClose={close} />
    </Suspense>
  );

  const base = 'mm-dialog mm-dock flex flex-col bg-surface text-ink';
  if (placement === 'panneau') return <div className={`${base} min-h-0 flex-1`}>{panel}</div>;
  if (placement === 'inline') {
    return (
      <aside aria-label="MiniMath" className={`${base} max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-[60] max-md:max-h-[72vh] max-md:rounded-t-2xl max-md:border-t max-md:shadow-[0_-12px_32px_-12px_rgba(20,18,16,.35)]
        md:w-[360px] md:shrink-0 md:border-s md:border-line`}>
        {panel}
      </aside>
    );
  }
  return (
    <aside aria-label="MiniMath" style={{ '--mm-top': `${top}px` } as React.CSSProperties} className={`${base} fixed z-[45] border-line
      inset-x-0 bottom-[var(--fd-tabbar-h,0px)] max-h-[72vh] rounded-t-2xl border-t shadow-[0_-12px_32px_-12px_rgba(20,18,16,.35)]
      md:inset-x-auto md:end-0 md:top-[var(--mm-top)] md:bottom-0 md:max-h-none md:w-[360px] md:rounded-none md:border-s md:border-t-0 md:shadow-[-12px_0_32px_-20px_rgba(20,18,16,.35)]`}>
      {panel}
    </aside>
  );
};

export default MiniMathDock;
