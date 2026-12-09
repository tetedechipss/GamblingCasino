// Habits de mariage dessinés par-dessus n'importe quelle image de client (composée ou importée) :
// robe blanche + voile, ou costume noir + nœud papillon. On ne connaît pas le dessin à l'avance : on lit sa silhouette
// (les pixels opaques) image par image, on repère le cou, puis on peint le corps en gardant le contour, les mains et les pieds.
// Pur (sans Phaser ni DOM) : utilisé par le jeu (RoomScene) et par l'atelier PNJ (aperçu et réglage).

export type Tenue = 'robe' | 'costume';

/** Réglage d'un client (npc.json → « mariage ») : décalage du cou en pixels (+ = plus bas, - = plus haut). */
export interface ReglageMariage {
  cou?: number;
}

type RGBA = [number, number, number, number];
const CONTOUR: RGBA = [26, 16, 32, 255];
const BLANC: RGBA = [248, 246, 240, 255];
const BLANC_OMBRE: RGBA = [214, 208, 226, 255];
const ROSE: RGBA = [248, 168, 200, 255];
const VOILE: RGBA = [255, 255, 255, 170];
const NOIR: RGBA = [34, 32, 46, 255];
const NOIR_CLAIR: RGBA = [58, 56, 74, 255];
const CHEMISE: RGBA = [250, 250, 250, 255];
const PANTALON: RGBA = [52, 52, 66, 255];
const ROUGE: RGBA = [228, 48, 74, 255];
const VERT: RGBA = [58, 138, 58, 255];

/** Part de la hauteur du personnage (du haut de la tête aux pieds) où se trouve le cou, pour un client « normal ». */
const COU = 0.56;

/**
 * Habille toutes les images 32×32 d'une planche (ou d'une image simple), en place.
 * `data` : pixels RGBA de l'image entière (largeur w, hauteur h, multiples de 32).
 */
export function habiller(data: Uint8ClampedArray | Uint8Array, w: number, h: number, tenue: Tenue, reglage: ReglageMariage = {}): void {
  for (let fy = 0; fy + 32 <= h; fy += 32) for (let fx = 0; fx + 32 <= w; fx += 32) habillerImage(data, w, fx, fy, tenue, reglage);
}

