// Vérification dans un vrai navigateur (Chromium via Playwright), en taille PC puis téléphone horizontal,
// puis l'atelier PNJ (création d'un client avec une image, test dans le jeu, puis suppression).
// Usage : lancer `npm run dev` dans un terminal, puis `npm run check` dans un autre.
// Les captures d'écran vont dans test-results/.
import { chromium, devices, type Browser, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { Pix, hex } from './art/pixels.ts';
import { toPNG } from './art/png.ts';

const URL = process.env.URL ?? 'http://localhost:5173/';
const OUT = 'test-results';
mkdirSync(OUT, { recursive: true });

interface Win {
  __session: {
    state: {
      money: number;
      zones: string[];
      equipment: { defId: string }[];
      staff: { id: string }[];
      clients: unknown[];
      player: { x: number; y: number };
      stats: { totalEarned: number; manualCollected: number; patronDealTime: number; vole: number; jackpots: number };
      seen: Record<string, number>;
    };
    speed: number;
    saveNow(): void;
  };
}

async function run(name: string, page: Page, isPhone: boolean): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.text().includes('GL Driver Message')) return; // provoqué par les captures d'écran, pas par le jeu
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`[exception] ${e.message}`));

  // une partie d'avant les grandes retouches (version 9) : gardée en copie, nouvelle partie avec un message
  // (préparée depuis l'atelier : en quittant la page du jeu, celui-ci réenregistrerait sa propre partie par-dessus)
  await page.goto(URL + 'atelier');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('cave-a-vegas/sauvegarde', JSON.stringify({ format: 1, savedAt: Date.now(), state: { version: 9, venueId: 'grande-ville', money: 123456 } }));
  });
  await page.goto(URL + '?accueil=non&vitesse=8');
  await page.waitForSelector('[data-testid=money]');
  if (!(await page.waitForSelector('[data-testid=redemarrage]', { timeout: 3000 }).catch(() => null))) errors.push('[test] pas de message de redémarrage pour une ancienne partie');
  await page.screenshot({ path: `${OUT}/${name}-0-redemarrage.png` });
  await page.click('[data-testid=redemarrage-ok]').catch(() => errors.push('[test] bouton du message de redémarrage introuvable'));
  const copie = await page.evaluate(() => localStorage.getItem('cave-a-vegas/sauvegarde-avant-retouches'));
  if (!copie?.includes('123456')) errors.push('[test] l’ancienne partie n’a pas été gardée en copie');
  // la nouvelle partie commence par le tutoriel (vérifié en entier par npm run tuto) : ici on le met de côté
  if (!(await page.waitForSelector('[data-testid=tuto]', { timeout: 3000 }).catch(() => null))) errors.push('[test] pas de tutoriel au début d’une nouvelle partie');
  await page.evaluate(() => {
    const s = (window as unknown as { __session: { state: { tuto: unknown }; notify(): void } }).__session;
    s.state.tuto = null;
    s.notify();
  });
  await page.waitForTimeout(6000); // ~50 s de jeu accéléré
  await page.screenshot({ path: `${OUT}/${name}-1-debut.png` });

  /** `anime` : bouton qui clignote (jamais « immobile » pour Playwright). */
  /** Ferme une fenêtre du milieu de l'écran (paquet gagné, déménagement possible) : elle peut s'ouvrir à tout moment. */
  const closePopup = async () => {
    const p = await page.$('[data-testid=popup-non]');
    if (!p) return false;
    await p.click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(150);
    return true;
  };
  const tap = async (sel: string, anime = false) => {
    if (!sel.includes('popup-')) await closePopup();
    for (let essai = 0; essai < 3; essai++) {
      const el = await page.waitForSelector(sel, { timeout: 3000 }).catch(() => null);
      if (!el) return void errors.push(`[test] élément introuvable : ${sel}`);
      if (await el.isDisabled()) return void errors.push(`[test] bouton désactivé : ${sel}`);
      const ok = await (isPhone ? el.tap({ force: anime, timeout: 4000 }) : el.click({ force: anime, timeout: 4000 })).then(
        () => true,
        () => false,
      );
      if (ok) return;
      // une fenêtre s'est ouverte juste au moment du toucher : on la ferme et on recommence
      if (!(await closePopup())) break;
    }
    errors.push(`[test] impossible de toucher : ${sel}`);
  };
  const player = () => page.evaluate(() => ({ ...(window as unknown as Win).__session.state.player }));

  // Marcher jusqu'à la place du croupier (derrière la table, en contournant les tabourets),
  // au clavier sur PC, au joystick tactile sur téléphone.
  const cdp = isPhone ? await page.context().newCDPSession(page) : null;
  const vp = page.viewportSize()!;
  const jx = vp.width * 0.2;
  const jy = vp.height * 0.6;
  const walkTo = async (tx: number, ty: number) => {
    const held = new Set<string>();
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: jx, y: jy }] });
    for (let i = 0; i < 80; i++) {
      const p = await player();
      const dx = tx - p.x;
      const dy = ty - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.12) break;
      if (cdp) {
        const k = Math.min(1, d * 2);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: jx + (dx / d) * 45 * k, y: jy + (dy / d) * 45 * k }] });
      } else {
        const want = new Set<string>();
        if (dx > 0.08) want.add('KeyD');
        if (dx < -0.08) want.add('KeyA');
        if (dy > 0.08) want.add('KeyS');
        if (dy < -0.08) want.add('KeyW');
        for (const k of held) if (!want.has(k)) await page.keyboard.up(k);
        for (const k of want) if (!held.has(k)) await page.keyboard.down(k);
        held.clear();
        for (const k of want) held.add(k);
      }
      await page.waitForTimeout(d < 0.5 ? 25 : 60);
    }
    for (const k of held) await page.keyboard.up(k);
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  // La cave commence vide : on achète la table de poker (60 $, l'argent de départ) à l'ancienne place de la table offerte.
  const departVide = await page.evaluate(async () => {
    const G = await import('/src/sim/game.ts' as string);
    const s = (window as unknown as { __session: any }).__session; // eslint-disable-line @typescript-eslint/no-explicit-any
    const vide = s.state.equipment.length === 0;
    const ok = G.buy(s.state, s.content, { defId: 'poker-cave', x: 6, y: 1, rot: 0 }).ok;
    s.notify();
    return { vide, ok };
  });
  if (!departVide.vide || !departVide.ok) errors.push(`[test] la cave devrait être vide au départ, avec de quoi acheter la table de poker : ${JSON.stringify(departVide)}`);
  const earnedBefore = await page.evaluate(() => (window as unknown as Win).__session.state.stats.totalEarned);
  if (earnedBefore > 0) errors.push('[test] la table a rapporté sans croupier');
  // chemin vers la place du croupier, à partir de la table de départ (en cases du décor)
  const t0 = await page.evaluate(() => {
    const e = (window as unknown as { __session: { state: { equipment: { x: number; y: number }[] } } }).__session.state.equipment[0]!;
    return { x: e.x / 2, y: e.y / 2 };
  });
  const at = (dx: number, dy: number) => [t0.x + dx, t0.y + dy] as const;
  await walkTo(...at(-0.5, 5));
  await walkTo(...at(-0.5, -0.1));
  await walkTo(...at(1.5, -0.1));
  await walkTo(...at(1.5, 0.25)); // place du croupier : il s'y assoit
  const pos = await player();
  const [cx, cy] = at(1.5, 0.25);
  if (Math.hypot(pos.x - cx, pos.y - cy) > 0.3) errors.push(`[test] le patron n'a pas atteint la place du croupier (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)})`);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${name}-2-distribue.png` });
  const st = await page.evaluate(() => ({ ...(window as unknown as Win).__session.state.stats }));
  if (!(st.patronDealTime > 0)) errors.push('[test] le patron ne distribue pas');
  if (!(st.manualCollected > 0)) errors.push('[test] le patron n’a pas ramassé en distribuant');
  console.log(`${name} : distribué ${st.patronDealTime.toFixed(0)} s, ramassé ${st.manualCollected.toFixed(0)} $`);

  // Boutique : acheter une machine à sous et la poser
  await page.evaluate(() => ((window as unknown as Win).__session.state.money += 2000));
  await tap('[data-testid=btn-boutique]');
  await tap('[data-testid=onglet-machine]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name}-3-boutique.png` });
  if (!(await page.$('[data-testid=jackpot-machine-pourrie]'))) errors.push('[test] risque de jackpot absent de la boutique');
  // statistiques en émojis : un appui affiche le mot
  await tap('[data-testid=stat-places]');
  if (!(await page.textContent('[data-testid=stat-places]'))?.includes('Places')) errors.push('[test] un appui sur 🪑 n’affiche pas « Places »');
  await page.screenshot({ path: `${OUT}/${name}-3b-boutique-mot.png` });
  await tap('[data-testid=onglet-deco]');
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/${name}-3c-boutique-deco-cave.png` });
  await tap('[data-testid=onglet-machine]');
  await tap('[data-testid=buy-machine-pourrie]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name}-4-placement.png` });
  await tap('[data-testid=btn-rotate]');
  await tap('[data-testid=btn-poser]');
  await page.waitForTimeout(200);
  // achat en série : une deuxième machine, posée sans repasser par la boutique
  await tap('[data-testid=btn-poser]');
  await page.waitForTimeout(200);
  await tap('[data-testid=btn-annuler]');
  const machines = await page.evaluate(() => (window as unknown as Win).__session.state.equipment.filter((e) => e.defId === 'machine-pourrie').length);
  if (machines !== 2) errors.push(`[test] achat en série : ${machines} machine(s) au lieu de 2`);
  await tap('[data-testid=btn-boutique]');
  await tap('[data-testid=onglet-table]');
  await tap('[data-testid=buy-poker-cave]');
  await page.waitForTimeout(200);
  await tap('[data-testid=btn-poser]');
  await page.waitForTimeout(200);
  if ((await page.$('[data-testid=btn-annuler]')) !== null) await tap('[data-testid=btn-annuler]');

  // Dans la cave, rien à agrandir : pas d'onglet Emplacements
  await tap('[data-testid=btn-boutique]');
  await page.waitForTimeout(200);
  if (await page.$('[data-testid=onglet-zones]')) errors.push('[test] onglet Emplacements affiché dans la cave');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // Employés : un croupier et le caissier
  await tap('[data-testid=btn-employes]');
  await page.waitForTimeout(200);
  await tap('[data-testid=hire-croupier]');
  await page.waitForTimeout(100);
  await tap('[data-testid=hire-caissier]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name}-6-employes.png` });
  await page.keyboard.press('Escape');
  const staff = await page.evaluate(() => (window as unknown as Win).__session.state.staff.map((m) => m.id).join(','));
  if (!staff.includes('croupier') || !staff.includes('caissier')) errors.push(`[test] embauches : ${staff}`);
  await walkTo(...at(-0.5, 4));
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `${OUT}/${name}-7-employes-au-travail.png` });

  // Mode aménagement
  await tap('[data-testid=btn-amenager]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name}-8-amenager.png` });
  await tap('[data-testid=btn-fin-amenager]');

  // Fermer / rouvrir : tout doit être là
  const before = await page.evaluate(() => {
    const s = (window as unknown as Win).__session;
    s.saveNow();
    return { eq: s.state.equipment.map((e) => e.defId).sort().join(','), staff: s.state.staff.length, zones: s.state.zones.join(','), money: Math.floor(s.state.money), pertes: s.state.stats.vole + s.state.stats.jackpots };
  });
  await page.reload();
  await page.waitForSelector('[data-testid=money]');
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => {
    const s = (window as unknown as Win).__session;
    return { eq: s.state.equipment.map((e) => e.defId).sort().join(','), staff: s.state.staff.length, zones: s.state.zones.join(','), money: Math.floor(s.state.money), pertes: s.state.stats.vole + s.state.stats.jackpots };
  });
  // (après rechargement, le jeu tourne : un tricheur peut voler, un jackpot tomber)
  if (before.eq !== after.eq || before.staff !== after.staff || before.zones !== after.zones || after.money + after.pertes - before.pertes < before.money - 1)
    errors.push(`[test] sauvegarde : avant ${JSON.stringify(before)} / après ${JSON.stringify(after)}`);
  await page.screenshot({ path: `${OUT}/${name}-9-rechargement.png` });
  console.log(`${name} : avant ${JSON.stringify(before)} / après rechargement ${JSON.stringify(after)}`);

  // Collection de clients
  await tap('[data-testid=btn-clients]');
  // pause pendant la lecture : un client pourrait arriver entre les deux mesures
  await page.evaluate(() => ((window as unknown as Win).__session.speed = 0));
  await page.waitForTimeout(400);
  const count = (await page.textContent('[data-testid=collection-count]')) ?? '';
  const seen = await page.evaluate(() => Object.keys((window as unknown as Win).__session.state.seen).length);
  const total = readdirSync('src/content/npcs').filter((d) => existsSync(`src/content/npcs/${d}/npc.json`)).length;
  if (!count.includes(`${seen} / ${total}`)) errors.push(`[test] collection : « ${count} » alors que ${seen} clients ont été vus`);
  await page.screenshot({ path: `${OUT}/${name}-10-collection.png` });
  console.log(`${name} : ${count.trim()}`);
  await page.evaluate(() => ((window as unknown as Win).__session.speed = 8));
  await page.keyboard.press('Escape');

  // ---------- Phase 3 ----------
  type Any = { __session: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
  // Carte bonus : un palier de gains franchi → 3 cartes proposées, on en prend une
  // (on remet à zéro ce qui a déjà été annoncé, pour que la fenêtre « Veuillez ouvrir votre paquet » s'ouvre)
  await page.evaluate(() => {
    const s = (window as unknown as Any).__session;
    s.paquetsVus = 0;
    s.state.offreCartes = null;
    s.state.cartesEnAttente = 0;
    s.state.paliersAtteints = 0;
    s.state.stats.totalEarned = Math.max(s.state.stats.totalEarned, 150);
  });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}-11a-fenetre-paquet.png` });
  await tap('[data-testid=popup-oui]');
  await page.waitForTimeout(1900);
  await page.screenshot({ path: `${OUT}/${name}-11-cartes.png` });
  await tap('.card-offer.reveal button[data-testid^=carte-]');
  await page.waitForTimeout(1700);
  await page.screenshot({ path: `${OUT}/${name}-11b-cartes-collection.png` });
  const cartes = await page.evaluate(() => (window as unknown as Any).__session.state.cartes.length as number);
  if (cartes < 1) errors.push('[test] aucune carte bonus prise');
  await page.keyboard.press('Escape');

  // Pendant ton absence…
  await page.evaluate(() => {
    const s = (window as unknown as Any).__session;
    s.state.stats.ramassageCaissiers = 3;
    s.welcomeBack(3 * 3600, false);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name}-12-absence.png` });
  await tap('[data-testid=absence-ok]');

  // Déménager : on remplit la cave (rangement automatique) et on paie le bail
  await page.evaluate(async () => {
    const s = (window as unknown as Any).__session;
    const G = await import('/src/sim/game.ts' as string);
    const P = await import('/tools/balance/packing.ts' as string);
    const st = s.state;
    const c = s.content;
    st.money = 1e7;
    // on range depuis une cave vide (sauf la table de départ) : la petite cave ne pardonne pas un rangement au hasard
    st.equipment = st.equipment.slice(0, 1);
    st.staff = st.staff.filter((m: { id: string }) => m.id !== 'croupier');
    for (const id of [...Array(16).fill('poker-cave'), ...Array(40).fill('machine-pourrie'), ...Array(40).fill('radio')]) {
      if (G.fill(st, c) >= c.venues.cave.remplissageDemenagement) break;
      const spot = P.packedPlacement(c, G.roomOf(st, c), st.equipment, id);
      if (spot) G.buy(st, c, spot);
    }
    st.money = 20000;
    // le bail suffit à lui seul : la fenêtre « Tu peux déménager » a pu s'afficher plus tôt (argent de départ du test)
    st.demenagementPropose = false;
    // un paquet gagné pendant ce temps ne doit pas passer devant la fenêtre du déménagement
    s.paquetsVus = 999;
    s.popup.set(null);
    s.emit([{ type: 'layout' }]);
  });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}-13a-fenetre-demenager.png` });
  await tap('[data-testid=popup-oui]');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${name}-13-demenager.png` });
  await tap('[data-testid^=trait-]');
  await tap('[data-testid=btn-demenager-go]');
  await page.waitForTimeout(3000);
  const lieu = await page.evaluate(() => (window as unknown as Any).__session.state.venueId as string);
  if (lieu !== 'arriere-salle') errors.push(`[test] déménagement : toujours dans « ${lieu} »`);
  await page.screenshot({ path: `${OUT}/${name}-14-arriere-salle.png` });
  await tap('[data-testid=btn-demenager]', true);
  await tap('[data-testid=onglet-reputation]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name}-15-reputation.png` });
  await tap('[data-testid=noeud-bas-de-laine]');
  const arbre = await page.evaluate(() => (window as unknown as Any).__session.state.meta.arbre['bas-de-laine'] as number | undefined);
  if (arbre !== 1) errors.push('[test] arbre de Réputation : « Bas de laine » non acheté');
  await page.keyboard.press('Escape');
  await page.evaluate(() => ((window as unknown as Any).__session.state.money += 5000));
  await tap('[data-testid=btn-boutique]');
  await page.waitForTimeout(300);
  await tap('[data-testid=onglet-table]');
  await page.waitForTimeout(150);
  if (!(await page.$('[data-testid=buy-poker-salon]'))) errors.push('[test] poker absent de la boutique de l’arrière-salle');
  await page.screenshot({ path: `${OUT}/${name}-16-boutique-arriere-salle.png` });
  // Agrandir : l'arrière-salle a un espace à acheter
  await page.evaluate(() => ((window as unknown as Any).__session.state.money += 20000));
  await tap('[data-testid=onglet-zones]');
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/${name}-5-espaces.png` });
  await tap('[data-testid=zone-billard]');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const zones = await page.evaluate(() => (window as unknown as Win).__session.state.zones.join(','));
  if (!zones.includes('billard')) errors.push(`[test] espace de l'arrière-salle non acheté (${zones})`);
  await page.screenshot({ path: `${OUT}/${name}-16b-arriere-salle-agrandie.png` });

  // Jackpot : le casino paie (jamais sous 0), le patron hurle ; puis la garde-robe (nouvelle tenue après le déménagement)
  const jp = await page.evaluate(async () => {
    const url = '/src/sim/game.ts'; // module servi par Vite (variable : TypeScript ne le résout pas)
    const G = await import(/* @vite-ignore */ url);
    const s = (window as unknown as Any).__session;
    const cl = s.state.clients.find((q: { phase: string; seat: unknown }) => q.phase === 'joue' && q.seat);
    if (!cl) return 'aucun client assis';
    const e = s.state.equipment.find((q: { uid: number }) => q.uid === cl.seat.uid);
    const ev: unknown[] = [];
    s.state.money = 10;
    G.jackpot(s.state, s.content, cl, e, s.content.npcs[cl.npcId], ev);
    s['emit'](ev);
    return s.state.money === 0 && ev.length > 0 ? 'ok' : `argent après jackpot : ${s.state.money}`;
  });
  if (jp !== 'ok') errors.push(`[test] jackpot : ${jp}`);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${name}-17-jackpot.png` });
  await page.evaluate(() => (window as unknown as Any).__session.panel.set('cartes'));
  await page.waitForTimeout(300);
  if (!(await page.$('[data-testid=tenue-chemise].worn'))) errors.push('[test] garde-robe : la tenue « chemise » devrait être portée dans l’arrière-salle');
  await page.screenshot({ path: `${OUT}/${name}-18-garde-robe.png` });
  await page.keyboard.press('Escape');

  // Chaque lieu : la caméra s'adapte à la taille de la salle (et suit le patron dans un casino agrandi)
  for (const n of [3, 4, 5]) {
    await page.evaluate(async (num) => {
      const P = await import('/src/sim/progression.ts' as string);
      const s = (window as unknown as Any).__session;
      const v = Object.values(s.content.venues as Record<string, { id: string; numero: number }>).find((q) => q.numero === num)!;
      s.replaceState(P.arriverDirectement(s.state, s.content, v.id));
    }, n);
    await page.waitForTimeout(1500);
    await closePopup();
    await page.screenshot({ path: `${OUT}/${name}-20-lieu-${n}.png` });
  }
  // Las Vegas agrandi au maximum : la caméra suit le patron, à un zoom confortable
  await page.evaluate(() => {
    const s = (window as unknown as Any).__session;
    s.state.zones = s.content.venues['las-vegas'].zones.map((z: { id: string }) => z.id);
    s.emit([{ type: 'layout' }]);
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/${name}-21-vegas-agrandi.png` });
  await walkTo(14.5, 9);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/${name}-22-vegas-agrandi-en-haut.png` });

  // Les coins boisson de chaque lieu (lot 4) : bar posé si besoin, des clients, et une capture rapprochée
  errors.push(...(await coinsBoisson(page, name)));

  // Les scènes des lieux 3 à 5 (lot 5) : chaque spectacle, puis le mariage
  errors.push(...(await spectacles(page, name)));

  // Une partie d'avant le lot 2 (version 10) : objets remplacés ou remboursés, annonce et copie de côté
  await page.goto(URL + 'atelier');
  await page.evaluate(() => {
    localStorage.clear();
    const eq = (uid: number, defId: string, x: number, prixPaye: number) => ({ uid, defId, x, y: 1, rot: 0, level: 1, pile: 0, prixPaye });
    const state = { version: 10, venueId: 'cave', money: 100, nextUid: 10, equipment: [eq(1, 'blackjack', 6, 0), eq(2, 'roulette', 0, 400)] };
    localStorage.setItem('cave-a-vegas/sauvegarde', JSON.stringify({ format: 1, savedAt: Date.now(), state }));
  });
  await page.goto(URL + '?accueil=non');
  if (!(await page.waitForSelector('[data-testid=nouveautes]', { timeout: 5000 }).catch(() => null))) errors.push('[test] pas d’annonce après conversion de la sauvegarde');
  await page.screenshot({ path: `${OUT}/${name}-23-sauvegarde-convertie.png` });
  await tap('[data-testid=nouveautes-ok]');
  const conv = await page.evaluate(() => {
    const s = (window as unknown as Win).__session;
    return { eq: s.state.equipment.map((e) => e.defId).join(','), money: s.state.money, copie: localStorage.getItem('cave-a-vegas/sauvegarde-v10') !== null };
  });
  if (conv.eq !== 'poker-cave,table-whisky' || conv.money < 500 || !conv.copie) errors.push(`[test] conversion de la sauvegarde : ${JSON.stringify(conv)}`);

  // Fluidité (images par seconde)
  const fps = await page.evaluate(async () => {
    let frames = 0;
    const t0 = performance.now();
    await new Promise<void>((resolve) => {
      const f = () => {
        frames++;
        if (performance.now() - t0 < 2000) requestAnimationFrame(f);
        else resolve();
      };
      requestAnimationFrame(f);
    });
    return (frames * 1000) / (performance.now() - t0);
  });
  console.log(`${name} : ${fps.toFixed(0)} images/s`);
  return errors;
}

/** Pour chaque lieu : on installe le coin boisson, on fait tourner la salle, et on vérifie qu'on y boit. */
async function coinsBoisson(page: Page, name: string): Promise<string[]> {
  const errors: string[] = [];
  for (const n of [1, 2, 3, 4, 5]) {
    const r = await page.evaluate(async (num) => {
      const P = await import('/src/sim/progression.ts' as string);
      const G = await import('/src/sim/game.ts' as string);
      const Grid = await import('/src/sim/grid.ts' as string);
      const s = (window as unknown as { __session: any }).__session; // eslint-disable-line @typescript-eslint/no-explicit-any
      const c = s.content;
      const v = Object.values(c.venues as Record<string, any>).find((q) => q.numero === num)!; // eslint-disable-line @typescript-eslint/no-explicit-any
      s.speed = 0;
      s.replaceState(P.arriverDirectement(s.state, c, v.id));
      const st = s.state;
      st.money = 1e13;
      const z = v.zones.find((q: { prix: number }) => q.prix === 0);
      const haut = [(z.x + z.largeur / 2) * 2, z.y * 2] as const;
      const place = (id: string, near: readonly [number, number]) => {
        const spot = Grid.findPlacement(c, G.roomOf(st, c), st.equipment, id, near, 0);
        if (spot) G.buy(st, c, spot);
      };
      const ici = Object.values(c.equipment as Record<string, any>).filter((d) => d.lieux.includes(v.id)); // eslint-disable-line @typescript-eslint/no-explicit-any
      const bar = ici.find((d) => d.boisson && !d.deBase);
      if (bar) place(bar.id, haut);
      const machine = ici.find((d) => d.categorie === 'machine');
      for (let i = 0; i < 6; i++) place(machine.id, [z.x * 2, (z.y + 1) * 2]);
      G.hire(st, c, 'croupier');
      G.hire(st, c, 'caissier');
      for (let i = 0; i < 3; i++) G.hire(st, c, 'serveur'); // lieux 4 et 5 seulement, une fois le bar posé
      const serveurs = st.staff.filter((m: { id: string }) => m.id === 'serveur').length;
      const coin = st.equipment.find((e: { defId: string }) => c.equipment[e.defId].boisson);
      if (!coin) return { erreur: 'pas de coin boisson' };
      const d = c.equipment[coin.defId];
      const [w, h] = Grid.rotatedSize(d, coin.rot);
      const verres = () => st.clients.filter((q: { verre?: unknown }) => q.verre).length;
      const auBar = () => st.clients.filter((q: { boit?: { etape: string } }) => q.boit?.etape === 'sert').length;
      for (let i = 0; i < 600; i++) G.advance(st, c, 0.5);
      // on s'arrête à un moment où quelqu'un est en train de se servir
      const plateaux = () => st.staff.filter((m: { plateau?: number }) => m.plateau).length;
      for (let i = 0; i < 1200 && !((serveurs ? plateaux() : auBar()) && verres() >= 2); i++) G.advance(st, c, 0.1);
      // le patron à côté du coin boisson (la caméra le suit), sans sortir de la salle ni courir après un gros gain
      delete st.patronCourse;
      delete st.patronJackpot;
      st.patronKO = false;
      st.player = Grid.cellCenter(Grid.nearestWalkable(G.layoutOf(st, c), coin.x / 2 - 1, Math.min((coin.y + h) / 2 + 0.5, v.hauteur - 0.6)));
      s.emit([{ type: 'layout' }]);
      return { uid: coin.uid as number, w, h, serveurs, verres: verres(), servis: st.stats.boissons as number };
    }, n);
    if ('erreur' in r) {
      errors.push(`[test] lieu ${n} : ${r.erreur}`);
      continue;
    }
    if (r.serveurs !== (n >= 4 ? 3 : 0)) errors.push(`[test] lieu ${n} : ${r.serveurs} serveur(s)`);
    if (!r.verres || !r.servis) errors.push(`[test] lieu ${n} : personne ne boit (${JSON.stringify(r)})`);
    await page.waitForTimeout(2500);
    await page.evaluate(() => ((window as unknown as { __session: any }).__session.popup.set(null))); // eslint-disable-line @typescript-eslint/no-explicit-any
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}/${name}-30-boissons-${n}.png` });
    // gros plan sur le coin boisson (position à l'écran lue dans la scène)
    const clip = await page.evaluate((uid) => {
      const scene = (window as unknown as { __game: any }).__game.scene.getScenes(true)[0]; // eslint-disable-line @typescript-eslint/no-explicit-any
      const b = scene.eqs.get(uid)?.sprite.getBounds();
      if (!b) return null;
      const view = scene.cameras.main.worldView;
      const rect = document.querySelector('canvas')!.getBoundingClientRect();
      const k = rect.width / view.width;
      const x0 = rect.left + (b.x - 56 - view.x) * k;
      const y0 = rect.top + (b.y - 40 - view.y) * k;
      const x = Math.max(0, x0);
      const y = Math.max(0, y0);
      return { x, y, width: Math.min(window.innerWidth - x, (b.width + 112) * k), height: Math.min(window.innerHeight - y, (b.height + 100) * k) };
    }, r.uid);
    if (clip && clip.width > 40 && clip.height > 40) await page.screenshot({ path: `${OUT}/${name}-31-coin-${n}.png`, clip });
    else errors.push(`[test] lieu ${n} : coin boisson hors de l’écran`);
    // la fiche du serveur annonce les chiffres de staff.json, et refuse l'embauche dans les lieux 1 à 3
    await page.evaluate(() => (window as unknown as { __session: any }).__session.panel.set('employes')); // eslint-disable-line @typescript-eslint/no-explicit-any
    await page.waitForTimeout(400);
    const fiche = ((await page.textContent('[data-testid=bonus-serveur]').catch(() => '')) ?? '').replace(/ /g, ' ');
    const attendu = await page.evaluate(() => {
      const s = (window as unknown as { __session: any }).__session.content.staff.serveur.service; // eslint-disable-line @typescript-eslint/no-explicit-any
      return [`+${Math.round(s.patience * 100)} %`, `gros gains +${Math.round(s.grosGains * 100)} %`];
    });
    if (!attendu.every((a) => fiche.includes(a))) errors.push(`[test] fiche du serveur : « ${fiche} »`);
    if (n < 4 && (await page.$('[data-testid=hire-serveur]'))) errors.push(`[test] lieu ${n} : on peut embaucher un serveur`);
    await page.locator('[data-testid=bonus-serveur]').scrollIntoViewIfNeeded().catch(() => undefined);
    if (n === 1 || n === 4) await page.screenshot({ path: `${OUT}/${name}-32-fiche-serveur-${n}.png` });
    await page.evaluate(() => {
      const s = (window as unknown as { __session: any }).__session; // eslint-disable-line @typescript-eslint/no-explicit-any
      s.panel.set('none');
      s.speed = 1;
    });
  }
  return errors;
}

