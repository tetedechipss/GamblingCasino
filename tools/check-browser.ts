// Vérification dans un vrai navigateur (Chromium via Playwright), en taille PC puis téléphone horizontal.
// Usage : lancer `npm run dev` dans un terminal, puis `npm run check` dans un autre.
// Les captures d'écran vont dans test-results/.
import { chromium, devices, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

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
      stats: { totalEarned: number; manualCollected: number; patronDealTime: number };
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

  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL + '?vitesse=8');
  await page.waitForSelector('[data-testid=money]');
  await page.waitForTimeout(6000); // ~50 s de jeu accéléré
  await page.screenshot({ path: `${OUT}/${name}-1-debut.png` });

  const tap = async (sel: string) => {
    const el = await page.waitForSelector(sel, { timeout: 3000 }).catch(() => null);
    if (!el) return void errors.push(`[test] élément introuvable : ${sel}`);
    if (await el.isDisabled()) return void errors.push(`[test] bouton désactivé : ${sel}`);
    await (isPhone ? el.tap() : el.click());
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
  const earnedBefore = await page.evaluate(() => (window as unknown as Win).__session.state.stats.totalEarned);
  if (earnedBefore > 0) errors.push('[test] la table a rapporté sans croupier');
  await walkTo(7.5, 11.5);
  await walkTo(7.5, 6.4);
  await walkTo(9.5, 6.4);
  await walkTo(9.5, 6.75); // place du croupier : il s'y assoit
  const pos = await player();
  if (Math.hypot(pos.x - 9.5, pos.y - 6.75) > 0.3) errors.push(`[test] le patron n'a pas atteint la place du croupier (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)})`);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${name}-2-distribue.png` });
  const st = await page.evaluate(() => ({ ...(window as unknown as Win).__session.state.stats }));
  if (!(st.patronDealTime > 0)) errors.push('[test] le patron ne distribue pas');
  if (!(st.manualCollected > 0)) errors.push('[test] le patron n’a pas ramassé en distribuant');
  console.log(`${name} : distribué ${st.patronDealTime.toFixed(0)} s, ramassé ${st.manualCollected.toFixed(0)} $`);

  // Boutique : acheter une machine à sous et la poser
  await page.evaluate(() => ((window as unknown as Win).__session.state.money += 2000));
  await tap('[data-testid=btn-boutique]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name}-3-boutique.png` });
  await tap('[data-testid=buy-machine-a-sous]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name}-4-placement.png` });
  await tap('[data-testid=btn-rotate]');
  await tap('[data-testid=btn-poser]');
  await page.waitForTimeout(200);
  await tap('[data-testid=btn-boutique]');
  await tap('[data-testid=buy-roulette]');
  await page.waitForTimeout(200);
  await tap('[data-testid=btn-poser]');

  // Agrandir : acheter le cellier du voisin
  await tap('[data-testid=btn-boutique]');
  await page.waitForTimeout(200);
  await page.evaluate(() => document.querySelector('[data-testid=zone-cellier]')?.scrollIntoView());
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/${name}-5-caves.png` });
  await tap('[data-testid=zone-cellier]');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const zones = await page.evaluate(() => (window as unknown as Win).__session.state.zones.join(','));
  if (!zones.includes('cellier')) errors.push(`[test] cave voisine non achetée (${zones})`);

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
  await walkTo(7.5, 10.5);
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
    return { eq: s.state.equipment.map((e) => e.defId).sort().join(','), staff: s.state.staff.length, zones: s.state.zones.join(','), money: Math.floor(s.state.money) };
  });
  await page.reload();
  await page.waitForSelector('[data-testid=money]');
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => {
    const s = (window as unknown as Win).__session;
    return { eq: s.state.equipment.map((e) => e.defId).sort().join(','), staff: s.state.staff.length, zones: s.state.zones.join(','), money: Math.floor(s.state.money) };
  });
  if (before.eq !== after.eq || before.staff !== after.staff || before.zones !== after.zones || after.money < before.money - 1)
    errors.push(`[test] sauvegarde : avant ${JSON.stringify(before)} / après ${JSON.stringify(after)}`);
  await page.screenshot({ path: `${OUT}/${name}-9-rechargement.png` });
  console.log(`${name} : avant ${JSON.stringify(before)} / après rechargement ${JSON.stringify(after)}`);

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

const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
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
await browser.close();
process.exit(failed ? 1 : 0);
