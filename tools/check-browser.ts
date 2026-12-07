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
    state: { money: number; equipment: { defId: string }[]; staff: unknown[]; clients: unknown[]; player: { x: number; y: number }; stats: { totalEarned: number; manualCollected: number } };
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

  // Marcher jusqu'à la table et ramasser
  const tap = async (sel: string) => {
    const el = await page.waitForSelector(sel, { timeout: 3000 }).catch(() => null);
    if (!el) return void errors.push(`[test] élément introuvable : ${sel}`);
    if (await el.isDisabled()) return void errors.push(`[test] bouton désactivé : ${sel}`);
    await (isPhone ? el.tap() : el.click());
  };
  if (!isPhone) {
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1000);
    await page.keyboard.up('KeyW');
  } else {
    // joystick : glisser vers le haut sur la moitié gauche
    const vp = page.viewportSize()!;
    const cdp = await page.context().newCDPSession(page);
    const x = vp.width * 0.2;
    const y = vp.height * 0.6;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 6; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - i * 8 }] });
      await page.waitForTimeout(40);
    }
    await page.waitForTimeout(900);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await page.waitForTimeout(400);
  const action = await page.$('[data-testid=btn-action]');
  if (action) await tap('[data-testid=btn-action]');
  else errors.push('[test] bouton « Ramasser » absent près de la table');
  await page.waitForTimeout(300);
  const manual = await page.evaluate(() => (window as unknown as Win).__session.state.stats.manualCollected);
  if (!(manual > 0)) errors.push('[test] le ramassage à la main n’a rien rapporté');
  await page.screenshot({ path: `${OUT}/${name}-2-ramasse.png` });

  // Boutique : acheter une machine à sous et la poser
  await page.evaluate(() => ((window as unknown as Win).__session.state.money += 1000));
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

  // Employés : embaucher le caissier
  await tap('[data-testid=btn-employes]');
  await page.waitForTimeout(200);
  await tap('[data-testid=hire-caissier]');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `${OUT}/${name}-5-caissier.png` });

  // Mode aménagement
  await tap('[data-testid=btn-amenager]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name}-6-amenager.png` });
  await tap('[data-testid=btn-fin-amenager]');

  // Fermer / rouvrir : tout doit être là
  const before = await page.evaluate(() => {
    const s = (window as unknown as Win).__session;
    s.saveNow();
    return { eq: s.state.equipment.map((e) => e.defId).sort().join(','), staff: s.state.staff.length, money: Math.floor(s.state.money) };
  });
  await page.reload();
  await page.waitForSelector('[data-testid=money]');
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => {
    const s = (window as unknown as Win).__session;
    return { eq: s.state.equipment.map((e) => e.defId).sort().join(','), staff: s.state.staff.length, money: Math.floor(s.state.money) };
  });
  if (before.eq !== after.eq || before.staff !== after.staff || after.money < before.money - 1)
    errors.push(`[test] sauvegarde : avant ${JSON.stringify(before)} / après ${JSON.stringify(after)}`);
  await page.screenshot({ path: `${OUT}/${name}-7-rechargement.png` });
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