/** Pour chaque lieu à scène : scène posée, du monde, puis chaque spectacle lancé et photographié (gros plan sur la scène). */
async function spectacles(page: Page, name: string): Promise<string[]> {
  const errors: string[] = [];
  /** Gros plan sur un objet (position à l'écran lue dans la scène Phaser). */
  const grosPlan = async (uid: number, file: string, marge = 60) => {
    const clip = await page.evaluate(
      ([u, m]) => {
        const scene = (window as unknown as { __game: any }).__game.scene.getScenes(true)[0]; // eslint-disable-line @typescript-eslint/no-explicit-any
        const b = scene.eqs.get(u)?.sprite.getBounds();
        if (!b) return null;
        const view = scene.cameras.main.worldView;
        const rect = document.querySelector('canvas')!.getBoundingClientRect();
        const k = rect.width / view.width;
        const x = Math.max(0, rect.left + (b.x - m - view.x) * k);
        const y = Math.max(0, rect.top + (b.y - m - view.y) * k);
        return { x, y, width: Math.min(window.innerWidth - x, (b.width + 2 * m) * k), height: Math.min(window.innerHeight - y, (b.height + 2 * m + 40) * k) };
      },
      [uid, marge] as const,
    );
    if (clip && clip.width > 40 && clip.height > 40) await page.screenshot({ path: `${OUT}/${file}`, clip });
    else errors.push(`[test] ${file} : objet hors de l’écran`);
  };
  for (const n of [3, 4, 5]) {
    const r = await page.evaluate(async (num) => {
      const P = await import('/src/sim/progression.ts' as string);
      const G = await import('/src/sim/game.ts' as string);
      const Grid = await import('/src/sim/grid.ts' as string);
      const s = (window as unknown as { __session: any }).__session; // eslint-disable-line @typescript-eslint/no-explicit-any
      const c = s.content;
      const v = Object.values(c.venues as Record<string, any>).find((q) => q.numero === num)!; // eslint-disable-line @typescript-eslint/no-explicit-any
      s.speed = 0;
      s.popup.set(null);
      s.panel.set('none');
      s.replaceState(P.arriverDirectement(s.state, c, v.id));
      const st = s.state;
      st.money = 1e13;
      const z = v.zones.find((q: { prix: number }) => q.prix === 0);
      const ici = Object.values(c.equipment as Record<string, any>).filter((d) => d.lieux.includes(v.id)); // eslint-disable-line @typescript-eslint/no-explicit-any
      const def = ici.find((d) => d.scene);
      const spot = Grid.findPlacement(c, G.roomOf(st, c), st.equipment, def.id, [(z.x + z.largeur / 2) * 2, z.y * 2], 0);
      if (!spot || !G.buy(st, c, spot).ok) return { erreur: 'scène impossible à poser' };
      const machine = ici.find((d) => d.categorie === 'machine');
      for (let i = 0; i < 6; i++) {
        const m = Grid.findPlacement(c, G.roomOf(st, c), st.equipment, machine.id, [z.x * 2, (z.y + z.hauteur - 1) * 2], 0);
        if (m) G.buy(st, c, m);
      }
      G.hire(st, c, 'croupier');
      G.hire(st, c, 'caissier');
      for (let i = 0; i < 14; i++) G.spawnClient(st, c, [], '*');
      G.advance(st, c, 30);
      const e = st.equipment.find((q: { defId: string }) => q.defId === def.id);
      const [, h] = Grid.rotatedSize(def, e.rot);
      // le patron juste devant la scène : la caméra la cadre bien, même sur téléphone
      st.player = Grid.cellCenter(Grid.nearestWalkable(G.layoutOf(st, c), (e.x + 4) / 2, Math.min((e.y + h) / 2 + 0.3, v.hauteur - 0.6)));
      s.emit([{ type: 'layout' }]);
      s.speed = 1;
      return { uid: e.uid as number, ids: def.scene.spectacles as string[] };
    }, n);
    if ('erreur' in r) {
      errors.push(`[test] lieu ${n} : ${r.erreur}`);
      continue;
    }
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
      const s = (window as unknown as { __session: any }).__session; // eslint-disable-line @typescript-eslint/no-explicit-any
      s.popup.set(null);
      s.panel.set('scene');
    });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${name}-40-menu-scene-${n}.png` });
    // le magicien du lieu 4 quatre fois de suite : raté (lapin), réussi (colombes), raté (disparition), réussi (cartes) ;
    // le débutant du lieu 3 deux fois (il rate tout : lapin, puis colombes)
    const fois: Record<string, number> = { magicien: 4, 'apprenti-magicien': 2 };
    const runs: [string, number][] = r.ids.flatMap((id): [string, number][] => (fois[id] ? Array.from({ length: fois[id] }, (_, k): [string, number] => [id, k + 1]) : [[id, 0]]));
    /** Le bon moment pour la photo (secondes après le début du spectacle) : pendant un saut, juste après un tour… */
    const moment: Record<string, number> = { chanteur: 8.5, rockstar: 6.9, 'apprenti-magicien': 9.5, magicien: 9.5, 'grand-magicien': 9.5, danseuses: 6 };
    for (const [id, run] of runs) {
      const fichier = `${n}-${run ? `${id}-${run}` : id}`;
      const ok = await page.evaluate(async (sp) => {
        const S = await import('/src/sim/scene.ts' as string);
        const s = (window as unknown as { __session: any }).__session; // eslint-disable-line @typescript-eslint/no-explicit-any
        S.arreterScene(s.state, s.content);
        s.state.repos.spectacle = 0;
        // le patron ne court plus après une grosse mise (sinon il faut attendre quelques secondes)
        delete s.state.patronCourse;
        delete s.state.patronJackpot;
        s.state.patronKO = false;
        s.lancerSpectacle(sp);
        return s.state.scene?.id === sp;
      }, id);
      if (!ok) {
        errors.push(`[test] lieu ${n} : spectacle « ${id} » pas lancé`);
        continue;
      }
      await page.evaluate(() => (window as unknown as { __session: any }).__session.popup.set(null)); // eslint-disable-line @typescript-eslint/no-explicit-any
      // attendre le bon moment, en temps de jeu (le jeu peut ralentir pendant les captures)
      await page.waitForFunction((t) => ((window as unknown as { __session: any }).__session.state.scene?.t ?? 99) >= t, moment[id] ?? 7, { timeout: 30000 }).catch(() => undefined); // eslint-disable-line @typescript-eslint/no-explicit-any
      await page.evaluate(() => (window as unknown as { __session: any }).__session.popup.set(null)); // eslint-disable-line @typescript-eslint/no-explicit-any
      await page.waitForTimeout(60);
      await page.screenshot({ path: `${OUT}/${name}-41-spectacle-${fichier}.png` });
      await grosPlan(r.uid, `${name}-42-spectacle-${fichier}.png`);
      // fin accélérée : personne ne reste devant la scène, plus de bonus
      const fin = await page.evaluate(async () => {
        const G = await import('/src/sim/game.ts' as string);
        const s = (window as unknown as { __session: any }).__session; // eslint-disable-line @typescript-eslint/no-explicit-any
        const st = s.state;
        if (st.scene) G.advance(st, s.content, st.scene.duree - st.scene.t + 0.5);
        return {
          scene: st.scene !== null,
          public: st.clients.filter((q: { phase: string }) => q.phase === 'scene').length,
          bonus: st.effets.filter((e: { id: string }) => e.id.startsWith('scene#')).length,
        };
      });
      if (fin.scene || fin.public || fin.bonus) errors.push(`[test] lieu ${n}, ${id} : après la fin ${JSON.stringify(fin)}`);
    }
  }
  // Las Vegas, scène tournée contre le mur de droite (rotation 1) : la troupe s'y place aussi
  for (const rot of [1]) {
    const r = await page.evaluate(async (rot) => {
      const G = await import('/src/sim/game.ts' as string);
      const Grid = await import('/src/sim/grid.ts' as string);
      const S = await import('/src/sim/scene.ts' as string);
      const s = (window as unknown as { __session: any }).__session; // eslint-disable-line @typescript-eslint/no-explicit-any
      const st = s.state;
      const c = s.content;
      S.arreterScene(st, c);
      const e = S.sceneOf(st, c);
      if (!e) return null;
      const v = c.venues[st.venueId];
      const spot = Grid.findPlacement(c, G.roomOf(st, c), st.equipment, e.defId, [rot === 1 ? v.largeur * 2 - 4 : 4, v.hauteur], rot, e.uid, true);
      if (!spot || !G.move(st, c, e.uid, spot.x, spot.y, rot).ok) return null;
      st.repos.spectacle = 0;
      delete st.patronCourse;
      delete st.patronJackpot;
      st.patronKO = false;
      s.emit([{ type: 'layout' }]);
      s.lancerSpectacle('danseuses');
      const [w, h] = Grid.rotatedSize(c.equipment[e.defId], rot);
      st.player = Grid.cellCenter(Grid.nearestWalkable(G.layoutOf(st, c), (spot.x + w / 2) / 2, (spot.y + h / 2) / 2));
      return e.uid as number;
    }, rot);
    if (r === null) {
      errors.push(`[test] Las Vegas : scène impossible à tourner (rotation ${rot})`);
      continue;
    }
    await page.waitForFunction(() => ((window as unknown as { __session: any }).__session.state.scene?.t ?? 99) >= 7, undefined, { timeout: 30000 }).catch(() => undefined); // eslint-disable-line @typescript-eslint/no-explicit-any
    await page.evaluate(() => (window as unknown as { __session: any }).__session.popup.set(null)); // eslint-disable-line @typescript-eslint/no-explicit-any
    await page.waitForTimeout(60);
    await grosPlan(r, `${name}-43-scene-tournee-${rot}.png`);
  }
  // Le mariage à Las Vegas : cérémonie (questions, « oui ») puis la fête (confettis)
  const zone = await page.evaluate(async () => {
    const G = await import('/src/sim/game.ts' as string);
    const Grid = await import('/src/sim/grid.ts' as string);
    const S = await import('/src/sim/scene.ts' as string);
    const s = (window as unknown as { __session: any }).__session; // eslint-disable-line @typescript-eslint/no-explicit-any
    const st = s.state;
    const c = s.content;
    S.arreterScene(st, c);
    s.popup.set(null);
    s.panel.set('none');
    const v = c.venues[st.venueId];
    const z = v.zones.find((q: { prix: number }) => q.prix === 0);
    if (!S.zoneMariageOf(st, c)) {
      const spot = Grid.findPlacement(c, G.roomOf(st, c), st.equipment, 'zone-mariage', [(z.x + z.largeur / 2) * 2, (z.y + z.hauteur / 2) * 2 + 4], 0);
      if (!spot || !G.buy(st, c, spot).ok) return null;
    }
    for (let i = 0; i < 14; i++) G.spawnClient(st, c, [], '*');
    G.advance(st, c, 15);
    st.repos.mariage = 0;
    s.emit([{ type: 'layout' }]);
    s.panel.set('scene');
    return S.zoneMariageOf(st, c).uid as number;
  });
  if (zone === null) errors.push('[test] Las Vegas : zone de mariage impossible à poser');
  else {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${name}-44-menu-mariage.png` });
    const lance = await page.evaluate(() => {
      const s = (window as unknown as { __session: any }).__session; // eslint-disable-line @typescript-eslint/no-explicit-any
      // le patron ne court plus après une grosse mise (sinon le bouton attend quelques secondes)
      delete s.state.patronCourse;
      delete s.state.patronJackpot;
      s.state.patronKO = false;
      s.lancerMariage();
      return s.state.scene?.type === 'mariage';
    });
    if (!lance) errors.push('[test] le mariage ne s’est pas lancé');
    const attendre = (ok: string) =>
      page.waitForFunction((f) => new Function('sc', `return ${f}`)((window as unknown as { __session: any }).__session.state.scene), ok, { timeout: 60000 }).catch(() => errors.push(`[test] mariage : attente trop longue (${ok})`)); // eslint-disable-line @typescript-eslint/no-explicit-any
    await attendre('sc && sc.etape === "ceremonie" && sc.dit >= 2');
    await page.waitForTimeout(400);
    await page.evaluate(() => (window as unknown as { __session: any }).__session.popup.set(null)); // eslint-disable-line @typescript-eslint/no-explicit-any
    await page.screenshot({ path: `${OUT}/${name}-45-mariage-ceremonie.png` });
    await grosPlan(zone, `${name}-46-mariage-ceremonie.png`, 70);
    await attendre('sc && sc.etape === "fete"');
    await page.waitForTimeout(900);
    await page.evaluate(() => (window as unknown as { __session: any }).__session.popup.set(null)); // eslint-disable-line @typescript-eslint/no-explicit-any
    await grosPlan(zone, `${name}-47-mariage-fete.png`, 70);
    await attendre('sc === null');
    // les invités se relèvent et ressortent de leur rang
    await page.waitForTimeout(2500);
    const apres = await page.evaluate(() => {
      const st = (window as unknown as { __session: any }).__session.state; // eslint-disable-line @typescript-eslint/no-explicit-any
      return { scene: st.clients.filter((q: { phase: string }) => q.phase === 'scene').length, patron: !!st.patronMariage, mariages: st.stats.mariages };
    });
    if (apres.scene || apres.patron || apres.mariages < 1) errors.push(`[test] après le mariage : ${JSON.stringify(apres)}`);
  }

  await page.evaluate(() => (window as unknown as { __session: any }).__session.panel.set('none')); // eslint-disable-line @typescript-eslint/no-explicit-any
  return errors;
}

