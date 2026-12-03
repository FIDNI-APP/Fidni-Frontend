/**
 * Le panneau MiniMath (03/12/2026, Natsu : « plus visible, une mini-interface qui s'ouvre et se referme facilement,
 * bien visible du premier coup d'œil ») : un état partagé par la page d'écriture et ses champs.
 *
 * - Les champs (CompactTipTapEditor, WordEditor) se déclarent « cible » quand on clique dedans : la formule va là
 *   où était le curseur.
 * - Une page qui affiche le panneau le « monte » ; sans panneau monté, MiniMath reste la fenêtre d'avant.
 * - Une formule ouverte avec le bouton MiniMath (ou reprise d'une équation) arrive dans le panneau en mode
 *   « Mettre à jour », à sa position.
 */
import { useSyncExternalStore } from 'react';
import type { Editor } from '@tiptap/core';
import type { MiniMathRequest } from '../word/commands';

export interface DockTarget { editor: Editor; atEnd?: () => boolean }
export interface DockValue { latex: string; display: boolean }

interface State {
  /** Panneaux montés (le dernier monté s'affiche : plein écran par-dessus la page). */
  mounted: number[];
  open: boolean;
  target: DockTarget | null;
  /** Formule chargée dans le panneau (modification si `pos`), et à quel champ elle appartient. */
  request: (MiniMathRequest & { target: DockTarget | null }) | null;
  /** Change à chaque formule chargée : le champ du panneau repart de sa valeur. */
  seq: number;
}

const OPEN_KEY = 'fidni:minimath-panneau';
const initiallyOpen = () => {
  try {
    const v = localStorage.getItem(OPEN_KEY);
    if (v === '1' || v === '0') return v === '1';
  } catch { /* stockage indisponible */ }
  // Première visite : ouvert sur un grand écran, pour qu'on le voie tout de suite.
  return typeof window !== 'undefined' && window.innerWidth >= 1280;
};

let state: State = { mounted: [], open: initiallyOpen(), target: null, request: null, seq: 0 };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

let nextId = 1;
export const miniMathDock = {
  get: () => state,
  isMounted: () => state.mounted.length > 0,
  mount: () => { const id = nextId++; set({ mounted: [...state.mounted, id] }); return id; },
  unmount: (id: number) => set({ mounted: state.mounted.filter((x) => x !== id) }),
  setTarget: (target: DockTarget) => { if (state.target?.editor !== target.editor) set({ target }); },
  forget: (editor: Editor) => {
    if (state.target?.editor === editor) set({ target: null });
    if (state.request?.target?.editor === editor) set({ request: null });
  },
  setOpen: (open: boolean) => {
    try { localStorage.setItem(OPEN_KEY, open ? '1' : '0'); } catch { /* rien */ }
    set({ open });
  },
  /** Ouvre le panneau avec une formule (vide = nouvelle formule au curseur). */
  load: (req: MiniMathRequest, target: DockTarget | null) => {
    if (target) miniMathDock.setTarget(target);
    try { localStorage.setItem(OPEN_KEY, '1'); } catch { /* rien */ }
    set({ open: true, request: { ...req, target: target ?? state.target }, seq: state.seq + 1 });
  },
  /** Le panneau revient à « nouvelle formule » (après une mise à jour). */
  clearRequest: () => set({ request: null, seq: state.seq + 1 }),
  /**
   * Pose la formule : à sa place si elle venait du texte (numéro \tag gardé), sinon au curseur du dernier champ
   * cliqué. Renvoie false s'il n'y a nulle part où la mettre.
   */
  insert: ({ latex, display }: DockValue): boolean => {
    const req = state.request;
    const target = req?.target ?? state.target;
    const editor = target?.editor;
    if (!editor || editor.isDestroyed) return false;
    const node = req?.pos !== undefined ? editor.state.doc.nodeAt(req.pos) : null;
    if (req?.pos !== undefined && node?.type.name === 'math') {
      const tag = String(node.attrs.latex).match(/\s*\\tag\{([^{}]*)\}\s*$/);
      editor.chain().focus().updateMathAt(req.pos, { latex: tag && display ? `${latex} \\tag{${tag[1]}}` : latex, display }).run();
      set({ request: null, seq: state.seq + 1 });
    } else {
      editor.chain().focus(target?.atEnd?.() ? 'end' : undefined).insertMath(latex, display).run();
      if (req) set({ request: null, seq: state.seq + 1 });
    }
    return true;
  },
};

export function useMiniMathDock() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

/** Une seule valeur dérivée (booléen…) : le composant ne se redessine que si elle change. */
export function useMiniMathDockSelect<T>(select: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => select(state), () => select(state));
}
