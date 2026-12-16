// « Nouveau » en jaune à côté de « Bac national » dans le menu (15/12/2026, Natsu : les premiers sujets du Bac
// national arrivent, il faut que les élèves le voient). Visible par tous, visiteurs compris, seulement quand au moins
// un sujet est en ligne ; disparaît dès que la page du Bac national a été ouverte (ContentFolders, ou la page d'une filière) et au
// plus tard le 28/02/2027.
import { useEffect, useState } from 'react';
import { getNationalYearsCached } from '@/lib/api/hubApi';

const DECOUVERT = 'fidni:bac-national-decouvert';
const FIN = new Date(2027, 1, 28).getTime();

const lu = () => { try { return !!localStorage.getItem(DECOUVERT); } catch { return false; } };

const abonnes = new Set<() => void>();

// Une seule requête par session : le nombre de sujets ne change pas d'une page à l'autre.
let enLigne: Promise<boolean> | null = null;

/** Page du Bac national ouverte : plus de « Nouveau ». */
export function bacNationalDecouvert() {
  try { localStorage.setItem(DECOUVERT, new Date().toISOString()); } catch { /* stockage indisponible */ }
  abonnes.forEach((f) => f());
}

/** true : afficher « Nouveau » à côté de « Bac national ». */
export function useBacNouveau() {
  const [, rafraichir] = useState(0);
  const [sujets, setSujets] = useState(false);
  const actif = Date.now() < FIN && !lu();

  useEffect(() => {
    const f = () => rafraichir((n) => n + 1);
    abonnes.add(f);
    return () => { abonnes.delete(f); };
  }, []);

  useEffect(() => {
    if (!actif) return;
    let vivant = true;
    enLigne ??= getNationalYearsCached()
      .then((d) => d.years.some((y) => y.count > 0))
      .catch(() => { enLigne = null; return false; });
    enLigne.then((oui) => { if (vivant) setSujets(oui); });
    return () => { vivant = false; };
  }, [actif]);

  return actif && sujets;
}
