/**
 * Mises en page de la feuille (03/12/2026, demande de Natsu : « plus de choix de mises en page, on garde l'en-tête
 * FIDNI, d'autres en-têtes, et sur les bords ») : un MODÈLE D'EN-TÊTE et une BORDURE DE PAGE, au choix du prof.
 *
 * Communs à la feuille PDF (PaperExport), à l'écriture sur la feuille (assistant « Ajouter un contenu ») et à
 * l'éditeur de documents. Le choix est retenu (paperPrefs) pour les prochaines feuilles.
 *
 *  - En-têtes : « Fidni » (le bandeau d'origine), « Tableau » (le cadre administratif des devoirs marocains :
 *    établissement | devoir | classe), « Sobre » (sans logo, une ligne fine).
 *  - Bordures : aucune, cadre, double cadre, marge de cahier (un filet vertical à gauche).
 */
import React from 'react';

export type EnteteModele = 'fidni' | 'tableau' | 'sobre';
export type BordModele = 'aucun' | 'cadre' | 'double' | 'marge';

export const ENTETES: { id: EnteteModele; label: string; hint: string }[] = [
  { id: 'fidni', label: 'Fidni', hint: 'Logo Fidni, titre au centre' },
  { id: 'tableau', label: 'Tableau', hint: 'Établissement, devoir et classe dans un cadre' },
  { id: 'sobre', label: 'Sobre', hint: 'Sans logo, une ligne fine' },
];

export const BORDS: { id: BordModele; label: string; hint: string }[] = [
  { id: 'aucun', label: 'Aucune', hint: 'Page sans bordure' },
  { id: 'cadre', label: 'Cadre', hint: 'Un cadre fin autour de la page' },
  { id: 'double', label: 'Double cadre', hint: 'Deux traits autour de la page' },
  { id: 'marge', label: 'Marge', hint: 'Un trait à gauche, comme une copie' },
];

export const isEntete = (v: unknown): v is EnteteModele => ENTETES.some((e) => e.id === v);
export const isBord = (v: unknown): v is BordModele => BORDS.some((b) => b.id === v);

/** Distance du cadre au bord de la feuille (mm). Les marges de la feuille font au moins 9 mm. */
export const CADRE_MM = 5.5;

/** Pied de page : au-dessus du cadre quand il y en a un. */
export const footBottomMm = (bottomMarginMm: number, bord: BordModele | undefined) => {
  const base = Math.max(4, bottomMarginMm / 2 - 2);
  return bord === 'cadre' || bord === 'double' ? Math.max(base, CADRE_MM + 1.6) : base;
};

/** La bordure d'une page : dessinée derrière le texte, dans la marge. `leftMm` : marge gauche du texte. */
export const PageBorder: React.FC<{ bord?: BordModele; leftMm: number }> = ({ bord, leftMm }) => {
  if (!bord || bord === 'aucun') return null;
  if (bord === 'marge') return <div aria-hidden className="fp-bord-marge" style={{ left: `${Math.max(5, leftMm - 4)}mm` }} />;
  return <div aria-hidden className={`fp-bord fp-bord-${bord}`} style={{ inset: `${CADRE_MM}mm` }} />;
};

export const PAGE_BORDER_CSS = `
  .fp-bord { position: absolute; pointer-events: none; z-index: 0; border: 0.7pt solid #1a1a1a; }
  .fp-bord-double { border: 2.2pt double #1a1a1a; }
  .fp-bord-marge { position: absolute; top: 0; bottom: 0; width: 0; pointer-events: none; z-index: 0;
    border-left: 0.8pt solid #c0892f; }
`;

// ─────────────────────────────── Vignettes (choix visuel)

