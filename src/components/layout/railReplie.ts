/**
 * Une page peut demander le menu de gauche replié tant qu'elle est ouverte (04/12/2026 : l'éditeur de contenu, pour
 * que la feuille et son panneau aient la place). La préférence enregistrée de l'élève n'est pas modifiée ; un clic
 * sur le bouton du menu le rouvre quand même.
 */
import { useEffect, useSyncExternalStore } from 'react';

let demande = false;
const ecouteurs = new Set<() => void>();
const changer = (v: boolean) => { demande = v; ecouteurs.forEach((f) => f()); };

export const railReplie = {
  lever: () => changer(false),
  useDemande: () => useSyncExternalStore((f) => { ecouteurs.add(f); return () => { ecouteurs.delete(f); }; }, () => demande, () => false),
};

/** À appeler dans la page : menu replié tant que `actif`. */
export function useRailReplie(actif: boolean) {
  useEffect(() => {
    if (!actif) return undefined;
    changer(true);
    return () => changer(false);
  }, [actif]);
}
