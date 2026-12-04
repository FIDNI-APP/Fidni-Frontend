/**
 * Le chat à droite (04/12/2026, Natsu : « chatter facilement depuis n'importe quelle page, sans cacher ni gêner ») :
 * un état partagé par le rail, le panneau, la barre du téléphone et les boutons « Envoyer à un ami ».
 *
 * - Rail : une colonne fine d'avatars sur le bord droit (ordinateur), qu'on peut replier en un onglet.
 * - Panneau : 360 px à côté du rail ; sur grand écran il POUSSE la page au lieu de la couvrir.
 * - Téléphone : plein écran, ouvert depuis l'onglet « Messages » de la barre du bas.
 */
import { useSyncExternalStore } from 'react';

interface State {
  ouvert: boolean;
  /** Conversation affichée ; null = la liste. */
  conversation: number | null;
  /** Rail replié en un petit onglet (choix retenu). */
  replie: boolean;
}

const REPLIE_KEY = 'fidni:chat-replie';
const lireReplie = () => {
  try { return localStorage.getItem(REPLIE_KEY) === '1'; } catch { return false; }
};

let state: State = { ouvert: false, conversation: null, replie: lireReplie() };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const chatDock = {
  get: () => state,
  /** Ouvre le panneau sur une conversation, ou sur la liste. */
  ouvrir: (conversation: number | null = null) => set({ ouvert: true, conversation, replie: false }),
  liste: () => set({ conversation: null }),
  fermer: () => set({ ouvert: false }),
  basculer: () => set({ ouvert: !state.ouvert }),
  replier: (replie: boolean) => {
    try { localStorage.setItem(REPLIE_KEY, replie ? '1' : '0'); } catch { /* rien */ }
    set({ replie, ouvert: replie ? false : state.ouvert });
  },
};

export function useChatDock() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

/** Largeurs (px) : le rail, et le panneau ouvert. */
export const RAIL_W = 60;
export const PANNEAU_W = 360;