/** Petite feuille dessinée : on voit le modèle avant de le choisir. */
const Thumb: React.FC<{ entete?: EnteteModele | 'aucun'; bord?: BordModele }> = ({ entete = 'fidni', bord = 'aucun' }) => {
  const ink = '#1a1a1a';
  const soft = '#cfcdc8';
  return (
    <svg viewBox="0 0 42 56" className="h-[56px] w-[42px]" aria-hidden>
      <rect x="0.5" y="0.5" width="41" height="55" rx="2" fill="#fff" stroke="#e1ddd5" />
      {(bord === 'cadre' || bord === 'double') && <rect x="3" y="3" width="36" height="50" fill="none" stroke={ink} strokeWidth={0.6} />}
      {bord === 'double' && <rect x="4.4" y="4.4" width="33.2" height="47.2" fill="none" stroke={ink} strokeWidth={0.5} />}
      {bord === 'marge' && <line x1="6" y1="0.5" x2="6" y2="55.5" stroke="#c0892f" strokeWidth={0.8} />}
      {entete === 'fidni' && (
        <>
          <rect x="7" y="7" width="4" height="4" rx="1" fill="#c0892f" />
          <rect x="12.5" y="8" width="7" height="1.6" rx=".8" fill={ink} />
          <rect x="27" y="8" width="8" height="1.6" rx=".8" fill="#1a7a4a" />
          <line x1="7" y1="12.8" x2="35" y2="12.8" stroke={ink} strokeWidth={0.7} />
          <rect x="13" y="16" width="16" height="2" rx="1" fill={ink} />
        </>
      )}
      {entete === 'tableau' && (
        <>
          <rect x="7" y="6.5" width="28" height="8" fill="none" stroke={ink} strokeWidth={0.6} />
          <line x1="16.3" y1="6.5" x2="16.3" y2="14.5" stroke={ink} strokeWidth={0.5} />
          <line x1="25.7" y1="6.5" x2="25.7" y2="14.5" stroke={ink} strokeWidth={0.5} />
          <rect x="8.5" y="8.5" width="6" height="1.2" rx=".6" fill={soft} />
          <rect x="8.5" y="11" width="5" height="1.2" rx=".6" fill={soft} />
          <rect x="17.8" y="9.6" width="6.5" height="1.8" rx=".9" fill={ink} />
          <rect x="27.2" y="8.5" width="6" height="1.2" rx=".6" fill={soft} />
          <rect x="27.2" y="11" width="5" height="1.2" rx=".6" fill={soft} />
          <rect x="13" y="17" width="16" height="2" rx="1" fill={ink} />
        </>
      )}
      {entete === 'sobre' && (
        <>
          <rect x="7" y="7" width="9" height="1.2" rx=".6" fill={soft} />
          <rect x="27" y="7" width="8" height="1.2" rx=".6" fill={soft} />
          <rect x="12" y="11" width="18" height="2.2" rx="1.1" fill={ink} />
          <line x1="17" y1="15.5" x2="25" y2="15.5" stroke={ink} strokeWidth={0.5} />
        </>
      )}
      {[22, 25.5, 29, 32.5, 36, 39.5, 43, 46.5].map((y, i) => (
        <rect key={y} x={i % 4 === 0 ? 7 : 9} y={y} width={i % 4 === 0 ? 20 : 24 - (i % 3) * 4} height="1.2" rx=".6" fill={soft} />
      ))}
    </svg>
  );
};

const Choice: React.FC<{ on: boolean; label: string; hint: string; onClick: () => void; children: React.ReactNode }> = ({ on, label, hint, onClick, children }) => (
  <button type="button" aria-pressed={on} title={hint} onMouseDown={(e) => e.preventDefault()} onClick={onClick}
    className={`flex w-[76px] shrink-0 flex-col items-center gap-1.5 rounded-xl border px-1.5 pb-1.5 pt-2 text-[12px] font-semibold transition-colors ${
      on ? 'border-brand bg-brand-soft text-brand-hover' : 'border-line bg-white text-ink-soft hover:border-ink/30 hover:text-ink'}`}>
    {children}
    <span className="leading-tight">{label}</span>
  </button>
);

/**
 * Le choix de la mise en page : deux rangées de vignettes (en-tête, bordure). `allowNone` ajoute « Sans en-tête »
 * (éditeur de documents, où l'en-tête est facultatif).
 */
export const LayoutPicker: React.FC<{
  entete: EnteteModele | 'aucun';
  bord: BordModele;
  onEntete: (e: EnteteModele | 'aucun') => void;
  onBord: (b: BordModele) => void;
  allowNone?: boolean;
  /** Texte des titres : « En-tête » / « Bordure de la page ». */
  labels?: { entete: string; bord: string; none: string; noneHint: string };
}> = ({ entete, bord, onEntete, onBord, allowNone, labels }) => {
  const L = labels ?? { entete: 'En-tête', bord: 'Bordure de la page', none: 'Aucun', noneHint: 'Pas d’en-tête' };
  const shownEntete = entete === 'aucun' ? 'aucun' : entete;
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-[12.5px] font-semibold text-ink-soft">{L.entete}</p>
        <div className="flex flex-wrap gap-2">
          {ENTETES.map((e) => (
            <Choice key={e.id} on={entete === e.id} label={e.label} hint={e.hint} onClick={() => onEntete(e.id)}>
              <Thumb entete={e.id} bord={bord} />
            </Choice>
          ))}
          {allowNone && (
            <Choice on={entete === 'aucun'} label={L.none} hint={L.noneHint} onClick={() => onEntete('aucun')}>
              <Thumb entete="aucun" bord={bord} />
            </Choice>
          )}
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-[12.5px] font-semibold text-ink-soft">{L.bord}</p>
        <div className="flex flex-wrap gap-2">
          {BORDS.map((b) => (
            <Choice key={b.id} on={bord === b.id} label={b.label} hint={b.hint} onClick={() => onBord(b.id)}>
              <Thumb entete={shownEntete} bord={b.id} />
            </Choice>
          ))}
        </div>
      </div>
    </div>
  );
};
