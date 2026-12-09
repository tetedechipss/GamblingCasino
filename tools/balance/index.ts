// npm run balance : un joueur automatique joue des dizaines de parties accélérées avec plusieurs stratégies,
// puis affiche le temps de chaque étape face aux objectifs (section 10 du cahier des charges)
// et repère les cartes bonus trop fortes ou inutiles.
// Options : --parties=N (par stratégie, 8 par défaut), --rapide (moins de parties), --cartes=0 (sans l'étude des cartes)
// --voyage=0 (sans le voyage complet), --voyage-seul (seulement le voyage complet, de la cave à la fin à Las Vegas)
import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import type { Content } from '../../src/sim/types.ts';
import { PROFILS, type Jalons, type Strategie } from './bot.ts';
import { loadContentFromDisk } from './content.ts';
import { formatMoney } from '../../src/sim/format.ts';
import type { Tache } from './worker.ts';

/** Joue toutes les tâches sur plusieurs fils de calcul. */
type SansId<T> = T extends unknown ? Omit<T, 'id'> : never;
async function executer<R>(taches: SansId<Tache>[]): Promise<R[]> {
  const n = Math.max(1, Math.min(taches.length, availableParallelism() - 1));
  const out: R[] = new Array(taches.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      const w = new Worker(new URL('./worker.ts', import.meta.url));
      while (next < taches.length) {
        const id = next++;
        out[id] = await new Promise<R>((ok, ko) => {
          w.once('message', (m: R) => ok(m));
          w.once('error', ko);
          w.postMessage({ ...taches[id], id });
        });
        w.removeAllListeners('error');
      }
      await w.terminate();
    }),
  );
  return out;
}

const arg = (name: string, d: number) => {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? Number(a.split('=')[1]) : d;
};
const rapide = process.argv.includes('--rapide');
const PARTIES = arg('parties', rapide ? 3 : 8);
const VOYAGE_SEUL = process.argv.includes('--voyage-seul');
const ETUDE_CARTES = arg('cartes', 1) !== 0 && !VOYAGE_SEUL;
const VOYAGE = arg('voyage', 1) !== 0;

const c: Content = loadContentFromDisk();
if (c.warnings.length) console.log(`(${c.warnings.length} avertissement(s) dans le contenu, voir le jeu en mode dev)`);

const mmss = (t: number | undefined) => (t === undefined ? '  —  ' : `${String(Math.floor(t / 60)).padStart(2)} min ${String(Math.round(t % 60)).padStart(2, '0')}`);
const median = (xs: number[]) => {
  if (!xs.length) return undefined;
  const a = [...xs].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m]! : (a[m - 1]! + a[m]!) / 2;
};

// ---------- 1. Rythme : temps de chaque étape ----------

interface Objectif {
  cle: keyof Omit<Jalons, 'cartes'>;
  nom: string;
  min: number;
  max: number;
  texte: string;
}
const OBJECTIFS: Objectif[] = [
  { cle: 'premierAchat', nom: 'Premier achat', min: 0, max: 30, texte: '< 30 s' },
  { cle: 'premierEmploye', nom: 'Premier employé', min: 120, max: 240, texte: '≈ 3 min' },
  { cle: 'premierCaissier', nom: 'Premier caissier', min: 0, max: Infinity, texte: '—' },
  { cle: 'automatise', nom: 'Cave automatisée', min: 480, max: 720, texte: '≈ 10 min' },
  { cle: 'cavePleine', nom: 'Cave remplie', min: 0, max: Infinity, texte: '—' },
  { cle: 'pretADemenager', nom: 'Prêt à déménager', min: 0, max: Infinity, texte: '—' },
  { cle: 'demenagement', nom: 'Premier déménagement', min: 1200, max: 1800, texte: '20 à 30 min' },
];

const DUREE = 60 * 60; // une heure de jeu au plus
const strategies = Object.keys(PROFILS) as Strategie[];
const t0 = Date.now();
const resultats = new Map<Strategie, Jalons[]>();
if (!VOYAGE_SEUL) {
  const taches = strategies.flatMap((strategie) =>
    Array.from({ length: PARTIES }, (_, k) => ({ type: 'rythme' as const, strategie, graine: 1000 + k * 7919, duree: DUREE })),
  );
  const res = await executer<{ jalons: Jalons }>(taches);
  strategies.forEach((st, i) => resultats.set(st, res.slice(i * PARTIES, (i + 1) * PARTIES).map((r) => r.jalons)));
}

