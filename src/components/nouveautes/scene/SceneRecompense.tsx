// Récompense « Corriger ma copie » (28/11/2026) : fenêtre montrée aux seuls élèves récompensés.
// 1. Merci : les trois façons d'avoir aidé Fidni, et les 3 corrections offertes.
// 2. Le mode d'emploi en trois temps qui s'enchaînent : le bouton du devoir, la photo de la copie, la note question
//    par question (exemple illustratif, aucun chiffre réel).
import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Check, Clock, Flag, MessagesSquare, RotateCcw, ScanLine } from 'lucide-react';
import { Ecran, Plateau, useTimeline } from './Scene';
import { t } from '@/i18n';

export const SceneMerci: React.FC = () => (
  <Plateau>
    <Ecran>
      <div className="flex flex-col items-center pt-1 text-center">
        <span className="inline-flex h-16 w-16 items-center justify-center rounded-full border-2 border-gold bg-gold-soft text-[30px] font-semibold text-gold-strong fd-nums">3</span>
        <p className="mt-2 text-[15px] font-semibold text-ink">{t('corrections de copie offertes')}</p>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          { icon: Clock, label: 'Beaucoup de temps de travail' },
          { icon: MessagesSquare, label: 'Une aide sur le forum' },
          { icon: Flag, label: 'Une erreur signalée et corrigée' },
        ].map(({ icon: Icon, label }) => (
          <div key={label} className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-white px-2 py-3 text-center">
            <Icon className="h-5 w-5 text-brand" aria-hidden />
            <span className="text-[12px] leading-snug text-ink-soft">{t(label)}</span>
          </div>
        ))}
      </div>
    </Ecran>
  </Plateau>
);

// Le bouton du devoir · la photo de la copie · le résultat (chaque temps ~2 s, en boucle)
const DUREES = [2200, 2200, 3200] as const;

export const SceneCorriger: React.FC = () => {
  const { phase } = useTimeline(DUREES, 2);
  return (
    <Plateau>
      <Ecran>
        <div className="mb-3 flex justify-center gap-1.5">
          {[0, 1, 2].map((i) => <span key={i} className={`h-1.5 w-8 rounded-full ${i <= phase ? 'bg-brand' : 'bg-line'}`} />)}
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={phase} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }}>
            {phase === 0 && (
              <div className="relative h-[150px] rounded-2xl border border-line bg-white p-3">
                <p className="text-[12px] font-medium text-ink-faint">{t('Devoir surveillé n° 2')}</p>
                {[0, 1, 2, 3].map((i) => <div key={i} className="mt-2 h-2 rounded bg-[#efece6]" style={{ width: `${88 - i * 12}%` }} />)}
                <span className="absolute bottom-3 end-3 inline-flex items-center gap-2 rounded-2xl bg-brand px-3 py-2 text-[12.5px] font-semibold text-white shadow-[0_6px_18px_rgba(26,122,74,.35)]">
                  <ScanLine className="h-4 w-4" /> {t('Corriger ma copie')}
                </span>
              </div>
            )}
            {phase === 1 && (
              <div className="flex h-[150px] items-center justify-center gap-4 rounded-2xl border border-line bg-white">
                <div className="relative h-[110px] w-[82px] rotate-[-4deg] rounded-md border border-line bg-[#fcfbf9] p-2 shadow-sm">
                  {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="mt-1.5 h-1.5 rounded bg-[#d9d3c8]" style={{ width: `${90 - (i % 3) * 18}%` }} />)}
                </div>
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-ink text-white"><Camera className="h-5 w-5" /></span>
              </div>
            )}
            {phase === 2 && (
              <div className="h-[150px] rounded-2xl border border-line bg-white p-3">
                {[
                  { q: '1.', ok: true, pts: '2 / 2' },
                  { q: '2.1', ok: true, pts: '1,5 / 1,5' },
                  { q: '2.2', ok: false, pts: '0,5 / 2' },
                  { q: '3.', ok: true, pts: '2 / 2' },
                ].map((l) => (
                  <div key={l.q} className="flex items-center gap-2 border-b border-[#f0ede8] py-1.5 text-[12.5px] last:border-0">
                    <span className="w-8 font-semibold text-ink fd-nums">{l.q}</span>
                    {l.ok ? <Check className="h-4 w-4 text-brand" /> : <RotateCcw className="h-4 w-4 text-gold-strong" />}
                    <span className="flex-1 text-ink-soft">{l.ok ? t('Juste') : t('Il manque la justification')}</span>
                    <span className="font-semibold text-ink fd-nums">{l.pts}</span>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </Ecran>
    </Plateau>
  );
};
