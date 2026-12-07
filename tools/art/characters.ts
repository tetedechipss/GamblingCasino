// Personnages « grosse tête » de 32×32, tournés vers la droite.
// Une planche complète fait 128×96 : ligne 1 immobile, ligne 2 marche, ligne 3 assis (4 images chacune).
import { Pix, hex, shade, type RGBA } from './pixels.ts';

export interface CharSpec {
  peau: string;
  cheveux?: string;
  coiffure: 'court' | 'chignon' | 'chauve' | 'tonsure' | 'long' | 'gomina';
  haut: string;
  bas: string;
  robe?: boolean;
  tete?: 'humain' | 'pigeon';
  chapeau?: 'visiere' | 'feutre' | 'aucun';
  chapeauCouleur?: string;
  lunettes?: 'rondes' | 'soleil';
  cravate?: string;
  collier?: string;
  barbe?: string;
  accessoire?: 'calculatrice' | 'sac' | 'chapelet';
  pointInterrogation?: boolean;
}

const OUTLINE = hex('#1a1020');

interface Pose {
  dy: number; // décalage vertical du corps entier
  headDy: number; // décalage de la tête (respiration)
  legs: 0 | 1 | 2 | 3; // phase de marche
  sitting: boolean;
  arm: number; // bras levé (0 ou 1)
}

function drawLegs(p: Pix, s: CharSpec, pose: Pose): void {
  const pant = hex(s.bas);
  const shoe = hex('#2a2030');
  const y0 = 26 + pose.dy;
  if (pose.sitting) {
    // assis sur un tabouret de bar : cuisses à plat vers l'avant, bas des jambes qui pend
    if (s.robe) {
      const r = shade(hex(s.haut), -0.1);
      p.rect(12, y0, 9, 2, r);
      p.rect(18, y0 + 2, 3, 2, r);
    } else {
      p.rect(13, y0, 8, 2, pant);
      p.rect(18, y0 + 2, 3, 2, shade(pant, -0.1));
    }
    p.rect(18, y0 + 4, 4, 1, shoe);
    return;
  }
  if (s.robe) {
    const r = hex(s.haut);
    p.rect(11, y0, 10, 4, shade(r, -0.1));
    const off = pose.legs === 1 ? 1 : pose.legs === 3 ? -1 : 0;
    p.rect(12 + off, y0 + 4, 3, 1, shoe);
    p.rect(17 - off, y0 + 4, 3, 1, shoe);
    return;
  }
  const back = pose.legs === 1 ? -2 : pose.legs === 3 ? 2 : 0;
  const front = -back;
  p.rect(13 + back, y0, 3, 4, shade(pant, -0.2));
  p.rect(13 + back, y0 + 4, 3, 1, shoe);
  p.rect(16 + front, y0, 3, 4, pant);
  p.rect(16 + front, y0 + 4, 4, 1, shoe);
}

function drawBody(p: Pix, s: CharSpec, pose: Pose): void {
  const top = hex(s.haut);
  const y0 = 19 + pose.dy + (pose.sitting ? 1 : 0);
  p.rect(11, y0, 10, 8, top);
  p.rect(11, y0, 2, 8, shade(top, -0.18)); // ombre côté dos
  p.rect(12, y0 + 6, 8, 1, shade(top, -0.1));
  if (s.cravate) {
    p.rect(17, y0, 2, 5, hex(s.cravate));
    p.set(17, y0 + 5, hex(s.cravate));
  }
  if (s.collier) {
    const c = hex(s.collier);
    for (let x = 14; x <= 19; x++) p.set(x, y0 + ((x === 14 || x === 19) ? 0 : 1), c);
  }
  // bras
  const skin = hex(s.peau);
  if (pose.sitting && pose.arm) {
    p.rect(20, y0 - 2, 2, 4, top);
    p.rect(20, y0 - 3, 2, 1, skin);
  } else {
    p.rect(20, y0 + 1, 2, 5, top);
    p.rect(20, y0 + 6, 2, 1, skin);
  }
  if (s.accessoire === 'calculatrice') {
    p.rect(21, y0 + 3, 3, 4, hex('#3b3f4a'));
    p.set(22, y0 + 4, hex('#9be37a'));
  } else if (s.accessoire === 'sac') {
    p.rect(8, y0 + 3, 4, 4, hex('#7a3b8f'));
    p.set(9, y0 + 2, hex('#7a3b8f'));
    p.set(10, y0 + 2, hex('#7a3b8f'));
  } else if (s.accessoire === 'chapelet') {
    p.rect(15, y0 + 5, 1, 1, hex('#e8d28a'));
    p.rect(16, y0 + 6, 1, 1, hex('#e8d28a'));
  }
  if (s.robe) {
    p.rect(11, y0 + 5, 10, 1, hex('#e8d28a')); // cordelette
  }
}

