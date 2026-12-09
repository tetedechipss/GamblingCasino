// Effet « ripple » : une onde de lumière part du doigt (ou de la souris) quand on appuie sur un bouton,
// avec une petite vibration sur téléphone (si les vibrations sont activées dans les options).
import { vibrate } from '../game/sfx.ts';

export function installRipple(): void {
  document.addEventListener(
    'pointerdown',
    (e) => {
      const btn = (e.target as Element | null)?.closest?.('button');
      if (!(btn instanceof HTMLButtonElement) || btn.disabled) return;
      const r = btn.getBoundingClientRect();
      // le menu peut être réduit (voir echelle.ts) : les mesures du navigateur sont à l'écran, le dessin est dans le menu
      const z = btn.offsetWidth > 0 ? r.width / btn.offsetWidth : 1;
      if (getComputedStyle(btn).position === 'static') btn.style.position = 'relative';
      // une boîte aux bords du bouton, pour que l'onde ne déborde pas (le bouton garde ses pastilles qui dépassent)
      const box = document.createElement('span');
      box.className = 'ripple-box';
      const wave = document.createElement('span');
      wave.className = 'ripple';
      const size = (Math.max(r.width, r.height) / z) * 2.2;
      wave.style.width = wave.style.height = `${size}px`;
      wave.style.left = `${(e.clientX - r.left) / z - size / 2}px`;
      wave.style.top = `${(e.clientY - r.top) / z - size / 2}px`;
      box.appendChild(wave);
      btn.appendChild(box);
      vibrate(8);
      setTimeout(() => box.remove(), 650);
    },
    { capture: true, passive: true },
  );
}
