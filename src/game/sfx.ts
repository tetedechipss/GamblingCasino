// Petits sons synthétisés (pas de fichier audio pour l'instant) et vibrations.
// Le son ne démarre qu'après le premier appui (règle des navigateurs).
import type { Session } from '../app/session.ts';

let ctx: AudioContext | null = null;
let session: Session | null = null;

export function initSfx(s: Session): void {
  session = s;
  const unlock = () => {
    if (!ctx) {
      try {
        ctx = new AudioContext();
      } catch {
        ctx = null;
      }
    }
    void ctx?.resume();
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, slideTo?: number): void {
  if (!ctx || !session?.settings.get().son || ctx.state !== 'running') return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  coin(): void {
    tone(988, 0.08, 'square', 0.05);
    tone(1319, 0.14, 'square', 0.05, 0.07);
  },
  buy(): void {
    tone(523, 0.08, 'triangle', 0.08);
    tone(659, 0.08, 'triangle', 0.08, 0.08);
    tone(784, 0.16, 'triangle', 0.08, 0.16);
  },
  place(): void {
    tone(180, 0.12, 'sine', 0.15, 0, 90);
  },
  error(): void {
    tone(160, 0.15, 'sawtooth', 0.04);
  },
  door(): void {
    tone(330, 0.05, 'triangle', 0.03);
  },
  /** Paquet de cartes : il tremble, puis éclate en scintillant. */
  pack(): void {
    for (let i = 0; i < 6; i++) tone(200 + i * 40, 0.06, 'square', 0.03, i * 0.13);
    [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, 0.85 + i * 0.07));
    tone(2637, 0.4, 'sine', 0.04, 1.25);
  },
  /** Carte choisie. */
  card(): void {
    tone(659, 0.1, 'triangle', 0.08);
    tone(988, 0.1, 'triangle', 0.08, 0.09);
    tone(1319, 0.25, 'triangle', 0.08, 0.18);
  },
};

export function vibrate(ms: number): void {
  if (!session?.settings.get().vibrations) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    // non supporté (iPhone) : sans importance
  }
}