function habillerImage(data: Uint8ClampedArray | Uint8Array, w: number, fx: number, fy: number, tenue: Tenue, reglage: ReglageMariage): void {
  const idx = (x: number, y: number) => ((fy + y) * w + fx + x) * 4;
  const opaque = (x: number, y: number) => x >= 0 && y >= 0 && x < 32 && y < 32 && data[idx(x, y) + 3]! > 40;
  const set = (x: number, y: number, c: RGBA) => {
    if (x < 0 || y < 0 || x >= 32 || y >= 32) return;
    const i = idx(x, y);
    const a = c[3] / 255;
    if (a >= 1 || data[i + 3] === 0) {
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = c[3];
      return;
    }
    for (let k = 0; k < 3; k++) data[i + k] = Math.round(c[k]! * a + data[i + k]! * (1 - a));
    data[i + 3] = Math.max(data[i + 3]!, c[3]);
  };
  // la silhouette : premières et dernières lignes opaques, et la largeur de chaque ligne
  let haut = -1;
  let bas = -1;
  const debut: number[] = [];
  const fin: number[] = [];
  for (let y = 0; y < 32; y++) {
    debut[y] = -1;
    fin[y] = -1;
    for (let x = 0; x < 32; x++)
      if (opaque(x, y)) {
        if (debut[y] === -1) debut[y] = x;
        fin[y] = x;
      }
    if (debut[y]! >= 0) {
      if (haut < 0) haut = y;
      bas = y;
    }
  }
  if (haut < 0 || bas - haut < 8) return;
  const cou = Math.max(haut + 3, Math.min(bas - 4, haut + Math.round((bas - haut) * COU) + Math.round(reglage.cou ?? 0)));
  /** Pixel « intérieur » : opaque, et ses quatre voisins aussi (le contour reste dessiné). */
  const dedans = (x: number, y: number) => opaque(x, y) && opaque(x - 1, y) && opaque(x + 1, y) && opaque(x, y - 1) && opaque(x, y + 1);
  // on décide d'abord quoi peindre (sans se laisser tromper par ce qu'on vient de peindre)
  const interieur: boolean[] = [];
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) interieur[y * 32 + x] = dedans(x, y);
  const corpsBas = bas - 1; // la dernière ligne (les chaussures) ne change pas
  const taille = cou + Math.max(2, Math.round((corpsBas - cou) * 0.4));
  // milieu du corps, sous le cou
  const ligne = Math.min(corpsBas, cou + 2);
  const milieu = debut[ligne]! >= 0 ? Math.round((debut[ligne]! + fin[ligne]!) / 2) : 16;

  if (tenue === 'robe') {
    for (let y = cou; y <= corpsBas; y++)
      for (let x = 0; x < 32; x++) {
        if (!interieur[y * 32 + x]) continue;
        set(x, y, x === debut[y]! + 1 ? BLANC_OMBRE : BLANC);
      }
    // la jupe s'évase sous la taille, au-delà de la silhouette, avec son propre contour
    for (let y = taille + 1; y <= corpsBas; y++) {
      if (debut[y]! < 0) continue;
      const k = Math.min(4, Math.floor((y - taille) / 2));
      for (let i = 1; i <= k; i++) {
        set(debut[y]! - i + 1, y, BLANC);
        set(fin[y]! + i - 1, y, BLANC);
      }
      set(debut[y]! - k, y, CONTOUR);
      set(fin[y]! + k, y, CONTOUR);
    }
    // ourlet du bas, ceinture rose, petites dentelles
    const ourlet = corpsBas;
    if (debut[ourlet]! >= 0) {
      const k = Math.min(4, Math.floor((ourlet - taille) / 2));
      for (let x = debut[ourlet]! - k; x <= fin[ourlet]! + k; x++) set(x, ourlet, x === debut[ourlet]! - k || x === fin[ourlet]! + k ? CONTOUR : BLANC);
    }
    for (let x = 0; x < 32; x++) if (interieur[taille * 32 + x]) set(x, taille, ROSE);
    for (let y = taille + 2; y <= corpsBas; y += 2) for (let x = 0; x < 32; x++) if (interieur[y * 32 + x] && (x + y) % 4 === 0) set(x, y, BLANC_OMBRE);
    // bouquet tenu devant (côté où il regarde : à droite)
    const by = Math.min(corpsBas - 1, taille);
    if (fin[by]! >= 0) {
      const bx = fin[by]! - 1;
      set(bx, by - 1, ROUGE);
      set(bx + 1, by - 1, ROSE);
      set(bx, by - 2, ROSE);
      set(bx + 1, by - 2, ROUGE);
      set(bx, by, VERT);
    }
    // voile : du haut de la tête jusque dans le dos (à gauche), un peu transparent
    for (let y = haut + 1; y <= Math.min(corpsBas, cou + 5); y++) {
      const x0 = debut[y]!;
      if (x0 < 0) continue;
      const large = 1 + Math.min(3, Math.floor((y - haut) / 3));
      for (let i = 1; i <= large; i++) set(x0 - i, y, VOILE);
    }
    // couronne de fleurs sur le haut de la tête
    const ch = haut + 1;
    if (debut[ch]! >= 0)
      for (let x = debut[ch]!; x <= fin[ch]!; x++) {
        if (!opaque(x, ch)) continue;
        set(x, ch, (x - debut[ch]!) % 3 === 1 ? ROSE : BLANC);
      }
    return;
  }

  // costume : veste noire jusqu'aux hanches, pantalon, chemise blanche, nœud papillon, rose à la boutonnière
  for (let y = cou; y <= corpsBas; y++)
    for (let x = 0; x < 32; x++) {
      if (!interieur[y * 32 + x]) continue;
      set(x, y, y <= taille + 1 ? (x === debut[y]! + 1 ? NOIR_CLAIR : NOIR) : PANTALON);
    }
  const avant = Math.min(31, milieu + 1);
  for (let y = cou; y <= Math.min(taille, cou + 4); y++) {
    const large = Math.max(0, 1 - Math.floor((y - cou) / 3));
    for (let x = avant - large; x <= avant + large; x++) if (interieur[y * 32 + x]) set(x, y, CHEMISE);
  }
  // nœud papillon
  for (const dx of [-1, 0, 1, 2]) if (opaque(avant + dx, cou)) set(avant + dx, cou, dx === 0 || dx === 1 ? NOIR : NOIR_CLAIR);
  if (opaque(avant, cou + 1)) set(avant, cou + 1, NOIR);
  // rose à la boutonnière
  const rx = Math.max(debut[cou + 2] ?? 0, avant - 3);
  if (interieur[(cou + 2) * 32 + rx]) {
    set(rx, cou + 2, ROUGE);
    if (interieur[(cou + 3) * 32 + rx]) set(rx, cou + 3, VERT);
  }
}
