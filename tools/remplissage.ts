// Remplissage maximum de la salle de départ de chaque lieu (lot 1 des retouches) : rangement automatique serré,
// avec plusieurs mélanges d'objets du lieu. Lancer : node tools/remplissage.ts
import { loadContentFromDisk } from './balance/content.ts';
import { createGame, newEquipment, startZones } from '../src/sim/game.ts';
import { fillRatio } from '../src/sim/grid.ts';
import { packedPlacement } from '../src/sim/packing.ts';
import type { Content, PlacedEquipment, VenueDef } from '../src/sim/types.ts';

const c: Content = loadContentFromDisk();

/** Pose tant que ça rentre, dans l'ordre de la liste (on passe au suivant quand un objet ne rentre plus). */
function remplir(v: VenueDef, depart: PlacedEquipment[], ordre: string[]): number {
  const room = { venue: v, zones: startZones(v) };
  const eq = [...depart];
  let uid = 1000;
  for (const id of ordre) {
    for (;;) {
      const spot = packedPlacement(c, room, eq, id);
      if (!spot) break;
      eq.push(newEquipment(uid++, id, spot.x, spot.y, spot.rot, 0));
    }
  }
  return fillRatio(c, room, eq);
}

for (const v of Object.values(c.venues).sort((a, b) => a.numero - b.numero)) {
  const s = createGame(c, 1, v.id);
  const ici = Object.values(c.equipment).filter((d) => d.lieux.includes(v.id));
  const tables = ici.filter((d) => d.categorie === 'table').map((d) => d.id);
  const machines = ici.filter((d) => d.categorie === 'machine').map((d) => d.id);
  const petits = ici.filter((d) => d.largeur * d.hauteur <= 4 && !d.couche).map((d) => d.id);
  const essais: Record<string, string[]> = {
    'machines puis petits objets': [...machines, ...petits],
    'tables puis machines puis petits': [...tables, ...machines, ...petits],
    'petits objets seuls': petits,
  };
  const z = v.zones.find((q) => q.prix === 0)!;
  const res = Object.entries(essais).map(([nom, o]) => {
    const avec = remplir(v, s.equipment, o);
    const sans = remplir(v, [], o);
    return `${nom} : ${Math.round(avec * 100)} % (table de départ gardée), ${Math.round(sans * 100)} % (salle vide)`;
  });
  console.log(`${v.numero}. ${v.nom} — salle de départ ${z.largeur} × ${z.hauteur}, seuil ${Math.round(v.remplissageDemenagement * 100)} %`);
  for (const r of res) console.log('   ' + r);
}
