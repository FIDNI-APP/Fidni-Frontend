/**
 * Fenêtres « Nouveautés » (14/10/2026) : ce que chacune raconte, étape par étape. Le serveur décide qui la voit et
 * retient qu'elle a été vue (backend apps/users/nouveautes.py, même id) ; ce fichier reste léger (pas de scène
 * importée ici : elles sont chargées avec la fenêtre). Ajouter une nouveauté = une entrée ici + une ligne côté serveur.
 */
export type SceneId = 'apercu' | 'faibles' | 'chapitres' | 'temps' | 'sombre-bascule' | 'sombre-contenu' | 'sombre-reglage'
  | 'video' | 'merci' | 'corriger';

/** Bouton de la dernière étape : une page à ouvrir, le mode sombre à mettre (`dejaLabel` s'il l'est déjà), ou un lien
 *  extérieur (`href`, nouvel onglet). */
export type Cta = { label: string; to: string } | { label: string; theme: 'dark'; dejaLabel: string }
  | { label: string; href: string };

export interface Etape { scene: SceneId; titre: string; texte: string }

export interface Nouveaute {
  id: string;
  /** Ce qui est nouveau, à côté de la pastille « Nouveau ». */
  sujet: string;
  etapes: Etape[];
  /** Dernière étape : le bouton principal. */
  cta: Cta;
  /** Visite guidée qui raconte la même chose : marquée vue si la fenêtre est vue jusqu'au bout. */
  visite?: string;
}

export const NOUVEAUTES: Record<string, Nouveaute> = {
  'progression-2026-10': {
    id: 'progression-2026-10',
    sujet: 'Ma progression',
    visite: 'progression',
    cta: { label: 'Voir ma progression', to: '/progression' },
    etapes: [
      { scene: 'apercu', titre: 'Ta progression en un coup d’œil', texte: 'Questions réussies, note aux examens, temps, jours actifs. Touche un jour pour voir ce que tu as fait.' },
      { scene: 'faibles', titre: 'Tes points faibles, théorème par théorème', texte: 'Les théorèmes de tes questions ratées, les moins réussis d’abord, et un clic pour t’entraîner.' },
      { scene: 'chapitres', titre: 'Ta note, chapitre par chapitre', texte: 'Moyenne, minimum, maximum et évolution, d’après ce que tu coches sur ta copie.' },
      { scene: 'temps', titre: 'Où passe ton temps', texte: 'Par chapitre, puis par contenu. Touche une barre pour creuser.' },
    ],
  },
  // Mode sombre (15/10/2026) : pour tout le monde ; le bouton le met tout de suite.
  'mode-sombre-2026-10': {
    id: 'mode-sombre-2026-10',
    sujet: 'Mode sombre',
    cta: { label: 'Passer en mode sombre', theme: 'dark', dejaLabel: 'C’est parti' },
    etapes: [
      { scene: 'sombre-bascule', titre: 'Le mode sombre est arrivé', texte: 'Touche la lune en haut de l’écran : tout FIDNI passe en sombre, plus doux pour les yeux le soir.' },
      { scene: 'sombre-contenu', titre: 'Tes exercices aussi', texte: 'Énoncés, corrigés, Ma progression : tout se lit en sombre. Les figures gardent leur fond blanc.' },
      { scene: 'sombre-reglage', titre: 'Clair, sombre ou système', texte: 'Le soleil te ramène au clair. Dans Paramètres, « Système » suit le réglage de ton téléphone.' },
    ],
  },
  // Récompense (28/11/2026) : seulement les élèves à qui l'équipe a offert 3 corrections « Corriger ma copie »
  // (temps de travail, forum, signalement corrigé ; le motif exact est dans leur message de l'équipe).
  'recompense-correction-2026-11': {
    id: 'recompense-correction-2026-11',
    sujet: 'Un cadeau pour vous',
    cta: { label: 'Choisir un devoir', to: '/exams' },
    etapes: [
      { scene: 'merci', titre: 'Merci, vous faites vivre FIDNI', texte: 'Pour votre travail, votre aide sur le forum ou une erreur que vous nous avez signalée, nous vous offrons 3 corrections de votre copie.' },
      { scene: 'corriger', titre: 'Comment ça marche', texte: 'Faites un devoir sur une feuille, touchez « Corriger ma copie » en bas à droite et prenez votre copie en photo. Vous voyez vos points, question par question.' },
    ],
  },
  // Vidéo de présentation sur YouTube (15/10/2026) : pour tous les comptes, avant les autres fenêtres (serveur).
  'video-presentation-2026-10': {
    id: 'video-presentation-2026-10',
    sujet: 'Vidéo de présentation',
    cta: { label: 'Regarder sur YouTube', href: 'https://www.youtube.com/watch?v=CA8SbjKJ6UU' },
    etapes: [
      { scene: 'video', titre: 'FIDNI a sa vidéo', texte: 'Découvre FIDNI en vidéo. Si elle te plaît, un like et un partage sur YouTube nous aident beaucoup à faire connaître le site.' },
    ],
  },
};

/** La plus récente : rouverte par `?nouveautes=1` (ou son id : `?nouveautes=progression-2026-10`). */
export const DERNIERE = 'video-presentation-2026-10';