/** Atelier PNJ : un client créé avec une image quelconque (fond blanc, 240×300), puis testé dans le jeu. */
async function atelier(browser: Browser): Promise<string[]> {
  const errors: string[] = [];
  const id = 'verif-atelier-bonhomme';
  const dir = `src/content/npcs/${id}`;
  const img = `${OUT}/image-de-test.png`;
  const p = new Pix(240, 300);
  p.rect(0, 0, 240, 300, hex('#ffffff'));
  p.ellipse(120, 90, 60, 55, hex('#f0a040'));
  p.ellipse(140, 80, 8, 10, hex('#202020'));
  p.rect(80, 140, 80, 100, hex('#3060c0'));
  p.rect(85, 240, 25, 50, hex('#303030'));
  p.rect(130, 240, 25, 50, hex('#303030'));
  writeFileSync(img, toPNG(p));
  rmSync(dir, { recursive: true, force: true });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.text().includes('GL Driver Message')) return;
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`[exception] ${e.message}`));
  try {
    const t0 = Date.now();
    await page.goto(URL + 'atelier');
    await page.waitForSelector('.entry'); // liste chargée (sinon l'atelier pourrait encore ouvrir un autre client)
    await page.click('[data-testid=nouveau]');
    await page.fill('[data-testid=champ-nom]', 'Vérif Atelier Bonhomme');
    await page.fill('[data-testid=champ-description]', 'Créé par la vérification automatique.');
    await page.click('[data-testid=onglet-importer]');
    await page.setInputFiles('[data-testid=fichier]', img);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/atelier-1-import.png` });
    await page.click('[data-testid=enregistrer]');
    await page.waitForSelector('[data-testid=message]');
    await page.waitForTimeout(1500); // le serveur recharge les pages : l'atelier doit rouvrir le même client
    await page.waitForSelector('[data-testid=message]');
    const msg = (await page.textContent('[data-testid=message]')) ?? '';
    const shown = await page.inputValue('[data-testid=champ-id]');
    if (shown !== id) errors.push(`[test] atelier : après l'enregistrement, l'atelier affiche « ${shown} » au lieu du nouveau client`);
    if (!(await page.$('[data-testid=tester]'))) errors.push('[test] atelier : bouton « Tester dans le jeu » absent après l’enregistrement');
    if (!msg.includes('Enregistré')) errors.push(`[test] atelier : ${msg}`);
    if (!existsSync(`${dir}/npc.json`) || !existsSync(`${dir}/sprite.png`)) errors.push('[test] atelier : fichiers non créés');
    else if (JSON.parse(readFileSync(`${dir}/npc.json`, 'utf8')).id !== id) errors.push('[test] atelier : identifiant inattendu');
    console.log(`atelier : client créé en ${((Date.now() - t0) / 1000).toFixed(1)} s (hors temps de frappe)`);
    await page.screenshot({ path: `${OUT}/atelier-2-enregistre.png` });
    // ses habits de mariage, dessinés par-dessus l'image importée
    const habits = page.locator('[data-testid=apercu-mariage]');
    if (!(await habits.count())) errors.push('[test] atelier : aperçu des habits de mariage absent');
    else {
      await habits.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await habits.screenshot({ path: `${OUT}/atelier-2b-habits-mariage.png` });
    }
    // Composer : un personnage au hasard s'affiche sans erreur
    await page.click('[data-testid=onglet-composer]');
    await page.click('[data-testid=hasard]');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/atelier-3-composer.png` });

    // Tester dans le jeu : seul ce client vient.
    const game = await ctx.newPage();
    game.on('pageerror', (e) => errors.push(`[jeu exception] ${e.message}`));
    await game.goto(`${URL}?client=${id}`);
    await game.waitForSelector('[data-testid=money]');
    let came = false;
    for (let i = 0; i < 40 && !came; i++) {
      await game.waitForTimeout(250);
      came = await game.evaluate((npc) => (window as unknown as { __session: { state: { clients: { npcId: string }[] } } }).__session.state.clients.some((q) => q.npcId === npc), id);
    }
    if (!came) errors.push('[test] atelier : le client créé n’est pas venu dans le jeu');
    await game.waitForTimeout(3000);
    await game.screenshot({ path: `${OUT}/atelier-4-dans-le-jeu.png` });
  } finally {
    await ctx.close();
    rmSync(dir, { recursive: true, force: true });
  }
  return errors;
}

