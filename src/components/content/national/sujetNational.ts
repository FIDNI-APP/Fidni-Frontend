// Sujet du Bac national présenté comme le vrai (15/12/2026, Natsu : « format national ») : les parties du
// sujet (« Exercice 1 — Partie I », « Exercice 2 — Nombres complexes », « Problème — Étude de fonctions »)
// regroupées par exercice, comme le tableau « Composantes du sujet » de la première page des sujets officiels.

export interface PartieNationale {
  /** « Exercice 1 », « Problème ». */
  exo: string;
  /** Ce qui suit le tiret : « Partie I », « Nombres complexes » ; null pour « Exercice 1 » seul. */
  sous: string | null;
  /** Première partie de son exercice (on y écrit l'intitulé de l'exercice). */
  debut: boolean;
  /** Exercice en une seule partie. */
  seule: boolean;
  /** Points de tout l'exercice. */
  pointsExo: number;
}

export interface ComposanteSujet {
  exo: string;
  domaine: string | null;
  /** Parties de l'exercice et leur rang dans le sujet (pour y aller d'un clic). */
  parties: { texte: string; index: number }[];
  /** Rang de la première partie de l'exercice dans le sujet. */
  index: number;
  points: number;
}

const TITRE = /^(Exercice\s*\d+|Probl[eè]me)\s*(?:[—–:-]\s*(.+))?$/i;
const PARTIE = /^Partie\b/i;

/** Texte brut d'un titre en HTML (« <p>Exercice 1 — Partie I</p> »). */
export function texteDuTitre(html: string): string {
  if (typeof DOMParser !== 'undefined') {
    return (new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '').replace(/\s+/g, ' ').trim();
  }
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

/** « exercice2 » → « Exercice 2 », « probleme » → « Problème ». */
const nomExo = (s: string) => {
  const m = s.match(/^Exercice\s*(\d+)$/i);
  return m ? `Exercice ${m[1]}` : 'Problème';
};

/** Parties lues dans les titres ; null si un titre ne suit pas la forme d'un sujet national (affichage habituel). */
export function lireParties(titres: string[], points: number[]): PartieNationale[] | null {
  const lues = titres.map((titre) => titre.match(TITRE));
  if (!lues.length || lues.some((m) => !m)) return null;
  const items = lues.map((m) => ({ exo: nomExo(m![1].trim()), sous: m![2]?.trim() || null }));
  return items.map((it, i) => {
    const memes = items.map((x, j) => (x.exo === it.exo ? j : -1)).filter((j) => j >= 0);
    return {
      ...it,
      debut: memes[0] === i,
      seule: memes.length === 1,
      pointsExo: memes.reduce((n, j) => n + (points[j] || 0), 0),
    };
  });
}

/** Une ligne par exercice : son domaine quand le titre le dit (« Nombres complexes »), sinon ses parties. */
export function composantes(parties: PartieNationale[]): ComposanteSujet[] {
  const out: ComposanteSujet[] = [];
  parties.forEach((p, index) => {
    if (p.debut) out.push({ exo: p.exo, domaine: null, parties: [], index, points: p.pointsExo });
    const ligne = out.find((l) => l.exo === p.exo)!;
    if (p.sous) ligne.parties.push({ texte: p.sous, index });
  });
  out.forEach((l) => {
    const domaines = l.parties.map((p) => p.texte).filter((s) => !PARTIE.test(s));
    l.domaine = domaines.length === l.parties.length && domaines.length ? domaines.join(', ') : null;
  });
  return out;
}

/** Session lue dans le titre du sujet : « normale » ou « rattrapage ». */
export function sessionDuTitre(titre: string): 'normale' | 'rattrapage' | null {
  if (/rattrapage|extraordinaire|استدراك/i.test(titre)) return 'rattrapage';
  if (/normale|ordinaire|عادي/i.test(titre)) return 'normale';
  return null;
}
