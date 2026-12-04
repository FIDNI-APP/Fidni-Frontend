/**
 * « Plein écran » d'un champ, dans l'éditeur de contenu (04/12/2026, Natsu : « quand je clique sur plein écran,
 * j'attends tout le document, pas la sous-question où j'étais ») : l'éditeur fournit ce contexte, et le bouton
 * « Plein écran » de chaque champ ouvre alors le document entier au lieu du seul champ.
 */
import { createContext, useContext } from 'react';

export const PleinEcranDocument = createContext<{ ouvrir: () => void; actif: boolean } | null>(null);
export const usePleinEcranDocument = () => useContext(PleinEcranDocument);