const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
// `SEUL=scenes npm run check` : seulement les spectacles (plus rapide pendant qu'on y travaille)
if (process.env.SEUL === 'scenes') {
  for (const [name, opts] of [
    ['pc', { viewport: { width: 1280, height: 720 } }],
    ['telephone', (({ defaultBrowserType: _, ...d }) => d)(devices['iPhone 13 landscape'])],
  ] as const) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`[exception] ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(`[error] ${m.text()}`));
    await page.goto(URL + '?test=1&accueil=non');
    await page.waitForSelector('[data-testid=money]');
    errors.push(...(await spectacles(page, name)));
    console.log(errors.length ? `${name} :\n  ${errors.join('\n  ')}` : `${name} : aucune erreur.`);
    await ctx.close();
  }
  await browser.close();
  process.exit(0);
}
let failed = false;
for (const [name, opts, phone] of [
  ['pc', { viewport: { width: 1280, height: 720 } }, false],
  ['telephone', (({ defaultBrowserType: _, ...d }) => d)(devices['iPhone 13 landscape']), true],
] as const) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = await run(name, page, phone);
  if (errors.length) {
    failed = true;
    console.log(`${name} : problèmes détectés :\n  ${errors.join('\n  ')}`);
  } else console.log(`${name} : aucune erreur en console.`);
  await ctx.close();
}
const atelierErrors = await atelier(browser);
if (atelierErrors.length) {
  failed = true;
  console.log(`atelier : problèmes détectés :\n  ${atelierErrors.join('\n  ')}`);
} else console.log('atelier : aucune erreur en console.');
await browser.close();
process.exit(failed ? 1 : 0);