if (!VOYAGE_SEUL) console.log(`\nRYTHME — ${PARTIES} parties par stratégie (médiane, et [plus rapide – plus lente])\n`);
const largeur = 22;
if (!VOYAGE_SEUL) {
let entete = 'Étape'.padEnd(largeur) + 'Objectif'.padEnd(13);
for (const st of strategies) entete += st.padEnd(32);
console.log(entete);
const verdicts: string[] = [];
for (const o of OBJECTIFS) {
  let ligne = o.nom.padEnd(largeur) + o.texte.padEnd(13);
  const toutes: number[] = [];
  for (const st of strategies) {
    const xs = resultats.get(st)!.map((j) => j[o.cle]).filter((x): x is number => x !== undefined);
    toutes.push(...xs);
    const manque = PARTIES - xs.length;
    const m = median(xs);
    const cell =
      m === undefined
        ? 'jamais'
        : `${mmss(m)} [${mmss(Math.min(...xs)).trim()}–${mmss(Math.max(...xs)).trim()}]${manque ? ` (${manque} jamais)` : ''}`;
    ligne += cell.padEnd(32);
  }
  console.log(ligne);
  const m = median(toutes);
  if (o.max < Infinity || o.min > 0) {
    const ok = m !== undefined && m >= o.min && m <= o.max;
    verdicts.push(`${ok ? '✔' : '✘'} ${o.nom} : ${mmss(m).trim()} (objectif ${o.texte})`);
  }
}
console.log('\nToutes stratégies confondues (médiane) :');
for (const v of verdicts) console.log('  ' + v);
}

// ---------- 2. Cartes : trop fortes ou inutiles ? ----------

if (ETUDE_CARTES) {
  // Chaque carte est donnée dès le début d'une partie « équilibrée » (ou de sa stratégie préférée),
  // puis on compare l'argent gagné en 15 minutes avec la même partie sans carte.
  const DUREE_CARTE = 15 * 60;
  const GRAINES = rapide ? [11, 12] : [11, 12, 13, 14];
  const pour = (famille: string): Strategie => (famille === 'machines' ? 'machines' : famille === 'tables' ? 'tables' : famille === 'luxe' ? 'deco' : 'equilibre');
  const cartes = Object.values(c.cartes).filter((k) => k.actif !== false);
  const taches: SansId<Tache>[] = [];
  const cle = (strat: Strategie, g: number, carte: string | null) => `${strat}|${g}|${carte ?? ''}`;
  const index = new Map<string, number>();
  const ajouter = (strategie: Strategie, graine: number, carte: string | null) => {
    const k = cle(strategie, graine, carte);
    if (index.has(k)) return;
    index.set(k, taches.length);
    taches.push({ type: 'carte', strategie, graine, duree: DUREE_CARTE, carte });
  };
  for (const k of cartes) for (const g of GRAINES) ajouter(pour(k.famille), g, null), ajouter(pour(k.famille), g, k.id);
  const res = await executer<{ gagne: number }>(taches);
  const gagne = (strat: Strategie, g: number, carte: string | null) => res[index.get(cle(strat, g, carte))!]!.gagne;
  const lignes: { id: string; nom: string; effet: number }[] = [];
  for (const k of cartes) {
    const strat = pour(k.famille);
    let avec = 0;
    let sans = 0;
    for (const g of GRAINES) {
      sans += gagne(strat, g, null);
      avec += gagne(strat, g, k.id);
    }
    lignes.push({ id: k.id, nom: k.nom, effet: avec / Math.max(1, sans) - 1 });
  }
  lignes.sort((a, b) => b.effet - a.effet);
  console.log(`\nCARTES — argent gagné en 15 min avec la carte dès le départ, comparé à sans carte (${GRAINES.length} parties chacune)\n`);
  const nonMesurable = new Set(['sieste-rentable', 'verre-de-bienvenue', 'serveurs-a-rollers']);
  // une légendaire doit être forte : le seuil « trop forte » dépend de la rareté
  const TROP_FORTE = { commun: 0.5, rare: 0.8, epique: 1.1, legendaire: 1.5 } as const;
  const RARETE = { commun: 'commune', rare: 'rare', epique: 'épique', legendaire: 'légendaire' } as const;
  for (const l of lignes) {
    const pct = `${l.effet >= 0 ? '+' : ''}${Math.round(l.effet * 100)} %`;
    const rarete = c.cartes[l.id]!.rarete;
    const note = nonMesurable.has(c.cartes[l.id]!.serie)
      ? '(hors ligne : non mesurable ici)'
      : l.effet > TROP_FORTE[rarete]
        ? `⚠ trop forte pour une carte ${RARETE[rarete]} ?`
        : l.effet < -0.05
          ? '⚠ fait perdre de l’argent seule (à combiner ?)'
          : l.effet < 0.03
            ? '⚠ presque inutile ici'
            : '';
    console.log(`  ${l.nom.padEnd(26)} ${RARETE[rarete].padEnd(11)} ${pct.padStart(7)}  ${note}`);
  }
}

