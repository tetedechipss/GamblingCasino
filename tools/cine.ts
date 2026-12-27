// Page d'accueil et cinématiques jouées dans un vrai navigateur (Chromium via Playwright), PC et téléphone horizontal :
//   - l'accueil (avec et sans partie), « Nouvelle partie », l'introduction jusqu'au début du tutoriel ;
//   - chacune des 5 cinématiques, une capture toutes les quelques secondes (test-results/cine/<profil>/<cinématique>-NN.png) ;
//   - « Passer » (avec confirmation), le jeu fermé pendant une cinématique, les messages d'arrivée du Parrain avec leurs flèches.
// Usage : lancer `npm run dev` dans un terminal, puis `npm run cine` dans un autre (URL=http://localhost:5174/ si le port est autre).
//   -- --seul=pc|se-h   un seul profil      -- --pas=4   secondes entre deux captures
import { chromium, type Browser } from '@playwright/test';
import { mkdirSync, rmSync } from 'node:fs';

const URL = process.env.URL ?? 'http://localhost:5173/';
const OUT = 'test-results/cine';
const PAS = Number(process.argv.find((a) => a.startsWith('--pas='))?.slice(6) ?? 4);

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

async function profilTest(navigateur: Browser, profil: Profil): Promise<string[]> {
  const dossier = `${OUT}/${profil.id}`;
  rmSync(dossier, { recursive: true, force: true });
  mkdirSync(dossier, { recursive: true });
  const ctx = await navigateur.newContext({ viewport: { width: profil.w, height: profil.h }, deviceScaleFactor: profil.dpr, hasTouch: profil.tactile, isMobile: profil.tactile });
  const page = await ctx.newPage();
  const erreurs: string[] = [];
  page.on('console', (m) => {
    if (/GL Driver Message|GPU stall|CONTEXT_LOST_WEBGL|WebGL Context/.test(m.text())) return;
    if (m.type() === 'error' || m.type() === 'warning') erreurs.push(`[${m.type()}] ${m.text().slice(0, 220)}`);
  });
  page.on('pageerror', (e) => erreurs.push(`[exception] ${e.message}`));
  const shot = (nom: string) => page.screenshot({ path: `${dossier}/${nom}.png` });
  const ecran = () => page.evaluate(() => (window as Any).__session.ecran.get() as string);
  const toucher = async (sel: string) => {
    const el = await page.waitForSelector(sel, { timeout: 8000 }).catch(() => null);
    if (!el) throw new Error(`élément introuvable : ${sel}`);
    await (profil.tactile ? el.tap({ force: true }) : el.click({ force: true }));
    await page.waitForTimeout(300);
  };
  const attendreEcran = async (voulu: string, secondes: number) => {
    for (let t = 0; t < secondes * 5; t++) {
      if ((await ecran()) === voulu) return true;
      await page.waitForTimeout(200);
    }
    return false;
  };
  /** Joue une cinématique en entier, avec une capture tous les PAS secondes. */
  const jouer = async (id: string, avant: () => Promise<void>) => {
    const debut = Date.now();
    await avant();
    if (!(await attendreEcran('cine', 5))) throw new Error(`${id} : la cinématique ne démarre pas`);
    let n = 0;
    let prochain = 1.5;
    while ((await ecran()) === 'cine') {
      const t = (Date.now() - debut) / 1000;
      if (t >= prochain) {
        await shot(`${id}-${String(++n).padStart(2, '0')}`);
        prochain += PAS;
      }
      if (t > 120) throw new Error(`${id} : plus de 120 s, trop long`);
      await page.waitForTimeout(150);
    }
    const duree = Math.round((Date.now() - debut) / 1000);
    console.log(`  ${profil.id} ${id} : ${duree} s, ${n} captures`);
    // (les textes vont 3 fois plus vite depuis regles.json → texte.vitesse : les cinématiques durent 20 à 40 s)
    if (duree < 15 || duree > 75) erreurs.push(`[durée] ${id} dure ${duree} s (attendu 20 à 60 s)`);
  };

  try {
    // ---- accueil sans partie ----
    await page.goto(URL + 'atelier');
    await page.evaluate(() => localStorage.clear());
    await page.goto(URL);
    await page.waitForSelector('[data-testid=accueil]', { timeout: 30000 });
    await page.waitForTimeout(2500);
    await shot('accueil-sans-partie');
    if (await page.$('[data-testid=accueil-continuer]')) erreurs.push('[accueil] « Continuer » alors qu\'il n\'y a pas de partie');

    // ---- nouvelle partie : l'introduction, puis le tutoriel ----
    await jouer('intro', () => toucher('[data-testid=accueil-nouvelle]'));
    await page.waitForTimeout(1200);
    await shot('intro-fin-tutoriel');
    if (!(await page.evaluate(() => !!(window as Any).__session.state.tuto))) erreurs.push('[intro] le tutoriel ne commence pas après l\'introduction');
    if (!(await page.$('[data-testid=tuto]'))) erreurs.push('[intro] la boîte du tutoriel n\'apparaît pas');

    // ---- les autres cinématiques (rejouées depuis le menu de test) ----
    for (const id of ['cave-bar', 'bar-fetes', 'fetes-ville', 'ville-vegas'])
      await jouer(id, () => page.evaluate((i) => (window as Any).__session.lancerCine(i, true), id));

    // ---- « Passer » : confirmation, « Non » reprend, « Oui » finit ----
    await page.evaluate(() => (window as Any).__session.lancerCine('bar-fetes', true));
    await page.waitForTimeout(3000);
    await toucher('[data-testid=cine-passer]');
    await shot('passer-confirmation');
    await toucher('[data-testid=cine-passer-non]');
    if ((await ecran()) !== 'cine') erreurs.push('[passer] « Non, continuer » a quand même arrêté la cinématique');
    await toucher('[data-testid=cine-passer]');
    await toucher('[data-testid=cine-passer-oui]');
    if (!(await attendreEcran('jeu', 5))) erreurs.push('[passer] « Oui, passer » ne ramène pas au jeu');

    // ---- accueil avec une partie ; copie de l'ancienne partie ----
    await page.evaluate(() => (window as Any).__session.saveNow());
    // une partie existe : l'accueil ne s'affiche plus tout seul, on revient directement dans la partie
    await page.goto(URL);
    await page.waitForFunction(() => (window as Any).__session, null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    if (await page.$('[data-testid=accueil]')) erreurs.push("[accueil] l'accueil s'affiche alors qu'une partie existe");
    if ((await ecran()) === 'accueil') erreurs.push("[accueil] l'écran est l'accueil alors qu'une partie existe");
    // (en développement, ?accueil=oui le montre quand même : pour les captures)
    await page.goto(URL + '?accueil=oui');
    await page.waitForSelector('[data-testid=accueil-continuer]', { timeout: 30000 });
    await page.waitForTimeout(2000);
    await shot('accueil-avec-partie');
    await toucher('[data-testid=accueil-options]');
    await shot('accueil-options');
    await page.evaluate(() => (window as Any).__session.panel.set('none'));
    await toucher('[data-testid=accueil-nouvelle]');
    await shot('accueil-confirmation');
    await toucher('[data-testid=accueil-confirme-non]');
    await toucher('[data-testid=accueil-continuer]');
    if ((await ecran()) !== 'jeu') erreurs.push('[accueil] « Continuer » ne lance pas la partie');

    // ---- le jeu fermé pendant une cinématique : on reprend juste après ----
    await page.evaluate(async () => {
      const s = (window as Any).__session;
      const P = await import('/src/sim/progression.ts' as string);
      const H = await import('/src/sim/histoire.ts' as string);
      s.state.tuto = null;
      s.state = P.arriverDirectement(s.state, s.content, 'arriere-salle');
      s.state.meta.histoire.vues = ['intro'];
      H.declencherCine(s.state, s.content);
      s.lancerCine(s.state.meta.histoire.cine);
    });
    await page.waitForTimeout(3000);
    const avant = await page.evaluate(() => (window as Any).__session.state.meta.histoire.cine as string | null);
    await page.evaluate(() => (window as Any).__session.saveNow());
    await page.goto(URL);
    await page.waitForFunction(() => (window as Any).__session, null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    const apres = await page.evaluate(() => {
      const h = (window as Any).__session.state.meta.histoire;
      return { cine: h.cine, arrivee: h.arrivee, vues: h.vues, ecran: (window as Any).__session.ecran.get() };
    });
    console.log(`  ${profil.id} fermé pendant « ${avant} » :`, JSON.stringify(apres));
    if (apres.cine || !apres.arrivee || apres.ecran !== 'jeu') erreurs.push(`[reprise] après fermeture pendant une cinématique : ${JSON.stringify(apres)}`);
    await page.waitForTimeout(2500);
    await shot('reprise-arrivee');
    if (!(await page.$('[data-testid=arrivee]'))) erreurs.push('[reprise] le message d\'arrivée du Parrain n\'apparaît pas');

    // ---- messages d'arrivée avec leurs flèches ----
    for (const [id, lieu] of [['cave-bar', 'arriere-salle'], ['bar-fetes', 'petite-ville'], ['ville-vegas', 'las-vegas']] as const) {
      await page.evaluate(
        async ([i, l]) => {
          const s = (window as Any).__session;
          const P = await import('/src/sim/progression.ts' as string);
          s.state = P.arriverDirectement(s.state, s.content, l);
          s.state.money = 1e7;
          s.state.meta.histoire.cine = null;
          s.state.meta.histoire.arrivee = i;
          s.panel.set('none');
          s.popup.set(null); // l'argent de l'essai suffit au bail : la fenêtre « Tu peux déménager » ne doit pas cacher le message
          s.notify();
        },
        [id, lieu],
      );
      await page.waitForSelector('[data-testid=arrivee]', { timeout: 5000 }).catch(() => erreurs.push(`[arrivée ${id}] pas de boîte`));
      await page.waitForTimeout(6000);
      await shot(`arrivee-${id}-1-boite`);
      await toucher('[data-testid=btn-boutique]');
      await page.waitForTimeout(400);
      await shot(`arrivee-${id}-2-boutique`);
      // (l'onglet montré est parfois déjà ouvert : le message s'efface alors 1,5 s plus tard, la flèche se vérifie tout de suite)
      if (!(await page.$('[data-testid=tuto-fleche]'))) erreurs.push(`[arrivée ${id}] aucune flèche dans la boutique`);
      const ong = await page.evaluate((i) => (window as Any).__session.content.histoire.cines[i].arrivee.montre.onglet as string, id);
      await toucher(`[data-testid=onglet-${ong}]`);
      await page.waitForTimeout(800);
      await shot(`arrivee-${id}-3-onglet`);
      // une fois l'onglet vu, le message s'efface tout seul : l'écran redevient normal, boutique encore ouverte
      await page.waitForTimeout(2200);
      await shot(`arrivee-${id}-4-fini`);
      if (await page.evaluate(() => !!(window as Any).__session.state.meta.histoire.arrivee)) erreurs.push(`[arrivée ${id}] le message ne s'efface pas après avoir vu l'onglet`);
      if (await page.$('[data-testid=tuto-fleche]')) erreurs.push(`[arrivée ${id}] la flèche reste après avoir vu l'onglet`);
      await page.evaluate(() => (window as Any).__session.panel.set('none'));
    }
  } catch (e) {
    erreurs.push(`[cine] ${(e as Error).message.split('\n')[0]}`);
    await shot('ECHEC').catch(() => undefined);
  }
  await ctx.close();
  console.log(`${profil.id} : ${erreurs.length ? erreurs.length + ' problème(s)' : 'aucun problème'} — captures dans ${dossier}/`);
  return erreurs.map((e) => `${profil.id} ${e}`);
}

async function main(): Promise<void> {
  const ok = await fetch(URL).then((r) => r.ok, () => false);
  if (!ok) throw new Error(`Le jeu ne répond pas sur ${URL} : lance d'abord « npm run dev ».`);
  mkdirSync(OUT, { recursive: true });
  const navigateur = await chromium.launch({ args: ['--use-angle=d3d11'] });
  const seul = process.argv.find((a) => a.startsWith('--seul='))?.slice(7);
  const profils = [PC, TEL].filter((p) => !seul || seul === p.id);
  const res = await Promise.all(profils.map((p) => profilTest(navigateur, p)));
  await navigateur.close();
  const erreurs = res.flat();
  if (erreurs.length) {
    console.log('\nProblèmes :\n' + erreurs.join('\n'));
    process.exitCode = 1;
  } else console.log('\nAccueil et cinématiques vérifiés : PC et téléphone.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
