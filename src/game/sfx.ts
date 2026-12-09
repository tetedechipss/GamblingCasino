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

/** Le contexte audio (créé au premier appui), partagé avec la musique. */
export function audioCtx(): AudioContext | null {
  return ctx;
}

/** Un son fréquent (pannes…) ne se répète pas plus d'une fois par `ms`. */
const lastPlayed: Record<string, number> = {};
function throttle(key: string, ms: number): boolean {
  const now = performance.now();
  if ((lastPlayed[key] ?? -Infinity) > now - ms) return false;
  lastPlayed[key] = now;
  return true;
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
  /** Jackpot : sonnerie de machine à sous qui s'emballe. */
  jackpot(): void {
    for (let i = 0; i < 10; i++) tone(i % 2 ? 1319 : 1047, 0.09, 'square', 0.045, i * 0.09);
    for (let i = 0; i < 14; i++) tone(2000 + Math.random() * 1500, 0.05, 'sine', 0.03, 0.2 + i * 0.1);
  },
  /** Le patron hurle (« BWAAAAH ! ») : une voix qui monte, tremble et s'écroule. */
  cri(): void {
    tone(220, 0.35, 'sawtooth', 0.06, 0.15, 520);
    for (let i = 0; i < 8; i++) tone(520 + (i % 2) * 60, 0.12, 'sawtooth', 0.05, 0.5 + i * 0.1);
    tone(520, 0.6, 'sawtooth', 0.05, 1.3, 110);
  },
  /** Grosse mise perdue par un client : tiroir-caisse. */
  grosseMise(): void {
    tone(1568, 0.06, 'square', 0.05);
    tone(2093, 0.3, 'square', 0.05, 0.06);
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'triangle', 0.07, 0.2 + i * 0.08));
  },
  /** Fusée de feu d'artifice qui monte (sifflement), puis l'explosion. */
  fusee(): void {
    tone(600, 0.4, 'sine', 0.02, 0, 1800);
  },
  pop(): void {
    tone(120, 0.18, 'square', 0.05, 0, 60);
    for (let i = 0; i < 4; i++) tone(1500 + Math.random() * 2500, 0.05, 'sine', 0.015, 0.05 + i * 0.05);
  },
  /** Début d'une fête ou d'un spectacle : petite fanfare. */
  fete(): void {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.14, 'square', 0.035, i * 0.11));
    tone(1319, 0.4, 'triangle', 0.05, 0.7);
  },
  /** Tour de magie réussi : petite cascade scintillante. */
  magie(): void {
    if (!throttle('magie', 400)) return;
    [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone(f, 0.12, 'triangle', 0.03, i * 0.06));
  },
  /** Tour raté : trombone triste « wouin wouin wouiiin ». */
  rate(): void {
    if (!throttle('rate', 400)) return;
    [[311, 0], [294, 0.35], [277, 0.7]].forEach(([f, d]) => tone(f!, 0.32, 'sawtooth', 0.03, d));
    tone(262, 0.9, 'sawtooth', 0.03, 1.05, 240);
  },
  /** Le parrain arrive : trois notes graves et menaçantes. */
  parrain(): void {
    [147, 139, 110].forEach((f, i) => tone(f, 0.45, 'sawtooth', 0.04, i * 0.35));
  },
  /** Une demande attend une réponse : petite sonnette. */
  demande(): void {
    tone(1568, 0.08, 'sine', 0.06);
    tone(2093, 0.18, 'sine', 0.05, 0.1);
  },
  /** Fin du voyage : grande fanfare. */
  fin(): void {
    [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'square', 0.04, i * 0.16));
    [1047, 1319, 1568].forEach((f) => tone(f, 1.2, 'triangle', 0.035, 1.2));
  },
  /** Une machine tombe en panne : « bzzt-clonk ». */
  panne(): void {
    if (!throttle('panne', 1500)) return;
    tone(90, 0.12, 'sawtooth', 0.04, 0, 60);
    tone(70, 0.1, 'square', 0.03, 0.12);
  },
  /** Un tricheur est attrapé : petit sifflet. */
  sifflet(): void {
    if (!throttle('sifflet', 800)) return;
    tone(2093, 0.08, 'sine', 0.05);
    tone(2093, 0.18, 'sine', 0.05, 0.12);
  },
  /** Boisson servie : « glouglou ». */
  boisson(): void {
    if (!throttle('boisson', 600)) return;
    tone(500, 0.06, 'sine', 0.035, 0, 700);
    tone(600, 0.06, 'sine', 0.03, 0.07, 800);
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