// ---------- 3. Le voyage complet : de la cave à la fin à Las Vegas ----------

if (VOYAGE) {
  const N = arg('voyages', rapide ? 4 : 8);
  const STRATS: Strategie[] = ['equilibre', 'machines', 'tables', 'deco'];
  const taches = Array.from({ length: N }, (_, k) => ({ type: 'voyage' as const, strategie: STRATS[k % STRATS.length]!, graine: 5000 + k * 7919, duree: 16 * 3600 }));
  const res = await executer<{ jalons: Jalons }>(taches);
  const hm = (t: number | undefined) => (t === undefined ? '—' : `${Math.floor(t / 3600)} h ${String(Math.round((t % 3600) / 60)).padStart(2, '0')}`);
  const mn = (t: number | undefined) => (t === undefined ? '—' : `${Math.round(t / 60)} min`);
  console.log(`\nVOYAGE COMPLET — ${N} parties (stratégies ${STRATS.join(', ')}), médianes\n`);
  console.log('Lieu'.padEnd(26) + 'Arrivée'.padEnd(10) + 'Durée'.padEnd(10) + 'Automatisé'.padEnd(12) + 'Prêt à partir'.padEnd(15) + 'Creux max'.padEnd(11) + 'Revenu au départ');
  const venues = Object.values(c.venues).sort((a, b) => a.numero - b.numero);
  let autoPrec = Infinity;
  const verdictsV: string[] = [];
  for (const v of venues) {
    const ls = res.map((r) => r.jalons.lieux[v.numero]).filter((l) => l !== undefined);
    const med = (f: (l: (typeof ls)[number]) => number | undefined) => median(ls.map(f).filter((x): x is number => x !== undefined));
    const arrivee = med((l) => l.arrivee);
    const duree = med((l) => (l.depart !== undefined ? l.depart - l.arrivee : undefined));
    const auto = med((l) => (l.automatise !== undefined ? l.automatise - l.arrivee : undefined));
    const creux = med((l) => l.attenteMax);
    console.log(
      `${v.numero}. ${v.nom.slice(0, 22)}`.padEnd(26) +
        hm(arrivee).padEnd(10) +
        mn(duree).padEnd(10) +
        mn(auto).padEnd(12) +
        mn(med((l) => (l.pret !== undefined ? l.pret - l.arrivee : undefined))).padEnd(15) +
        `${Math.round(creux ?? 0)} s`.padEnd(11) +
        `${formatMoney(med((l) => l.revenu) ?? 0)}/s` +
        (ls.length < N ? `  (${N - ls.length} partie(s) jamais arrivée(s))` : ''),
    );
    if (auto !== undefined) {
      verdictsV.push(`${auto < autoPrec ? '✔' : '✘'} ${v.nom} : automatisé en ${mn(auto)}${autoPrec < Infinity ? ` (lieu précédent : ${mn(autoPrec)})` : ''}`);
      autoPrec = auto;
    }
    if (creux !== undefined && creux > 120) verdictsV.push(`✘ ${v.nom} : ${Math.round(creux)} s d'affilée sans rien à acheter ni à choisir`);
  }
  const dernier = Math.max(...venues.map((v) => v.numero));
  const vegas = median(res.map((r) => r.jalons.lieux[dernier]?.arrivee).filter((x): x is number => x !== undefined));
  const fin = median(res.map((r) => r.jalons.fin).filter((x): x is number => x !== undefined));
  verdictsV.unshift(`${vegas !== undefined && vegas >= 6 * 3600 && vegas <= 9 * 3600 ? '✔' : '✘'} Arrivée à Las Vegas : ${hm(vegas)} (objectif 6 à 9 h)`);
  console.log(`\nFin du voyage (dernier objectif) : ${hm(fin)}`);
  for (const v of verdictsV) console.log('  ' + v);
}

console.log(`\n(${((Date.now() - t0) / 1000).toFixed(0)} s de calcul)`);
