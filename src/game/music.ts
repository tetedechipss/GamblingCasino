// Musique de fond discrète, générée par le code (aucun fichier audio) : une petite boucle par lieu,
// décrite dans venues.json (« musique » : tempo, gamme, accords, timbres, batterie).
// Désactivable dans Options (« Musique »), indépendamment des petits sons.
import type { Session } from '../app/session.ts';
import type { MusiqueDef } from '../sim/types.ts';
import { audioCtx } from './sfx.ts';

/** Volume général de la musique (elle doit rester en fond). */
const MASTER = 0.07;
const LOOKAHEAD = 0.25;
const TICK_MS = 60;

let session: Session | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let current: { venueId: string; def: MusiqueDef } | null = null;
/** Prochain huitième de temps à jouer. */
let step = 0;
let nextTime = 0;
let timer: number | null = null;

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Petit générateur pseudo-aléatoire : la même mesure rejoue la même mélodie (une vraie boucle). */
function seeded(n: number): () => number {
  let x = (n * 2654435761) >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 10000) / 10000;
  };
}

function note(ctx: AudioContext, type: OscillatorType, freq: number, t: number, dur: number, vol: number): void {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function hit(ctx: AudioContext, t: number, dur: number, vol: number, freq: number, kind: BiquadFilterType): void {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = kind;
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master!);
  src.start(t);
  src.stop(t + dur + 0.02);
}

function kick(ctx: AudioContext, t: number, vol: number): void {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(120, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + 0.2);
}

/** Note de la gamme au degré d (les degrés au-delà de la gamme montent d'une octave). */
function degre(m: MusiqueDef, d: number): number {
  const n = m.gamme.length;
  const oct = Math.floor(d / n);
  return m.tonique + m.gamme[((d % n) + n) % n]! + 12 * oct;
}

/** Joue le huitième de temps numéro `k` (8 par mesure) à l'instant t. */
function playStep(ctx: AudioContext, m: MusiqueDef, k: number, t: number, eighth: number): void {
  const bar = Math.floor(k / 8);
  const pos = k % 8;
  const root = m.accords[bar % m.accords.length] ?? 0;
  const vol = m.volume;
  // basse : temps 1 et 3 (la fondamentale), petite note de passage au temps 4
  if (pos === 0 || pos === 4) note(ctx, m.basse, midi(degre(m, root) - 24), t, eighth * 1.8, 0.5 * vol);
  if (pos === 6 && bar % 2 === 1) note(ctx, m.basse, midi(degre(m, root + 4) - 24), t, eighth * 0.9, 0.35 * vol);
  // accord doux au début de chaque mesure
  if (pos === 0) for (const d of [0, 2, 4]) note(ctx, 'sine', midi(degre(m, root + d) - 12), t, eighth * 7, 0.1 * vol);
  // mélodie : une phrase qui se répète toutes les 2 boucles d'accords
  const rnd = seeded((bar % (m.accords.length * 2)) * 8 + pos + 1);
  if (rnd() < m.densite) {
    const chordTone = rnd() < 0.6;
    const d = chordTone ? root + [0, 2, 4][Math.floor(rnd() * 3)]! : root + Math.floor(rnd() * 7) - 1;
    const len = rnd() < 0.3 ? eighth * 1.8 : eighth * 0.9;
    note(ctx, m.melodie, midi(degre(m, d)), t, len, (m.melodie === 'sine' || m.melodie === 'triangle' ? 0.22 : 0.09) * vol);
  }
  // batterie légère
  if (m.batterie === 'balais') {
    if (pos === 2 || pos === 6) hit(ctx, t, 0.12, 0.12 * vol, 2500, 'bandpass');
    if (pos % 2 === 1) hit(ctx, t, 0.05, 0.04 * vol, 6000, 'highpass');
  } else if (m.batterie === 'disco') {
    if (pos % 2 === 0) kick(ctx, t, 0.45 * vol);
    if (pos % 2 === 1) hit(ctx, t, 0.05, 0.08 * vol, 7000, 'highpass');
    if (pos === 2 || pos === 6) hit(ctx, t, 0.15, 0.12 * vol, 1800, 'bandpass');
  }
}

function wanted(): { venueId: string; def: MusiqueDef } | null {
  if (!session?.settings.get().musique) return null;
  // page d'accueil : sa propre petite mélodie (cinematiques.json → accueil.musique)
  if (session.ecran.get() === 'accueil') {
    const m = session.content.histoire?.accueil.musique;
    return m ? { venueId: 'accueil', def: m } : null;
  }
  const v = session.content.venues[session.state.venueId];
  return v?.musique ? { venueId: v.id, def: v.musique } : null;
}

function tick(): void {
  const ctx = audioCtx();
  if (!ctx || ctx.state !== 'running' || document.hidden) return;
  if (!master) {
    master = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200; // un son feutré, qui ne fatigue pas
    master.connect(lp).connect(ctx.destination);
  }
  const w = wanted();
  if (!w) {
    if (current) master.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    current = null;
    return;
  }
  if (!current || current.venueId !== w.venueId || current.def !== w.def) {
    // nouveau lieu (ou musique remise) : on repart du début de la boucle
    current = w;
    step = 0;
    nextTime = ctx.currentTime + 0.1;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(0, ctx.currentTime);
    master.gain.linearRampToValueAtTime(MASTER, ctx.currentTime + 2);
  }
  const m = current.def;
  const eighth = 30 / m.tempo;
  if (nextTime < ctx.currentTime - 0.5) nextTime = ctx.currentTime + 0.05; // l'onglet était en pause
  while (nextTime < ctx.currentTime + LOOKAHEAD) {
    const swing = step % 2 === 1 ? (m.swing ?? 0) * eighth : 0;
    playStep(ctx, m, step, nextTime + swing, eighth);
    step++;
    nextTime += eighth;
  }
}

export function initMusic(s: Session): void {
  session = s;
  if (timer === null) timer = window.setInterval(tick, TICK_MS);
}
