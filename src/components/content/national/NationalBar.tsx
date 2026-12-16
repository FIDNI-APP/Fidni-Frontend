/**
 * Page d'une filière du Bac national (15/12/2026, Natsu : « choisir la filière, puis filtrer par intervalle
 * d'années, théorème… ») : en haut de la liste, la filière (on passe de l'une à l'autre d'un geste) et la frise
 * de ses sessions. Une année cliquée = ses sujets seuls ; « De … à … » = un intervalle ; les raccourcis
 * « 5 dernières années », « 10 dernières années ». Les autres filtres (chapitre, théorème, difficulté) restent
 * dans la barre de filtres habituelle. L'intervalle va dans dateStart / dateEnd de l'adresse (comme avant).
 */
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { filierePath, type NationalFiliere } from '@/lib/api/hubApi';
import { t } from '@/i18n';
import { trackAction } from '@/lib/usage';
import { dureeTexte, filiereBac } from './filieres';

/** Paramètres gardés en changeant de filière : ceux qui ne dépendent pas du niveau. */
const KEEP_ON_SWITCH = ['dateStart', 'dateEnd', 'difficulties', 'sort', 'q'];

const pill = (on: boolean) => `inline-flex min-h-10 items-center rounded-full border px-3.5 text-[13.5px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 sm:min-h-9 ${
  on ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-soft hover:border-[#cfc9bf] hover:text-ink'}`;

