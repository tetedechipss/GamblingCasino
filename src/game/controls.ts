// Clavier (ZQSD, WASD, flèches) et joystick tactile flottant (moitié gauche de l'écran).
// Les touches sont lues par position physique (e.code) : ZQSD sur AZERTY = WASD sur QWERTY.
import type { Session } from '../app/session.ts';

const UP = ['KeyW', 'ArrowUp'];
const DOWN = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];

function typingInField(): boolean {
  const el = document.activeElement;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable);
}

export class Controls {
  private keys = new Set<string>();
  private session: Session;

  constructor(session: Session, zone: HTMLElement) {
    this.session = session;
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());
    this.setupJoystick(zone);
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    if (typingInField()) return;
    if (down) {
      this.keys.add(e.code);
      if (!e.repeat) this.onPress(e);
    } else this.keys.delete(e.code);
    if ([...UP, ...DOWN, ...LEFT, ...RIGHT, 'Space'].includes(e.code)) e.preventDefault();
  }

  private onPress(e: KeyboardEvent): void {
    const s = this.session;
    const b = s.build.get();
    if (e.code === 'Escape') {
      if (s.popup.get()) s.answerPopup(false);
      else if (b.mode === 'place') s.cancelPlace();
      else if (b.mode === 'select') s.closeBuild();
      else s.panel.set('none');
      return;
    }
    if (b.mode === 'place') {
      if (e.code === 'KeyR') s.rotateGhost();
      if (e.code === 'Enter' || e.code === 'Space') s.confirmPlace();
      return;
    }
  }

  /** Direction voulue pour le patron, longueur ≤ 1. */
  direction(): { dx: number; dy: number } {
    if (this.session.build.get().mode !== 'off') return { dx: 0, dy: 0 };
    const k = this.keyDirection();
    if (k.dx || k.dy) return k;
    return { dx: this.session.stick.dx, dy: this.session.stick.dy };
  }

  /** En mode aménagement, les touches de déplacement font glisser la vue. */
  panDirection(): { dx: number; dy: number } {
    if (this.session.build.get().mode === 'off') return { dx: 0, dy: 0 };
    return this.keyDirection();
  }

  private keyDirection(): { dx: number; dy: number } {
    let dx = 0;
    let dy = 0;
    if (UP.some((k) => this.keys.has(k))) dy -= 1;
    if (DOWN.some((k) => this.keys.has(k))) dy += 1;
    if (LEFT.some((k) => this.keys.has(k))) dx -= 1;
    if (RIGHT.some((k) => this.keys.has(k))) dx += 1;
    if (dx || dy) {
      const l = Math.hypot(dx, dy);
      return { dx: dx / l, dy: dy / l };
    }
    return { dx: 0, dy: 0 };
  }

  // ---------- Joystick flottant ----------

  private setupJoystick(zone: HTMLElement): void {
    const base = document.createElement('div');
    base.className = 'joy-base';
    const knob = document.createElement('div');
    knob.className = 'joy-knob';
    base.appendChild(knob);
    document.body.appendChild(base);
    const R = 50;
    let id: number | null = null;
    let ox = 0;
    let oy = 0;
    const stick = this.session.stick;

    zone.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || id !== null) return;
      if (this.session.build.get().mode !== 'off' || this.session.ecran.get() !== 'jeu') return;
      if (e.clientX > window.innerWidth * 0.5) return;
      id = e.pointerId;
      ox = e.clientX;
      oy = e.clientY;
      base.style.left = `${ox}px`;
      base.style.top = `${oy}px`;
      base.classList.add('visible');
      knob.style.transform = 'translate(-50%, -50%)';
    });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - ox;
      let dy = e.clientY - oy;
      const l = Math.hypot(dx, dy);
      if (l > R) {
        dx = (dx / l) * R;
        dy = (dy / l) * R;
      }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      const dead = 8;
      stick.dx = l > dead ? dx / R : 0;
      stick.dy = l > dead ? dy / R : 0;
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      stick.dx = 0;
      stick.dy = 0;
      base.classList.remove('visible');
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }
}
