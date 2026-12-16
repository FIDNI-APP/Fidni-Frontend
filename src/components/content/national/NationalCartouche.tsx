/**
 * En-tête d'un sujet du Bac national (15/12/2026, Natsu : « format national ») : la grille encadrée des vrais
 * sujets (examen, session, matière, filière, durée, coefficient), puis le tableau « Composantes du sujet »
 * (exercice, domaine, points) de leur première page : un clic sur une ligne mène à l'exercice. Texte seulement : ni emblème, ni nom du ministère, ni code
 * de sujet (Fidni n'est pas le ministère). La ligne en arabe reprend l'intitulé de l'examen, décorative.
 */
import React from 'react';
import { ArrowDown } from 'lucide-react';
import { t } from '@/i18n';
import { dureeTexte, filiereBac } from './filieres';
import type { ComposanteSujet } from './sujetNational';

const lien = 'rounded-md underline-offset-4 transition-colors hover:text-brand-hover hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40';
const fmt = (n: number) => (Math.round(n * 100) / 100).toString().replace('.', ',');

export const NationalCartouche: React.FC<{
  levelNames: string[];
  year: number | null | undefined;
  session: 'normale' | 'rattrapage' | null;
  durationMin: number;
  composantes: ComposanteSujet[] | null;
  total: number;
  /** Aller à une partie du sujet (son rang). */
  onGo: (index: number) => void;
}> = ({ levelNames, year, session, durationMin, composantes, total, onGo }) => {
  const infos = levelNames.map((n) => filiereBac(n)).filter((x): x is NonNullable<typeof x> => !!x);
  const filiere = infos.length ? infos.map((i) => i.officiel).join(' ; ') : levelNames.join(' · ');
  const coefficient = infos.length === 1 ? infos[0].coefficient : null;
  const minutes = durationMin || (infos.length === 1 ? infos[0].minutes : 0);
  const sessionFr = session === 'rattrapage' ? t('Session de rattrapage') : session === 'normale' ? t('Session normale') : t('Session');
  const sessionAr = session === 'rattrapage' ? 'الدورة الاستدراكية' : 'الدورة العادية';
  const cells = [
    { key: 'matiere', label: t('Matière'), value: t('Mathématiques') },
    { key: 'filiere', label: t('Filière'), value: filiere },
    minutes > 0 && { key: 'duree', label: t('Durée'), value: dureeTexte(minutes) },
    coefficient && { key: 'coef', label: t('Coefficient'), value: String(coefficient) },
  ].filter(Boolean) as { key: string; label: string; value: string }[];

  return (
    <div className="text-ink">
      {/* Grille de l'en-tête officiel : intitulé et session à gauche, en arabe à droite. */}
      <div className="overflow-hidden rounded-xl border border-ink/60">
        <div className="flex flex-col gap-1 border-b border-ink/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="min-w-0">
            <p className="text-[15px] font-bold leading-snug sm:text-[16px]">{t('Examen national unifié du baccalauréat')}</p>
            <p className="fd-nums text-[13.5px] text-ink-soft">{year ? `${sessionFr} ${year}` : sessionFr}</p>
          </div>
          <div lang="ar" dir="rtl" aria-hidden className="text-start text-[14px] leading-snug text-ink-soft sm:text-end">
            <p className="font-semibold">الامتحان الوطني الموحد للبكالوريا</p>
            {year ? <p className="fd-nums text-[13px]">{sessionAr} {year}</p> : null}
          </div>
        </div>
        {/* Traits de la grille : l'écart d'un pixel laisse voir le fond foncé. Téléphone : la filière sur toute la
            largeur en premier, puis la matière, puis durée et coefficient côte à côte. */}
        <dl className={`grid grid-cols-6 gap-px bg-ink/60 ${cells.length > 3 ? 'sm:grid-cols-[1fr_2fr_1fr_1fr]' : 'sm:grid-cols-3'}`}>
          {cells.map((c) => {
            const petites = cells.filter((x) => x.key !== 'filiere' && x.key !== 'matiere').length;
            const span = c.key === 'filiere' ? 'col-span-6 order-first sm:order-none'
              : c.key === 'matiere' || petites < 2 ? 'col-span-6' : 'col-span-3';
            return (
              <div key={c.key} className={`min-w-0 bg-white px-4 py-2.5 sm:col-span-1 sm:px-5 ${span}`}>
                <dt className="text-[12px] font-medium text-ink-faint">{c.label}</dt>
                <dd className="fd-nums mt-0.5 text-[14.5px] font-semibold leading-snug">{c.value}</dd>
              </div>
            );
          })}
        </dl>
      </div>

      {/* Composantes du sujet : une ligne par exercice. */}
      {composantes && composantes.length > 1 && (
        <div className="mt-4">
          <p className="mb-1.5 text-[12.5px] font-medium text-ink-faint">{t('Composantes du sujet')}</p>
          <table className="w-full border-collapse overflow-hidden rounded-lg text-[14px]">
            <thead>
              <tr className="text-start text-[12.5px] text-ink-faint">
                <th scope="col" className="border border-line px-3 py-1.5 text-start font-medium">{t('Exercice')}</th>
                <th scope="col" className="border border-line px-3 py-1.5 text-start font-medium">{t('Domaine')}</th>
                <th scope="col" className="w-[90px] border border-line px-3 py-1.5 text-end font-medium">{t('Points')}</th>
              </tr>
            </thead>
            <tbody>
              {composantes.map((c) => (
                // Toute la ligne se clique ; au clavier, le nom de l'exercice (et de chaque partie) est un bouton.
                <tr key={c.exo} onClick={() => onGo(c.index)} className="group cursor-pointer transition-colors hover:bg-[#f7f6f3]">
                  <th scope="row" className="whitespace-nowrap border border-line p-0 text-start font-semibold">
                    <button type="button" onClick={(e) => { e.stopPropagation(); onGo(c.index); }} title={t('Aller à : {x}', { x: c.exo })}
                      className={`${lien} flex min-h-10 w-full items-center gap-1.5 px-3 text-start font-semibold sm:min-h-9`}>
                      {c.exo}
                      <ArrowDown className="h-3.5 w-3.5 text-ink-faint transition-colors group-hover:text-brand-hover" aria-hidden />
                    </button>
                  </th>
                  <td className="border border-line px-3 py-1 text-ink-soft">
                    {c.domaine ?? (c.parties.length ? (
                      <span className="-mx-1.5 flex flex-wrap">
                        {c.parties.map((x) => (
                          <button key={x.index} type="button" onClick={(e) => { e.stopPropagation(); onGo(x.index); }}
                            className={`${lien} min-h-10 px-1.5 sm:min-h-8`}>{x.texte}</button>
                        ))}
                      </span>
                    ) : '–')}
                  </td>
                  <td className="fd-nums border border-line px-3 py-1.5 text-end font-semibold">{c.points ? fmt(c.points) : '–'}</td>
                </tr>
              ))}
            </tbody>
            {total > 0 && (
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2} className="border border-line px-3 py-1.5 text-end text-[13px] font-medium text-ink-faint">{t('Total')}</th>
                  <td className="fd-nums border border-line px-3 py-1.5 text-end font-bold">{fmt(total)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </div>
  );
};

export default NationalCartouche;