export const NationalBar: React.FC<{
  filieres: NationalFiliere[];
  current: NationalFiliere;
  dateStart: string | null;
  dateEnd: string | null;
  onYears: (start: string | null, end: string | null) => void;
}> = ({ filieres, current, dateStart, dateEnd, onYears }) => {
  const location = useLocation();
  const info = filiereBac(current.name);
  // Années de la filière, de la plus ancienne à la plus récente (sens de lecture de la frise).
  const years = current.years.filter((y): y is { year: number; count: number } => y.year != null)
    .sort((a, b) => a.year - b.year);
  const first = years[0]?.year;
  const last = years[years.length - 1]?.year;
  const start = dateStart ? Number(dateStart) : null;
  const end = dateEnd ? Number(dateEnd) : null;
  const inRange = (y: number) => (start == null || y >= start) && (end == null || y <= end);
  const single = start != null && start === end ? start : null;

  const switchTo = (f: NationalFiliere) => {
    const from = new URLSearchParams(location.search);
    const p = new URLSearchParams();
    KEEP_ON_SWITCH.forEach((k) => { const v = from.get(k); if (v) p.set(k, v); });
    const q = p.toString();
    return `${filierePath(f.slug)}${q ? `?${q}` : ''}`;
  };

  // Bornes égales à la première ou à la dernière session : pas de filtre de ce côté (étiquettes plus propres).
  const setRange = (s: number | null, e: number | null) => {
    let a = s, b = e;
    if (a != null && b != null && a > b) [a, b] = [b, a];
    onYears(a != null && a !== first ? String(a) : null, b != null && b !== last ? String(b) : null);
  };
  const pickYear = (y: number) => {
    trackAction('bac-annee');
    if (single === y) onYears(null, null);
    else onYears(String(y), String(y));
  };
  const presets = last != null && first != null ? [5, 10].filter((n) => last - n + 1 > first).map((n) => ({
    n, from: last - n + 1, on: start === last - n + 1 && end == null,
  })) : [];
  const allOn = start == null && end == null;
  const maxCount = Math.max(1, ...years.map((y) => y.count));
  // Trait du nombre de sujets : seulement s'il varie d'une année à l'autre (sinon il ne dit rien).
  const showBars = years.some((y) => y.count !== years[0].count);
  const selectCls = 'fd-nums min-h-10 rounded-[10px] border border-line bg-white px-2.5 text-[13.5px] font-medium text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 sm:min-h-9';

  return (
    <section aria-label={t('Filière et années')} className="mb-4 rounded-2xl border border-line bg-white sm:mb-5">
      <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        {/* Filière : un onglet par filière, chacun avec son nombre de sujets. */}
        <nav aria-label={t('Filière')}
          className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-paper p-1 sm:inline-flex">
          {filieres.map((f) => {
            const on = f.id === current.id;
            return (
              <Link key={f.id} to={switchTo(f)} aria-current={on ? 'page' : undefined} replace
                onClick={() => { if (!on) trackAction('bac-filiere'); }}
                className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-[14px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                  on ? 'bg-ink text-white' : 'text-ink-soft hover:bg-white hover:text-ink'}`}>
                {f.name}
                <span className={`fd-nums text-[12.5px] font-medium ${on ? 'text-white/70' : 'text-ink-faint'}`}>{f.count}</span>
              </Link>
            );
          })}
        </nav>
        {info && (
          <p className="fd-nums text-[13px] text-ink-faint">
            {t('Épreuve de {d} · coefficient {c}', { d: dureeTexte(info.minutes), c: info.coefficient })}
          </p>
        )}
      </div>

      {years.length > 0 && (
        <div className="border-t border-[#f0ede8] p-3 sm:p-4">
          {years.length > 1 && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="w-full text-[12.5px] font-medium text-ink-faint sm:w-auto sm:pe-2">{t('Années')}</span>
              <button type="button" aria-pressed={allOn} onClick={() => onYears(null, null)} className={pill(allOn)}>{t('Toutes')}</button>
              {presets.map((p) => (
                <button key={p.n} type="button" aria-pressed={p.on} className={pill(p.on)}
                  onClick={() => { trackAction('bac-periode'); onYears(String(p.from), null); }}>
                  {t('{n} dernières années', { n: p.n })}
                </button>
              ))}
              <span className="flex items-center gap-2 text-[13.5px] text-ink-soft sm:ms-auto">
                <label htmlFor="bac-de">{t('De')}</label>
                <select id="bac-de" className={selectCls} value={start ?? first}
                  onChange={(e) => { trackAction('bac-periode'); setRange(Number(e.target.value), end); }}>
                  {years.map((y) => <option key={y.year} value={y.year}>{y.year}</option>)}
                </select>
                <label htmlFor="bac-a">{t('à')}</label>
                <select id="bac-a" className={selectCls} value={end ?? last}
                  onChange={(e) => { trackAction('bac-periode'); setRange(start, Number(e.target.value)); }}>
                  {years.map((y) => <option key={y.year} value={y.year}>{y.year}</option>)}
                </select>
              </span>
            </div>
          )}
          {/* Frise des sessions : une année par case, le trait dit combien de sujets ; l'intervalle choisi en vert. */}
          <ol aria-label={t('Sessions')} className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {years.map((y) => {
              const on = single === y.year;
              const range = !allOn && inRange(y.year);
              return (
                <li key={y.year} className="shrink-0">
                  <button type="button" aria-pressed={on} onClick={() => pickYear(y.year)}
                    title={t('{y} : {n}', { y: y.year, n: y.count > 1 ? t('{n} sujets', { n: y.count }) : t('1 sujet') })}
                    className={`flex min-w-[58px] flex-col items-center justify-end gap-1 rounded-xl border px-2.5 ${showBars ? 'min-h-12 pb-1.5 pt-2' : 'min-h-10 py-1.5'} transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                      on ? 'border-brand bg-brand text-white'
                        : range ? 'border-brand-line bg-brand-soft text-brand-hover hover:border-brand'
                          : 'border-line bg-white text-ink-soft hover:border-[#cfc9bf] hover:text-ink'}`}>
                    {showBars && (
                      <span aria-hidden className={`w-6 rounded-full ${on ? 'bg-white/80' : range ? 'bg-brand' : 'bg-[#d9d4cb]'}`}
                        style={{ height: `${3 + Math.round((y.count / maxCount) * 9)}px` }} />
                    )}
                    <span className="fd-nums text-[13px] font-semibold">{y.year}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
};

export default NationalBar;
