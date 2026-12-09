// Le tutoriel de la cave joué dans un vrai navigateur (Chromium via Playwright), comme un joueur :
// vrais appuis sur les boutons, patron déplacé au clavier (PC) ou au joystick tactile (téléphone horizontal).
//   - PC et petit téléphone : du début à la fin, dans l'ordre, avec une capture à chaque étape clé ;
//   - petit téléphone, « dans le désordre » : mauvais menu ouvert, table revendue en plein milieu, machine revendue sans argent
//     (le Parrain avance la somme), page rechargée au milieu d'une étape, puis « Passer le tutoriel » sur une nouvelle partie.
// Usage : lancer `npm run dev` dans un terminal, puis `npm run tuto` dans un autre. Captures dans test-results/tuto/.
import { chromium, type Browser } from '@playwright/test';
import { mkdirSync, rmSync } from 'node:fs';

const URL = process.env.URL ?? 'http://localhost:5173/';
const OUT = 'test-results/tuto';
/** Vitesse du jeu pendant les attentes (le patron, lui, est déplacé à vitesse normale). */
const VITE = 6;

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

interface Profil {
  id: string;
  w: number;
  h: number;
  dpr: number;
  tactile: boolean;
}
const PC: Profil = { id: 'pc', w: 1280, h: 720, dpr: 1, tactile: false };
const TEL: Profil = { id: 'se-h', w: 667, h: 375, dpr: 2, tactile: true };

class Echec extends Error {}