function drawHumanHead(p: Pix, s: CharSpec, cy: number): void {
  const skin = hex(s.peau);
  const hair = s.cheveux ? hex(s.cheveux) : skin;
  // cou
  p.rect(14, cy + 6, 4, 2, shade(skin, -0.2));
  if (s.coiffure === 'long') p.ellipse(13, cy + 2, 7, 8, shade(hair, -0.15));
  p.ellipse(16, cy, 8, 7.5, skin);
  p.ellipse(13, cy + 1, 4, 5, shade(skin, -0.08)); // ombre arrière
  // oreille
  p.rect(10, cy, 2, 3, shade(skin, -0.15));
  // cheveux
  switch (s.coiffure) {
    case 'court':
    case 'long':
      p.ellipse(15, cy - 4, 8, 4.5, hair);
      p.rect(8, cy - 4, 5, 6, hair);
      p.rect(20, cy - 6, 3, 2, shade(hair, 0.2));
      break;
    case 'gomina':
      p.ellipse(15, cy - 4, 8.5, 4, hair);
      p.rect(8, cy - 3, 4, 5, hair);
      p.line(13, cy - 6, 21, cy - 5, shade(hair, 0.35));
      break;
    case 'chignon':
      p.ellipse(15, cy - 4, 8, 4.5, hair);
      p.rect(8, cy - 4, 5, 7, hair);
      p.ellipse(11, cy - 8, 3.5, 3, shade(hair, -0.1));
      p.set(11, cy - 9, shade(hair, 0.3));
      break;
    case 'tonsure':
      p.rect(8, cy - 2, 4, 5, hair);
      p.ellipse(16, cy - 2, 8, 2, hair);
      p.ellipse(16, cy - 5, 5, 2.5, skin);
      p.set(15, cy - 6, shade(skin, 0.4));
      break;
    case 'chauve':
      p.set(17, cy - 5, shade(skin, 0.4));
      p.set(18, cy - 5, shade(skin, 0.4));
      break;
  }
  // yeux
  const eye = hex('#1a1020');
  p.rect(16, cy, 1, 2, eye);
  p.rect(20, cy, 1, 2, eye);
  p.set(16, cy, hex('#ffffff'));
  p.set(20, cy, hex('#ffffff'));
  // joue + bouche
  p.set(21, cy + 3, shade(hex('#ff7a8a'), 0.2));
  p.rect(18, cy + 4, 2, 1, shade(skin, -0.45));
  if (s.barbe) {
    const b = hex(s.barbe);
    p.rect(14, cy + 3, 9, 3, b);
    p.rect(18, cy + 4, 2, 1, shade(b, -0.4));
  }
  if (s.lunettes === 'rondes') {
    const g = hex('#2a2a3a');
    for (const ex of [16, 20]) {
      p.rect(ex - 1, cy - 2, 3, 1, g);
      p.rect(ex - 1, cy + 2, 3, 1, g);
      p.rect(ex - 2, cy - 1, 1, 3, g);
      p.rect(ex + 2, cy - 1, 1, 3, g);
      p.rect(ex - 1, cy - 1, 3, 3, [200, 230, 255, 70]);
    }
    p.line(11, cy, 13, cy, g);
  } else if (s.lunettes === 'soleil') {
    const g = hex('#111118');
    p.rect(15, cy - 1, 3, 3, g);
    p.rect(19, cy - 1, 3, 3, g);
    p.rect(17, cy - 1, 2, 1, g);
    p.line(12, cy - 1, 15, cy - 1, g);
    p.set(15, cy - 1, hex('#8fd3ff'));
    p.set(19, cy - 1, hex('#8fd3ff'));
  }
  // chapeau
  const hc = hex(s.chapeauCouleur ?? '#333333');
  if (s.chapeau === 'visiere') {
    p.rect(9, cy - 6, 14, 2, hc);
    p.rect(19, cy - 5, 7, 2, shade(hc, 0.2));
    p.set(25, cy - 4, shade(hc, -0.3));
  } else if (s.chapeau === 'feutre') {
    p.rect(6, cy - 6, 20, 2, shade(hc, -0.1));
    p.rect(9, cy - 11, 14, 5, hc);
    p.rect(9, cy - 7, 14, 1, hex('#c4373b'));
    p.set(12, cy - 10, shade(hc, 0.3));
  }
  if (s.pointInterrogation) {
    const q = hex('#ffffff');
    p.rect(15, cy - 4, 3, 1, q);
    p.set(18, cy - 3, q);
    p.set(18, cy - 2, q);
    p.set(17, cy - 1, q);
    p.set(16, cy, q);
    p.set(16, cy + 2, q);
  }
}

