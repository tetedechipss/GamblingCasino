import { render, h } from 'preact';
import { Session, TEST_SAVE_KEY } from './app/session.ts';
import { PubVideo } from './app/pubs.ts';
import { loadContent } from './content/index.ts';
import { startGame } from './game/index.ts';
import { newEquipment } from './sim/game.ts';
import { App } from './ui/App.tsx';
import { installEchelle } from './ui/echelle.ts';
import { installRipple } from './ui/ripple.ts';
import './ui/style.css';

// Application installable (écran d'accueil du téléphone, sans barre d'adresse) : il faut un service worker (public/sw.js)
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);

const content = loadContent();
for (const w of content.warnings) console.warn(w);

// Mode test (développement seulement, utilisé par l'atelier PNJ) : ?client=<id> fait venir uniquement ce client,
// dans une partie neuve qui n'est jamais sauvegardée (la vraie partie n'est pas touchée).
const testNpc = import.meta.env.DEV ? new URLSearchParams(location.search).get('client') : null;
const testMode = !!testNpc && !!content.npcs[testNpc];
if (testMode) {
  for (const n of Object.values(content.npcs)) n.poids = n.id === testNpc ? 1 : 0;
  Object.assign(content.npcs[testNpc]!, { lieux: [1, 2, 3, 4, 5, 6], qualiteMin: 1 });
}

// Menu de test (développement seulement) : ?test utilise une sauvegarde à part, la vraie partie n'est jamais touchée.
const testSave = import.meta.env.DEV && new URLSearchParams(location.search).has('test');
const session = new Session(content, testMode ? null : (globalThis.localStorage ?? null), testSave ? TEST_SAVE_KEY : undefined);
session.fournisseurPub = new PubVideo(`${import.meta.env.BASE_URL}assets/pub/pub.mp4`);
session.startAutosave();
// Page d'accueil au lancement. En développement : ?accueil=non (essais automatiques) saute l'accueil et coupe les cinématiques ;
// ?client=<id> aussi ; ?test garde les cinématiques (le menu de test les rejoue) mais saute l'accueil.
const accueilNon = import.meta.env.DEV && new URLSearchParams(location.search).get('accueil') === 'non';
if (accueilNon || testMode) session.couperHistoire();
// La page d'accueil ne s'affiche qu'à la toute première visite (aucune partie sur cet appareil) : ensuite on revient directement
// dans la partie. Pour recommencer : Options → Nouvelle partie. (En développement, ?accueil=oui la montre quand même.)
else if (!testSave && (!session.aSauvegarde || (import.meta.env.DEV && new URLSearchParams(location.search).get('accueil') === 'oui'))) session.ouvrirAccueil();
if (testMode) {
  // essai d'un client : pas de tutoriel
  session.state.tuto = null;
  session.state.money = 2000;
  // la cave commence vide : pour cet essai, une table de poker et la table à boissons sont déjà posées
  const st = session.state;
  if (!st.equipment.length)
    st.equipment.push(newEquipment(st.nextUid++, 'poker-cave', 6, 1, 0, 0), newEquipment(st.nextUid++, 'table-whisky', 10, 10, 0, 0));
  session.hire('croupier');
  session.state.spawnTimer = 0.5;
  session.toast(`Mode test : seul « ${content.npcs[testNpc!]!.nom} » vient jouer. Partie d'essai, rien n'est sauvegardé.`, 'succes');
} else if (testNpc) {
  queueMicrotask(() => session.toast(`Mode test : le client « ${testNpc} » est introuvable ou mal rempli (voir les messages en rouge).`, 'erreur'));
}
if (import.meta.env.DEV) {
  for (const w of content.warnings) session.toast(w, 'erreur');
  // Pour les tests automatiques : ?vitesse=10 accélère la simulation.
  const speed = Number(new URLSearchParams(location.search).get('vitesse'));
  if (speed > 0) session.speed = Math.min(speed, 50);
  (window as unknown as { __session: Session }).__session = session;
  if (testSave) queueMicrotask(() => session.toast('🧪 Mode test : sauvegarde séparée, ta vraie partie est à l’abri.', 'succes'));
}

installRipple();

// Pas de zoom par pincement ni de double-tap (iOS ignore user-scalable=no).
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

const game = startGame(document.getElementById('game')!, session);
if (import.meta.env.DEV) (window as unknown as { __game: unknown }).__game = game;
installEchelle(document.getElementById('ui')!);
render(h(App, { session }), document.getElementById('ui')!);
