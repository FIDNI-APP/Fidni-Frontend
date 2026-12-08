/**
 * Textes de l'interface. Le site est en français seulement : l'interface en arabe (15/10/2026) a été retirée le
 * 09/12/2026, inutilisée et lourde à construire. `t` reste comme simple mise en forme :
 * `t('{n} questions', { n })` remplace {n} par sa valeur.
 */
export function t(fr: string, vars?: Record<string, string | number | null | undefined>): string {
  if (!vars) return fr;
  return fr.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined || vars[k] === null ? m : String(vars[k])));
}

/** Locale des dates et nombres (toLocaleDateString…). */
export const dateLocale = () => 'fr-FR';