async function partie(navigateur: Browser, profil: Profil, desordre: boolean): Promise<string[]> {
  const nom = `${profil.id}${desordre ? '-desordre' : ''}`;
  const dossier = `${OUT}/${nom}`;
  rmSync(dossier, { recursive: true, force: true });
  mkdirSync(dossier, { recursive: true });
  const ctx = await navigateur.newContext({ viewport: { width: profil.w, height: profil.h }, deviceScaleFactor: profil.dpr, hasTouch: profil.tactile, isMobile: profil.tactile });
  const page = await ctx.newPage();
  const erreurs: string[] = [];
  page.on('console', (m) => {
    if (/GL Driver Message|GPU stall|CONTEXT_LOST_WEBGL|WebGL Context/.test(m.text())) return;
    if (m.type() === 'error' || m.type() === 'warning') erreurs.push(`[${m.type()}] ${m.text().slice(0, 200)}`);
  });
  page.on('pageerror', (e) => erreurs.push(`[exception] ${e.message}`));
  let n = 0;
  const capture = async (quoi: string) => {
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${dossier}/${String(++n).padStart(2, '0')}-${quoi}.png` });
    if (process.env.TRACE) console.log(nom, quoi, JSON.stringify(await page.evaluate(() => { const s = (window as Any).__session; const cl = s.state.clients.find((q: Any) => q.id === s.state.tuto?.cible); const fl = [...document.querySelectorAll('[data-testid=tuto-fleche]')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), e.className]; }); return { p: s.state.player, cl: cl && [cl.x, cl.y, cl.phase], proj: cl && s.projeter(cl.x, cl.y - 0.3), fl, act: s.state.patronAction }; })));
  };
  const vitesse = (v: number) => page.evaluate((x) => ((window as Any).__session.speed = x), v);

  // nouvelle partie (préparée depuis l'atelier : la page du jeu réenregistrerait sa partie en partant)
  await page.goto(URL + 'atelier');
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL + '?accueil=non');
  await page.waitForSelector('[data-testid=money]', { timeout: 30000 });

  /** Étape montrée par le Parrain (« fini » quand le tutoriel est terminé). */
  const etape = () =>
    page.evaluate(async () => {
      const T = await import('/src/sim/tutoriel.ts' as string);
      const s = (window as Any).__session;
      return (T.etapeAffichee(s.state, s.content) as string | null) ?? 'fini';
    });
  /** L'étape `id` est-elle montrée, ou déjà passée (le joueur automatique peut finir une étape entre deux coups d'œil) ? */
  const atteinte = (id: string) =>
    page.evaluate(async (voulue) => {
      const T = await import('/src/sim/tutoriel.ts' as string);
      const Ty = await import('/src/sim/types.ts' as string);
      const s = (window as Any).__session;
      const ici = (T.etapeAffichee(s.state, s.content) as string | null) ?? 'fini';
      const rang = (e: string) => (e === 'fini' ? Infinity : (Ty.ETAPES_TUTO as readonly string[]).indexOf(e));
      return ici === voulue || rang(ici) > rang(voulue);
    }, id);
  const attendre = async (id: string, secondes = 60) => {
    await vitesse(VITE);
    for (let t = 0; t < secondes * 5; t++) {
      if (await atteinte(id)) return vitesse(1);
      await page.waitForTimeout(200);
    }
    throw new Echec(`étape « ${id} » jamais atteinte (on est à « ${await etape()} »)`);
  };
  const attendreQue = async (quoi: string, test: () => Promise<boolean>, secondes = 60) => {
    await vitesse(VITE);
    for (let t = 0; t < secondes * 5; t++) {
      if (await test()) return vitesse(1);
      await page.waitForTimeout(200);
    }
    if (process.env.TRACE) console.log(nom, 'DUMP', JSON.stringify(await page.evaluate(() => { const st = (window as Any).__session.state; return { tuto: st.tuto, foc: document.activeElement?.tagName + "." + document.activeElement?.className, p: st.player, act: st.patronAction, cl: st.clients.map((q: Any) => [q.id, q.defId, q.phase, Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100, q.seat, q.targetUid]), file: st.fileArrivees, eq: st.equipment.map((e: Any) => [e.uid, e.defId, e.x, e.y]), staff: st.staff }; })));
    throw new Echec(`${quoi} : rien après ${secondes} s`);
  };
  const tuto = () => page.evaluate(() => ({ ...((window as Any).__session.state.tuto ?? {}) }) as Any);

  /** `anime` : bouton qui bouge (jamais « immobile » pour Playwright). */
  const toucher = async (sel: string, anime = false) => {
    const el = await page.waitForSelector(sel, { timeout: 5000 }).catch(() => null);
    if (!el) throw new Echec(`élément introuvable : ${sel}`);
    await (profil.tactile ? el.tap({ timeout: 5000, force: anime }) : el.click({ timeout: 5000, force: anime }));
    await page.waitForTimeout(250);
  };
  /** Une flèche du tutoriel montre-t-elle quelque chose ? */
  const fleche = async (quoi: string) => {
    const ok = await page.waitForSelector('[data-testid=tuto-fleche]', { timeout: 3000 }).catch(() => null);
    if (!ok) erreurs.push(`[tuto] pas de flèche : ${quoi}`);
  };
  /** Attend que le Parrain ait écrit sa dernière réplique (elles défilent toutes seules : on ne peut pas les passer). */
  const lire = async () => {
    await page.waitForSelector('[data-testid=tuto]', { timeout: 10000 });
    await page.waitForSelector('[data-testid=tuto][data-lu="1"]', { timeout: 45000 });
  };
  /** Une simple explication se termine toute seule une fois tout dit : on attend l'étape suivante. */
  const continuer = async (suivante: string) => {
    if (await page.$('[data-testid=tuto-suite]')) erreurs.push('[tuto] un bouton permet encore de passer les répliques');
    await attendre(suivante, 30);
  };
  // le texte de la boîte : 2 lignes au plus sur petit téléphone
  const lignes = async () => {
    const r = await page.evaluate(() => {
      const p = document.querySelector('[data-testid=tuto-texte]');
      if (!p) return 0;
      return Math.round(p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight));
    });
    if (profil.id === 'se-h' && r > 2) erreurs.push(`[tuto] ${r} lignes de texte à l'étape « ${await etape()} » (2 au plus)`);
  };

  // ---------- déplacer le patron (clavier ou joystick), en suivant un chemin calculé par le jeu ----------
  const cdp = profil.tactile ? await ctx.newCDPSession(page) : null;
  const jx = profil.w * 0.2;
  const jy = profil.h * 0.55;
  const joueur = () => page.evaluate(() => ({ ...(window as Any).__session.state.player }) as { x: number; y: number });
  /** Chemin du patron (en cases du décor) jusqu'à la petite case où il peut aller la plus proche de (x, y) : parcours en largeur. */
  const chemin = (x: number, y: number) =>
    page.evaluate(
      async ([tx, ty]) => {
        const G = await import('/src/sim/game.ts' as string);
        const Gr = await import('/src/sim/grid.ts' as string);
        const s = (window as Any).__session;
        const st = s.state;
        const l = Gr.buildLayout(G.roomOf(st, s.content), s.content, st.equipment);
        const libre = (cx: number, cy: number) => cx >= 0 && cy >= 0 && cx < l.w && cy < l.h && Gr.isPatronFree(l, cx, cy);
        const [sx, sy] = Gr.cellAt(st.player.x, st.player.y);
        const venu = new Int32Array(l.w * l.h).fill(-2);
        venu[sy * l.w + sx] = -1;
        const file = [sy * l.w + sx];
        let best = file[0]!;
        const dist = (i: number) => {
          const p = Gr.cellCenter([i % l.w, Math.floor(i / l.w)]);
          return Math.hypot(p.x - tx, p.y - ty);
        };
        for (let h = 0; h < file.length; h++) {
          const i = file[h]!;
          if (dist(i) < dist(best)) best = i;
          const cx = i % l.w;
          const cy = Math.floor(i / l.w);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx!;
            const ny = cy + dy!;
            if (!libre(nx, ny) || venu[ny * l.w + nx] !== -2) continue;
            venu[ny * l.w + nx] = i;
            file.push(ny * l.w + nx);
          }
        }
        const cases: number[] = [];
        for (let i = best; i >= 0; i = venu[i]!) cases.unshift(i);
        // on ne garde que les coins
        const pts = cases.map((i) => Gr.cellCenter([i % l.w, Math.floor(i / l.w)]) as { x: number; y: number });
        return pts.filter((p, i) => {
          if (i === 0) return false;
          if (i === pts.length - 1) return true;
          const a = pts[i - 1]!;
          const b = pts[i + 1]!;
          return Math.sign(p.x - a.x) !== Math.sign(b.x - p.x) || Math.sign(p.y - a.y) !== Math.sign(b.y - p.y);
        });
      },
      [x, y] as const,
    );
  const marcher = async (pts: { x: number; y: number }[]) => {
    await vitesse(1);
    const tenues = new Set<string>();
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: jx, y: jy }] });
    for (let i = 0; i < pts.length; i++) {
      const { x: tx, y: ty } = pts[i]!;
      const dernier = i === pts.length - 1;
      for (let k = 0; k < 200; k++) {
        const p = await joueur();
        const dx = tx - p.x;
        const dy = ty - p.y;
        const dd = Math.hypot(dx, dy);
        if (dd < (dernier ? 0.12 : 0.3)) break;
        if (cdp) {
          const f = Math.min(1, dd * 2);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: jx + (dx / dd) * 45 * f, y: jy + (dy / dd) * 45 * f }] });
        } else {
          const voulu = new Set<string>();
          if (dx > 0.02) voulu.add('KeyD');
          if (dx < -0.02) voulu.add('KeyA');
          if (dy > 0.02) voulu.add('KeyS');
          if (dy < -0.02) voulu.add('KeyW');
          for (const t of tenues) if (!voulu.has(t)) await page.keyboard.up(t);
          for (const t of voulu) if (!tenues.has(t)) await page.keyboard.down(t);
          tenues.clear();
          for (const t of voulu) tenues.add(t);
        }
        await page.waitForTimeout(dd < 0.5 ? 25 : 50);
      }
    }
    for (const t of tenues) await page.keyboard.up(t);
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  /** Aller près de (x, y) ; `exact` : finir pile dessus (place du croupier). */
  const allerA = async (x: number, y: number, exact = false) => {
    // il court de joie, traîne quelqu'un dehors ou hurle : on attend qu'il soit libre
    await attendreQue('patron libre', () => page.evaluate(() => { const st = (window as Any).__session.state; return !(st.patronEscorte != null || st.patronCourse || st.patronJackpot || st.patronMariage || st.patronSpectacle); }), 30);
    const pts = await chemin(x, y);
    if (exact) pts.push({ x, y });
    await marcher(pts);
    if (process.env.TRACE) console.log(nom, 'aller', JSON.stringify({ but: [x, y], pts: pts.map((p) => [p.x, p.y]), fin: await joueur(), etat: await page.evaluate(() => { const st = (window as Any).__session.state; return { e: st.patronEscorte, c: !!st.patronCourse, j: !!st.patronJackpot, ko: st.patronKO, sp: (window as Any).__session.speed, b: (window as Any).__session.build.get().mode, p: (window as Any).__session.panel.get() }; }) }));
  };

  // ---------- acheter un objet par la boutique ----------
  const acheter = async (defId: string, onglet: string, capt?: string) => {
    await toucher('[data-testid=btn-boutique]');
    await fleche(`boutique ${defId}`);
    await toucher(`[data-testid=onglet-${onglet}]`);
    await page.waitForTimeout(400);
    await fleche(`bouton d'achat ${defId}`);
    if (capt) await capture(capt);
    await toucher(`[data-testid=buy-${defId}]`);
    await page.waitForTimeout(300);
    await toucher('[data-testid=btn-poser]');
    // achat en série : on arrête là (le bouton peut arriver un peu après)
    for (let i = 0; i < 20; i++) {
      if ((await page.evaluate(() => (window as Any).__session.build.get().mode)) === 'off') return;
      if (await page.$('[data-testid=btn-annuler]')) await toucher('[data-testid=btn-annuler]');
      else if (await page.$('[data-testid=btn-fin-amenager]')) await toucher('[data-testid=btn-fin-amenager]');
      await page.waitForTimeout(150);
    }
    throw new Echec(`toujours en mode placement après l'achat de ${defId}`);
  };
  const k = await page.evaluate(() => (window as Any).__session.content.tutoriel as Any);

  try {
    // 1. Marcher
    await page.waitForSelector('[data-testid=tuto][data-etape=marcher]', { timeout: 5000 });
    await page.waitForTimeout(600);
    await capture('marcher-debut-du-texte');
    await lire();
    await lignes();
    await fleche('point où marcher');
    await capture('marcher');
    await allerA(k.pointMarche[0], k.pointMarche[1]);
    await attendre('table', 10);

    // 2. La table (offerte)
    await lire();
    await lignes();
    if (desordre) {
      // mauvais menu d'abord : la flèche montre comment le refermer
      await toucher('[data-testid=btn-employes]');
      await fleche('fermer le mauvais menu');
      await capture('mauvais-menu');
      await toucher('[aria-label=Fermer]');
    } else await capture('table');
    const prixTable = await page.evaluate((id) => (window as Any).__session.priceOf(id), k.table);
    if (prixTable !== 0) erreurs.push(`[tuto] la première table devrait être offerte (prix ${prixTable})`);
    await acheter(k.table, 'table', 'boutique-table-offerte');
    await attendre('dealer', 10);

    // 3. Distribuer à la place du croupier
    await lire();
    await lignes();
    await fleche('place du croupier');
    await capture('dealer');
    const spot = await page.evaluate(async () => {
      const G = await import('/src/sim/game.ts' as string);
      const s = (window as Any).__session;
      const t = s.state.equipment.find((e: Any) => s.content.equipment[e.defId].categorie === 'table');
      return G.dealerSpot(s.content, t) as { x: number; y: number };
    });
    // un client peut couper le chemin : on réessaie
    const allerDealer = async () => {
      for (let essai = 0; essai < 3; essai++) {
        await allerA(spot.x, spot.y, true);
        const p = await joueur();
        if (Math.hypot(p.x - spot.x, p.y - spot.y) <= 0.25) return;
      }
      erreurs.push("[tuto] le patron n'arrive pas à la place du croupier " + JSON.stringify(await page.evaluate(async () => { const G = await import("/src/sim/game.ts" as string); const Gr = await import("/src/sim/grid.ts" as string); const se = (window as Any).__session; const st = se.state; const l = Gr.buildLayout(G.roomOf(st, se.content), se.content, st.equipment); const mv = (dx: number, dy: number) => { const q = Gr.moveWithCollision ? Gr.moveWithCollision(l, st.player, dx, dy) : null; return q && [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100]; }; return { fl: [st.patronEscorte, st.patronCourse, st.patronJackpot, st.patronKO, st.patronMariage, st.patronSpectacle, st.patronAction], vit: se.speed, essai: [mv(0.3, 0), mv(-0.3, 0), mv(0, 0.3), mv(0, -0.3)], foc: document.activeElement?.tagName + "." + document.activeElement?.className, p: st.player, etape: st.tuto?.etape, cl: st.clients.map((q: Any) => [q.phase, q.x, q.y]) }; })));
    };
    await allerDealer();
    const ramasseAvant = await page.evaluate(() => (window as Any).__session.state.stats.manualCollected);
    if (ramasseAvant > 0) erreurs.push('[tuto] le patron a ramassé avant l’étape « ramasser »');
    await attendre('gros-gain', 120);

    // 4. Gros gain forcé
    await attendreQue('gros gain', async () => (await tuto()).fait === true, 90);
    await lire();
    await capture('gros-gain');
    await continuer('ramasser');

    // 5. Ramasser : après le gros gain, le patron a couru de joie ; il revient près de la table
    await lire();
    await capture('ramasser');
    await allerDealer();
    await attendre('tricheur', 30);

    // 6. Tricheur
    await attendreQue('tricheur assis', () => page.evaluate(() => {
      const s = (window as Any).__session.state;
      return s.clients.some((q: Any) => q.id === s.tuto?.cible && q.phase === 'joue');
    }), 60);
    if ((await etape()) !== 'tricheur') throw new Echec('le tricheur est reparti avant que le robot le voie (vitesse accélérée)');
    await lire();
    await lignes();
    await capture('tricheur');
    if (desordre) {
      // la table est revendue en plein milieu (sans un sou) : le Parrain en redemande une, de nouveau offerte
      await page.evaluate(() => {
        const s = (window as Any).__session;
        const t = s.state.equipment.find((e: Any) => s.content.equipment[e.defId].categorie === 'table');
        s.state.money = 0;
        s.sell(t.uid);
      });
      await attendre('table', 5);
      await page.waitForTimeout(500);
      await lire();
      await capture('table-revendue');
      const prix = await page.evaluate((id) => (window as Any).__session.priceOf(id), k.table);
      if (prix !== 0) erreurs.push(`[tuto] table revendue : la nouvelle devrait être offerte (prix ${prix})`);
      await acheter(k.table, 'table');
      await attendre('tricheur', 30);
      await attendreQue('tricheur assis (bis)', () => page.evaluate(() => {
        const s = (window as Any).__session.state;
        const cl = s.clients.find((q: Any) => q.id === s.tuto?.cible);
        return !cl || cl.phase === 'joue' || s.tuto?.etape !== 5;
      }), 60);
    }
    for (let essai = 0; essai < 6 && (await etape()) === 'tricheur'; essai++) {
      const cl = await page.evaluate(() => {
        const s = (window as Any).__session.state;
        const q = s.clients.find((x: Any) => x.id === s.tuto?.cible);
        return q ? { x: q.x as number, y: q.y as number } : null;
      });
      if (!cl) break;
      await allerA(cl.x, cl.y);
      if (essai > 0) await marcher([{ x: cl.x, y: cl.y }]); // déjà tout près : un petit pas vers lui
      await vitesse(VITE);
      await page.waitForTimeout(1500);
    }
    await attendre('boissons', 30);

    // 7. Boissons
    await lire();
    await lignes();
    if (desordre) {
      // la page est rechargée au milieu d'une étape : on reprend au même endroit
      await page.evaluate(() => (window as Any).__session.saveNow());
      await page.reload();
      await page.waitForSelector('[data-testid=money]', { timeout: 30000 });
      if ((await etape()) !== 'boissons') erreurs.push(`[tuto] après rechargement : étape « ${await etape()} » au lieu de « boissons »`);
      await page.waitForTimeout(500);
      await lire();
    }
    await acheter(k.boissons, 'deco', desordre ? undefined : 'boutique-boissons');
    await attendre('patience', 10);

    // 7bis. La patience, expliquée (se termine toute seule)
    await lire();
    await lignes();
    await fleche('table à boissons');
    await capture('patience');
    await continuer('etoiles');

    // 8. Étoiles
    await lire();
    await fleche('étoiles');
    await capture('etoiles');
    await toucher('[data-testid=etoiles]');
    await attendre('client-rare', 10);

    // 9. Client rare : page Clients ouverte puis refermée
    await attendreQue('client rare', async () => (await tuto()).fait === true, 20);
    await lire();
    await lignes();
    await capture('client-rare');
    await toucher('[data-testid=btn-clients]');
    await page.waitForTimeout(600);
    await fleche('client rare dans la page Clients');
    await capture('page-clients');
    await toucher('[data-testid=fermer-clients]');
    await attendre('embaucher', 10);

    // 10. Embaucher le croupier
    await lire();
    await toucher('[data-testid=btn-employes]');
    await page.waitForTimeout(400);
    await fleche('embaucher le croupier');
    await capture('employes');
    await toucher(`[data-testid=hire-${k.dealer}]`);
    await toucher('[aria-label=Fermer]');
    await attendre('machine', 10);

    // 11. Machine à sous (risque de jackpot affiché)
    await lire();
    await lignes();
    await acheter(k.machine, 'machine', desordre ? undefined : 'boutique-machine');
    await attendre('jackpot', 10);

    // 12. Jackpot forcé
    if (desordre) {
      // la machine est revendue sans un sou : le Parrain avance de quoi la racheter
      await page.evaluate(() => {
        const s = (window as Any).__session;
        const m = s.state.equipment.find((e: Any) => s.content.equipment[e.defId].categorie === 'machine');
        s.sell(m.uid);
        s.state.money = 0;
      });
      await attendre('machine', 5);
      await page.waitForTimeout(400);
      await lire();
      await capture('machine-revendue-avance');
      if (!((await tuto()).avance > 0)) erreurs.push('[tuto] pas d’avance du Parrain après la machine revendue sans argent');
      await acheter(k.machine, 'machine');
      await attendre('jackpot', 10);
    }
    await attendreQue('jackpot', async () => (await tuto()).fait === true, 120);
    await lire();
    await capture('jackpot');
    await continuer('panne');

    // 13. Panne : aller réparer
    await attendreQue('panne', async () => (await atteinte('panne')) && ((await tuto()).fait === true || (await etape()) !== 'panne'), 40);
    // un client plombier peut réparer tout de suite : alors il n'y a rien à faire
    if ((await etape()) === 'panne') {
      await lire();
      await lignes();
      await fleche('machine en panne');
      await capture('panne');
      const m = await page.evaluate(async () => {
        const G = await import('/src/sim/game.ts' as string);
        const s = (window as Any).__session;
        const e = s.state.equipment.find((q: Any) => q.uid === s.state.tuto?.cible);
        return e ? (G.equipmentCenter(s.content, e) as { x: number; y: number }) : null;
      });
      if (m) await allerA(m.x, m.y + 1);
    }
    await attendre('bricoleur', 40);

    // 14. Bricoleur
    await lire();
    await capture('bricoleur');
    await toucher('[data-testid=btn-employes]');
    await page.waitForTimeout(500);
    await fleche('bricoleur dans le menu Employés');
    await capture('bricoleur-employes');
    await toucher('[aria-label=Fermer]');
    await attendre('cartes', 10);

    // 15. Cartes
    await lire();
    await capture('cartes');
    // sur PC, le bouton « Paquet à ouvrir ! » (montré par la flèche) ; au téléphone, le bouton Cartes du menu (le premier sautille beaucoup)
    const btn = !profil.tactile && (await page.$('[data-testid=carte-a-choisir]')) ? '[data-testid=carte-a-choisir]' : '[data-testid=btn-cartes]';
    await toucher(btn, true);
    await toucher('[data-testid=ouvrir-paquet]', true);
    await page.waitForTimeout(2200);
    await fleche('carte à choisir');
    await capture('cartes-choix');
    await toucher('.card-offer.reveal button', true);
    await page.waitForTimeout(1800); // l'animation du choix
    await fleche('fermer les cartes');
    await toucher('[data-testid=fermer-cartes]');
    await attendre('demenager', 10);

    // 16. Déménager (expliqué), puis fin
    await lire();
    await capture('demenager');
    await toucher('[data-testid=btn-demenager]');
    await page.waitForTimeout(500);
    await fleche('fermer le menu Déménager');
    await capture('demenager-menu');
    await toucher('[data-testid=fermer-demenager]');
    await attendre('fin', 10);
    await lire();
    await capture('fin');
    await continuer('fini');
    if (await page.$('[data-testid=tuto]')) erreurs.push('[tuto] la boîte du Parrain reste affichée après la fin');
    await capture('apres-le-tutoriel');

    if (desordre) {
      // « Passer le tutoriel » sur une nouvelle partie : la table de poker et la table à boissons sont posées
      await page.evaluate(() => (window as Any).__session.resetGame());
      await page.waitForSelector('[data-testid=tuto-passer]', { timeout: 5000 });
      await toucher('[data-testid=tuto-passer]');
      await capture('passer-confirmation');
      await toucher('[data-testid=tuto-passer-oui]');
      const fin = await page.evaluate(() => {
        const s = (window as Any).__session;
        return { tuto: s.state.tuto, eq: s.state.equipment.map((e: Any) => e.defId).sort().join(',') };
      });
      if (fin.tuto || !fin.eq.includes(k.table) || !fin.eq.includes(k.boissons)) erreurs.push(`[tuto] « Passer » : ${JSON.stringify(fin)}`);
      await capture('passer-fait');
    }
  } catch (e) {
    erreurs.push(`[tuto] ${e instanceof Echec ? e.message : (e as Error).message.split('\n')[0]}`);
    await capture('ECHEC').catch(() => undefined);
  }
  await ctx.close();
  console.log(`${nom} : ${erreurs.length ? erreurs.length + ' problème(s)' : 'tutoriel terminé, aucun problème'} — captures dans ${dossier}/`);
  return erreurs.map((e) => `${nom} ${e}`);
}

async function main(): Promise<void> {
  const ok = await fetch(URL).then(
    (r) => r.ok,
    () => false,
  );
  if (!ok) throw new Error(`Le jeu ne répond pas sur ${URL} : lance d'abord « npm run dev ».`);
  mkdirSync(OUT, { recursive: true });
  const navigateur = await chromium.launch({ args: ['--use-angle=d3d11'] });
  // -- --seul=pc | se-h | desordre : une seule des trois parties
  const seul = process.argv.find((a) => a.startsWith('--seul='))?.slice(7);
  const parties: [Profil, boolean][] = [[PC, false], [TEL, false], [TEL, true]];
  const erreurs: string[] = [];
  for (const [p, d] of parties) {
    const id = d ? 'desordre' : p.id;
    if (!seul || seul === id) erreurs.push(...(await partie(navigateur, p, d)));
  }
  await navigateur.close();
  if (erreurs.length) {
    console.log('\nProblèmes :\n' + erreurs.join('\n'));
    process.exitCode = 1;
  } else console.log('\nTutoriel vérifié : PC, téléphone, téléphone dans le désordre.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
