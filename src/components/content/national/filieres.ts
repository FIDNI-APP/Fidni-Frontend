// Bac national par filière (15/12/2026, Natsu : « hiérarchisé par filière ») : ce que dit l'en-tête des vrais
// sujets du ministère (filière, durée, coefficient des maths), lu sur les sujets de la session 2026.
// Pas d'emblème ni de logo officiel : du texte seulement.
import { slugify } from '@/lib/api/hubApi';

export interface FiliereBac {
  /** Libellé de l'en-tête officiel (« الشعبة أو المسلك »). */
  officiel: string;
  /** Mot court sous le nom du niveau, sur les cartes. */
  court: string;
  /** Durée de l'épreuve de maths, en minutes. */
  minutes: number;
  coefficient: number;
}

const FILIERES: Record<string, FiliereBac> = {
  '2eme-bac-sm': {
    officiel: 'Sciences mathématiques A et B',
    court: 'Sciences mathématiques',
    minutes: 240,
    coefficient: 9,
  },
  '2eme-bac-pc-svt': {
    officiel: 'Sciences physiques, Sciences de la vie et de la Terre',
    court: 'Sciences physiques et SVT',
    minutes: 180,
    coefficient: 7,
  },
};

/** Filière d'un niveau (« 2ème Bac SM »), null pour un niveau sans Bac national. */
export const filiereBac = (levelName: string | null | undefined): FiliereBac | null =>
  levelName ? FILIERES[slugify(levelName)] ?? null : null;

/** « 4 h », « 3 h 30 ». */
export const dureeTexte = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`) : `${m} min`;
};
