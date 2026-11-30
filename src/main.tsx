window.global ||= window;

import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { languePrete } from './i18n';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import './assets/fonts/fonts.css';
import './index.css';
import './styles/mode-sombre.css';
import { isNativeApp, nativePlatform } from './lib/native';
import { installerEffetsBoutons } from './lib/effetsBoutons';
import { installerImpressionKatex } from './lib/impressionKatex';

// Application iPhone : la page passe sous la barre du bas (env(safe-area-inset-bottom), déjà géré par la barre
// d'onglets) ; la barre d'état reste hors de la page (FidniViewController, ios/App/App/FidniNative.swift).
if (nativePlatform === 'ios') {
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1.0, viewport-fit=cover');
}

// Safari sur iPhone n'applique :active (retour visuel à l'appui) que si la page écoute le toucher.
document.addEventListener('touchstart', () => {}, { passive: true });

installerEffetsBoutons();
// Racines et vecteurs : tracés ramenés à leur vraie largeur avant d'imprimer (lib/impressionKatex.ts).
installerImpressionKatex();

// Pas de <StrictMode> : en mode développement, il exécute chaque effet deux fois
// (double requête, double chargement). fidni.fr étant servi par le serveur de dev
// Vite, chaque visiteur subissait ce doublement sur toutes les pages.
// ErrorBoundary : une erreur d'affichage montre une page de secours au lieu d'une page blanche.
// Interface en arabe : ses traductions sont chargées avant le premier affichage (pas d'éclair en français).
// Application iPhone / Android : ses propres écrans (src/mobile), chargés seulement là.
languePrete().then(async () => {
  const root = document.getElementById('root')!;
  if (isNativeApp) {
    (await import('./mobile/main')).renderMobile(root);
    return;
  }
  createRoot(root).render(<ErrorBoundary variant="app"><App /></ErrorBoundary>);
});
