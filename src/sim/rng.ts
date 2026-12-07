// Générateur aléatoire à graine (mulberry32). Son état vit dans la sauvegarde :
// même graine + mêmes actions = même partie.

export interface HasRng {
  rng: number;
}

export function random(s: HasRng): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randRange(s: HasRng, min: number, max: number): number {
  return min + random(s) * (max - min);
}

export function pick<T>(s: HasRng, list: readonly T[]): T | undefined {
  if (list.length === 0) return undefined;
  return list[Math.floor(random(s) * list.length)];
}

export function pickWeighted<T>(s: HasRng, list: readonly T[], weight: (t: T) => number): T | undefined {
  const total = list.reduce((a, t) => a + Math.max(0, weight(t)), 0);
  if (total <= 0) return undefined;
  let r = random(s) * total;
  for (const t of list) {
    r -= Math.max(0, weight(t));
    if (r < 0) return t;
  }
  return list[list.length - 1];
}
