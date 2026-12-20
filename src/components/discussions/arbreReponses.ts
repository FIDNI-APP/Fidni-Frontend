// Réponses en arbre, communes aux commentaires d'un contenu et aux discussions du forum (20/12/2026).
import { useEffect, useState } from 'react';
import type { DiscussionReply } from '@/lib/api/discussionsApi';

export const PROFONDEUR = 3;   // retraits au plus (2 sur téléphone) : plus loin, même retrait avec « à @x »
export const PROFONDEUR_TELEPHONE = 2;

/** Réponse visée → ses réponses (null : réponses au message lui-même). */
export function arbre(replies: DiscussionReply[]): Map<number | null, DiscussionReply[]> {
  const ids = new Set(replies.map((r) => r.id));
  const m = new Map<number | null, DiscussionReply[]>();
  for (const r of replies) {
    // Réponse visée supprimée ou pas encore validée (invisible ici) : la réponse remonte au premier niveau.
    const parent = r.reply_to && ids.has(r.reply_to.id) ? r.reply_to.id : null;
    m.set(parent, [...(m.get(parent) ?? []), r]);
  }
  return m;
}

/** Une réponse et toutes celles qui la suivent dans l'arbre. */
export const descendance = (m: Map<number | null, DiscussionReply[]>, id: number): number =>
  (m.get(id) ?? []).reduce((n, r) => n + 1 + descendance(m, r.id), 0);

/** Téléphone : deux retraits au plus, sinon les boutons d'une réponse passent sur deux lignes. */
export function useProfondeur(): number {
  const [profondeur, setProfondeur] = useState(PROFONDEUR);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const suivre = () => setProfondeur(mq.matches ? PROFONDEUR_TELEPHONE : PROFONDEUR);
    suivre();
    mq.addEventListener('change', suivre);
    return () => mq.removeEventListener('change', suivre);
  }, []);
  return profondeur;
}