function drawPigeonHead(p: Pix, cy: number): void {
  const grey = hex('#8a90a8');
  p.rect(14, cy + 6, 4, 2, hex('#5e8f7a'));
  p.ellipse(16, cy, 7.5, 7, grey);
  p.ellipse(13, cy + 1, 4, 5, shade(grey, -0.12));
  // reflets du cou
  p.rect(10, cy + 4, 12, 2, hex('#5e8f7a'));
  p.rect(12, cy + 5, 8, 1, hex('#8a5ea0'));
  // bec
  p.rect(23, cy + 1, 3, 2, hex('#e8a23a'));
  p.set(26, cy + 2, hex('#c07a20'));
  p.rect(22, cy, 2, 1, hex('#f2eee6'));
  // oeil orange
  p.rect(18, cy - 1, 3, 3, hex('#f08a24'));
  p.set(19, cy, hex('#1a1020'));
  p.set(20, cy - 1, hex('#ffffff'));
}

function drawFrame(p: Pix, ox: number, oy: number, s: CharSpec, pose: Pose): void {
  const f = new Pix(32, 32);
  drawLegs(f, s, pose);
  drawBody(f, s, pose);
  const cy = 12 + pose.dy + pose.headDy + (pose.sitting ? 1 : 0);
  if (s.tete === 'pigeon') drawPigeonHead(f, cy);
  else drawHumanHead(f, s, cy);
  f.outline(OUTLINE);
  p.blit(f, ox, oy);
}

export function drawSingle(s: CharSpec): Pix {
  const p = new Pix(32, 32);
  drawFrame(p, 0, 0, s, { dy: 0, headDy: 0, legs: 0, sitting: false, arm: 0 });
  return p;
}

export function drawSheet(s: CharSpec): Pix {
  const p = new Pix(128, 96);
  const idle: Pose[] = [0, 0, 1, 1].map((h) => ({ dy: 0, headDy: h, legs: 0, sitting: false, arm: 0 }));
  const walk: Pose[] = ([0, 1, 2, 3] as const).map((l) => ({
    dy: l % 2 === 1 ? -1 : 0,
    headDy: 0,
    legs: l,
    sitting: false,
    arm: 0,
  }));
  const sit: Pose[] = [0, 1, 0, 1].map((a, i) => ({ dy: 0, headDy: i === 2 ? 1 : 0, legs: 0, sitting: true, arm: a }));
  [idle, walk, sit].forEach((row, r) => row.forEach((pose, c) => drawFrame(p, c * 32, r * 32, s, pose)));
  return p;
}

export const OUTLINE_COLOR: RGBA = OUTLINE;
