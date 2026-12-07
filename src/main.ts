import { render, h } from 'preact';
import { Session } from './app/session.ts';
import { loadContent } from './content/index.ts';
import { startGame } from './game/index.ts';
import { App } from './ui/App.tsx';
import './ui/style.css';

const content = loadContent();
for (const w of content.warnings) console.warn(w);

const session = new Session(content);
session.startAutosave();
if (import.meta.env.DEV) {
  for (const w of content.warnings) session.toast(w, 'erreur');
  // Pour les tests automatiques : ?vitesse=10 accélère la simulation.
  const speed = Number(new URLSearchParams(location.search).get('vitesse'));
  if (speed > 0) session.speed = Math.min(speed, 50);
  (window as unknown as { __session: Session }).__session = session;
}

// Pas de zoom par pincement ni de double-tap (iOS ignore user-scalable=no).
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

startGame(document.getElementById('game')!, session);
render(h(App, { session }), document.getElementById('ui')!);
