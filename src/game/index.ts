// Démarre Phaser. Le canevas est dessiné en pixels physiques de l'écran (net sur téléphone)
// et la caméra utilise un zoom entier : le pixel art reste net, sans flou.
import Phaser from 'phaser';
import type { Session } from '../app/session.ts';
import { Controls } from './controls.ts';
import { RoomScene } from './RoomScene.ts';
import { CineScene, type CineInit } from './cinematique.ts';
import { initMusic } from './music.ts';
import { initSfx } from './sfx.ts';

export function dpr(): number {
  return Math.min(3, Math.max(1, Math.round((window.devicePixelRatio || 1) * 4) / 4));
}

export function startGame(parent: HTMLElement, session: Session): Phaser.Game {
  const controls = new Controls(session, parent);
  initSfx(session);
  initMusic(session);
  const ratio = dpr();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#120c14',
    pixelArt: true,
    banner: false,
    disableContextMenu: true,
    input: { activePointers: 3 },
    scale: {
      mode: Phaser.Scale.NONE,
      width: Math.round(parent.clientWidth * ratio),
      height: Math.round(parent.clientHeight * ratio),
      zoom: 1 / ratio,
    },
    scene: [],
  });
  game.registry.set('dpr', ratio);
  game.scene.add('room', new RoomScene(session, controls), true);
  game.scene.add('cine', new CineScene(session), false);

  // la page d'accueil et les cinématiques ont leur propre scène, par-dessus la salle (gelée et cachée pendant ce temps)
  let courant = '';
  const suivreEcran = () => {
    const ecran = session.ecran.get();
    const id = session.cineEnCours?.id ?? '';
    const cle = ecran === 'cine' ? `cine:${id}` : ecran;
    if (cle === courant) return;
    courant = cle;
    if (game.scene.isActive('cine') || game.scene.isPaused('cine')) game.scene.stop('cine');
    if (ecran === 'accueil') game.scene.start('cine', { mode: 'accueil' } satisfies CineInit);
    else if (ecran === 'cine' && id) game.scene.start('cine', { mode: 'cine', id } satisfies CineInit);
  };
  session.ecran.subscribe(suivreEcran);
  suivreEcran();

  const resize = () => {
    const r = dpr();
    game.registry.set('dpr', r);
    game.scale.setZoom(1 / r);
    game.scale.resize(Math.round(parent.clientWidth * r), Math.round(parent.clientHeight * r));
  };
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  // Retour dans l'appli (ou rotation) : le navigateur donne parfois des tailles provisoires. On recalcule tout, tout de suite
  // puis un peu plus tard, pour garder le même zoom qu'avant d'être parti.
  const recalculer = () => {
    resize();
    (game.scene.getScene('room') as RoomScene | null)?.layoutCamera();
    if (game.scene.isActive('cine')) (game.scene.getScene('cine') as CineScene).relayout();
  };
  const apresRetour = () => {
    if (document.visibilityState === 'hidden') return;
    recalculer();
    for (const ms of [150, 600, 1500]) setTimeout(recalculer, ms);
  };
  document.addEventListener('visibilitychange', apresRetour);
  window.addEventListener('pageshow', apresRetour);
  window.addEventListener('focus', apresRetour);
  window.addEventListener('orientationchange', apresRetour);
  return game;
}
