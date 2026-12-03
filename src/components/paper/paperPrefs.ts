/**
 * Réglages de la feuille retenus d'une feuille à l'autre (propres à ce navigateur, par compte) : établissement,
 * enseignant, options, et la mise en page (modèle d'en-tête, bordure ; 03/12/2026). Partagés par l'aperçu PDF
 * (PaperExport) et l'écriture sur la feuille (assistant « Ajouter un contenu ») : ce qu'on choisit dans l'un se
 * retrouve dans l'autre.
 */
import { useCallback, useEffect, useState } from 'react';
import { isBord, isEntete, type BordModele, type EnteteModele } from './sheetLayouts';

export const PREFS_KEY = 'fidni:paper-prefs';

export function loadPaperPrefs<T extends object>(userKey: string): Partial<T> {
  try {
    const all = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return all && typeof all === 'object' && all[userKey] && typeof all[userKey] === 'object' ? all[userKey] : {};
  } catch {
    return {};
  }
}

/** Enregistre `prefs` (seulement les clés `keep`) ; les autres réglages déjà retenus restent. */
export function savePaperPrefs(userKey: string, prefs: Record<string, unknown>, keep: string[]) {
  try {
    const all = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {};
    const kept = Object.fromEntries(Object.entries(prefs).filter(([k]) => keep.includes(k)));
    const others = Object.fromEntries(Object.entries(all[userKey] || {}).filter(([k]) => !keep.includes(k)));
    all[userKey] = { ...others, ...kept };
    localStorage.setItem(PREFS_KEY, JSON.stringify(all));
    window.dispatchEvent(new CustomEvent('fidni:paper-prefs'));
  } catch { /* stockage indisponible : les réglages valent pour cette page seulement */ }
}

export interface SheetLayoutPrefs {
  entete: EnteteModele;
  bord: BordModele;
  school: string;
  teacher: string;
}

const LAYOUT_KEYS = ['entete', 'bord'];

/** La mise en page retenue (en-tête, bordure) et l'établissement / l'enseignant de la feuille PDF. */
export function useSheetLayoutPrefs(userKey: string) {
  const read = useCallback((): SheetLayoutPrefs => {
    const p = loadPaperPrefs<Record<string, unknown>>(userKey);
    return {
      entete: isEntete(p.entete) ? p.entete : 'fidni',
      bord: isBord(p.bord) ? p.bord : 'aucun',
      school: typeof p.school === 'string' ? p.school : '',
      teacher: typeof p.teacher === 'string' ? p.teacher : '',
    };
  }, [userKey]);
  const [prefs, setPrefs] = useState(read);
  useEffect(() => {
    setPrefs(read());
    const onChange = () => setPrefs(read());
    window.addEventListener('fidni:paper-prefs', onChange);
    window.addEventListener('storage', onChange);
    return () => { window.removeEventListener('fidni:paper-prefs', onChange); window.removeEventListener('storage', onChange); };
  }, [read]);
  const setLayout = useCallback((patch: Partial<Pick<SheetLayoutPrefs, 'entete' | 'bord'>>) => {
    const next = { ...read(), ...patch };
    savePaperPrefs(userKey, next as unknown as Record<string, unknown>, LAYOUT_KEYS);
    setPrefs(next);
  }, [read, userKey]);
  return { ...prefs, setLayout };
}
