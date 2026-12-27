// Captures d'écran de chaque écran important du jeu, dans les tailles de téléphone, de tablette et de PC,
// avec des contrôles automatiques (erreurs de console, boutons trop petits, textes trop petits ou coupés,
// éléments hors de l'écran ou sur le joystick, défilement de la page, encoche).
//
// Usage : `npm run shots`
//   -- --profil=se-h,pc      seulement ces tailles (voir PROFILS)
//   -- --ecran=boutique      seulement les écrans dont le nom contient ce mot
//   -- --strict              code de sortie 1 s'il reste des problèmes
// Le script lance lui-même le jeu sur un port à part (5188). Pour utiliser un jeu déjà lancé : URL=http://localhost:5173/ npm run shots
// Le navigateur de test est neuf à chaque fois : ta vraie partie (dans ton navigateur) n'est jamais touchée.
// Résultat : test-results/shots/<taille>/<numéro>-<écran>.png et test-results/shots/rapport.md (la liste des problèmes).
import { chromium, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const OUT = 'test-results/shots';

interface Profil {
  id: string;
  nom: string;
  w: number;
  h: number;
  dpr: number;
  tactile: boolean;
  /** Marge de l'encoche (en pixels) à gauche et à droite. */
  encoche: number;
  /** Informatif : un téléphone dans un navigateur avec ses barres (pas dans les règles de contrôle strictes). */
  info?: boolean;
}

const PROFILS: Profil[] = [
  { id: 'se-h', nom: 'iPhone SE horizontal', w: 667, h: 375, dpr: 2, tactile: true, encoche: 0 },
  { id: 'iphone-h', nom: 'iPhone horizontal', w: 852, h: 393, dpr: 3, tactile: true, encoche: 0 },
  { id: 'iphone-h-encoche', nom: 'iPhone horizontal avec encoche', w: 852, h: 393, dpr: 3, tactile: true, encoche: 47 },
  { id: 'android-h', nom: 'Android horizontal', w: 915, h: 412, dpr: 2.625, tactile: true, encoche: 0 },
  { id: 'android-h-encoche', nom: 'Android horizontal avec encoche', w: 915, h: 412, dpr: 2.625, tactile: true, encoche: 47 },
  { id: 'tel-v', nom: 'Téléphone vertical', w: 393, h: 852, dpr: 3, tactile: true, encoche: 0 },
  { id: 'tablette', nom: 'Tablette', w: 1024, h: 768, dpr: 2, tactile: true, encoche: 0 },
  { id: 'pc', nom: 'PC', w: 1920, h: 1080, dpr: 1, tactile: false, encoche: 0 },
  { id: 'safari-barres', nom: 'iPhone dans Safari (barres visibles, informatif)', w: 874, h: 290, dpr: 3, tactile: true, encoche: 0, info: true },
];

const args = process.argv.slice(2);
const opt = (nom: string) => args.find((a) => a.startsWith(`--${nom}=`))?.slice(nom.length + 3);
const filtreProfils = opt('profil')?.split(',');
const filtreEcran = opt('ecran');
const strict = args.includes('--strict');

// ---------- Le jeu : lancé ici si besoin ----------

async function repond(url: string): Promise<boolean> {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(2500) })).ok;
  } catch {
    return false;
  }
}

let serveur: ChildProcess | null = null;
async function lancerJeu(): Promise<string> {
  // par défaut : un jeu à part (port 5188), pour que rien d'autre (un `npm run dev` qui redémarre) ne dérange les captures
  const demande = process.env.URL;
  if (demande) return demande;
  const port = 5188;
  const url = `http://localhost:${port}/`;
  serveur = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort', '--bypass-lock'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    if (await repond(url)) return url;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Le jeu ne démarre pas (essaie `npm run dev` à la main).');
}

// ---------- Contrôles, exécutés dans la page ----------

interface Probleme {
  type: string;
  detail: string;
}

interface Contexte {
  encoche: number;
  jeu: boolean;
}

/** Tout est écrit pour tourner dans le navigateur : pas d'import. */
function auditer(ctx: Contexte): Probleme[] {
  const problemes: Probleme[] = [];
  const ui = document.getElementById('ui');
  if (!ui) return [{ type: 'erreur', detail: '#ui introuvable' }];
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const zoom = parseFloat(getComputedStyle(ui).zoom) || 1;
  const nom = (e: Element): string => {
    const t = e.getAttribute('data-testid');
    const txt = (e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 28);
    const cls = typeof (e as HTMLElement).className === 'string' ? (e as HTMLElement).className.split(' ').filter(Boolean).slice(0, 2).join('.') : '';
    return `${e.tagName.toLowerCase()}${t ? `[${t}]` : cls ? `.${cls}` : ''}${txt ? ` « ${txt} »` : ''}`;
  };
  const visible = (e: Element): boolean => {
    const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) < 0.05) return false;
    }
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  /** Caché derrière un autre élément (menu du jeu sous un volet ouvert, par exemple) : on ne le contrôle pas. */
  const couvert = (e: Element, x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x > vw || y > vh) return false;
    const haut = document.elementFromPoint(x, y);
    return !!haut && haut !== e && !e.contains(haut) && !haut.contains(e);
  };
  const clipped = (e: Element, axe: 'x' | 'y'): boolean => {
    for (let p = e.parentElement; p && p !== ui; p = p.parentElement) {
      const s = getComputedStyle(p);
      const o = axe === 'x' ? s.overflowX : s.overflowY;
      if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return true;
    }
    return false;
  };
  const cliquables = [...ui.querySelectorAll('button, a[href], input, select, textarea, [role=button], [role=tab], summary')].filter(
    (e) => {
      if (!visible(e) || getComputedStyle(e).pointerEvents === 'none' || e.closest('.ripple-box')) return false;
      const r = e.getBoundingClientRect();
      return !couvert(e, r.left + r.width / 2, r.top + r.height / 2);
    },
  );

  // Sur téléphone (500 px de haut au plus), l'interface est réduite de 20 % à la demande du créateur : les seuils le sont aussi.
  const reduit = vh <= 500 ? 0.8 : 1;
  // 1. boutons trop petits au toucher (moins de 44 px, tels qu'on les voit à l'écran) ; une case à cocher se touche par son étiquette
  for (const e of cliquables) {
    const r = (e.closest('label') ?? e).getBoundingClientRect();
    if (r.width < 43.5 * reduit || r.height < 43.5 * reduit) problemes.push({ type: 'bouton-petit', detail: `${nom(e)} : ${Math.round(r.width)}×${Math.round(r.height)} px` });
  }

  // 2. textes trop petits (moins de 12 px à l'écran) ; 3. textes coupés
  const vus = new Set<Element>();
  const marche = document.createTreeWalker(ui, NodeFilter.SHOW_TEXT);
  for (let n = marche.nextNode(); n; n = marche.nextNode()) {
    const parent = n.parentElement;
    if (!parent || vus.has(parent) || !(n.textContent ?? '').trim()) continue;
    if (!visible(parent)) continue;
    {
      const r0 = parent.getBoundingClientRect();
      if (couvert(parent, r0.left + r0.width / 2, r0.top + r0.height / 2)) continue;
    }
    vus.add(parent);
    const px = parseFloat(getComputedStyle(parent).fontSize) * zoom;
    // taille 0 : le texte est volontairement caché (menu en icônes seules)
    if (px > 0 && px < 11.95 * reduit) problemes.push({ type: 'texte-petit', detail: `${nom(parent)} : ${px.toFixed(1)} px` });

    // le texte dépasse de la boîte qui le coupe
    const pr = document.createRange();
    pr.selectNodeContents(parent);
    const tr = pr.getBoundingClientRect();
    for (let a: Element | null = parent; a && a !== ui; a = a.parentElement) {
      const s = getComputedStyle(a);
      // une description volontairement raccourcie (2 lignes) n'est pas un défaut
      const clamp = (s as unknown as { webkitLineClamp?: string }).webkitLineClamp;
      if (clamp && clamp !== 'none') break;
      const coupe = (o: string) => o === 'hidden' || o === 'clip';
      if (coupe(s.overflowX) || coupe(s.overflowY)) {
        const ar = a.getBoundingClientRect();
        const dehorsX = coupe(s.overflowX) && (tr.right > ar.right + 1.5 || tr.left < ar.left - 1.5);
        const dehorsY = coupe(s.overflowY) && (tr.bottom > ar.bottom + 1.5 || tr.top < ar.top - 1.5);
        if ((dehorsX || dehorsY) && a.getBoundingClientRect().width > 0 && !a.classList.contains('ripple-box')) {
          problemes.push({ type: 'texte-coupe', detail: `${nom(parent)} coupé par ${nom(a)}` });
          break;
        }
      }
      if (s.textOverflow === 'ellipsis' && a.scrollWidth > a.clientWidth + 1) {
        problemes.push({ type: 'texte-coupe', detail: `${nom(a)} : « … » (texte trop long)` });
        break;
      }
    }

    // 5. dans la marge de l'encoche
    if (ctx.encoche > 0 && tr.width > 0 && (tr.left < ctx.encoche - 1 || tr.right > vw - ctx.encoche + 1)) {
      problemes.push({ type: 'encoche', detail: `texte ${nom(parent)} dans la marge de l'encoche (${Math.round(tr.left)}→${Math.round(tr.right)})` });
    }
  }

  // 4. éléments qui sortent de l'écran (bords du téléphone) ; encoche
  for (const e of cliquables) {
    const r = e.getBoundingClientRect();
    const dehorsX = (r.right > vw + 1 || r.left < -1) && !clipped(e, 'x');
    const dehorsY = (r.bottom > vh + 1 || r.top < -1) && !clipped(e, 'y');
    if (dehorsX || dehorsY) problemes.push({ type: 'hors-ecran', detail: `${nom(e)} sort de l'écran (${Math.round(r.left)},${Math.round(r.top)} → ${Math.round(r.right)},${Math.round(r.bottom)} pour ${vw}×${vh})` });
    if (ctx.encoche > 0 && (r.left < ctx.encoche - 1 || r.right > vw - ctx.encoche + 1) && r.width < vw * 0.9) {
      problemes.push({ type: 'encoche', detail: `${nom(e)} dans la marge de l'encoche (${Math.round(r.left)}→${Math.round(r.right)})` });
    }
  }

  // 6. sur le joystick : à l'écran de jeu, la moitié gauche (en bas) sert à déplacer le patron
  if (ctx.jeu) {
    const zone = { l: 0, t: vh * 0.4, r: vw * 0.5, b: vh };
    for (const e of cliquables) {
      if (e.closest('.popup')) continue; // une fenêtre au milieu de l'écran bloque tout le reste : le joystick ne sert pas
      const r = e.getBoundingClientRect();
      if (r.left < zone.r && r.right > zone.l && r.top < zone.b && r.bottom > zone.t) problemes.push({ type: 'joystick', detail: `${nom(e)} est sur la zone du joystick (moitié gauche, en bas)` });
    }
  }

  // 7. boutons qui se superposent
  for (let i = 0; i < cliquables.length; i++) {
    for (let j = i + 1; j < cliquables.length; j++) {
      const a = cliquables[i]!;
      const b = cliquables[j]!;
      if (a.contains(b) || b.contains(a)) continue;
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w > 4 && h > 4 && w * h > 40) problemes.push({ type: 'superposition', detail: `${nom(a)} et ${nom(b)} se superposent (${Math.round(w)}×${Math.round(h)} px)` });
    }
  }

  // 8. défilement : de la page, et de gauche à droite dans un menu
  const de = document.documentElement;
  if (de.scrollWidth > vw + 1 || de.scrollHeight > vh + 1 || document.body.scrollWidth > vw + 1 || document.body.scrollHeight > vh + 1) {
    problemes.push({ type: 'defilement-page', detail: `la page défile (${de.scrollWidth}×${de.scrollHeight} pour ${vw}×${vh})` });
  }
  for (const e of ui.querySelectorAll('*')) {
    if (e.closest('.ripple-box') || !visible(e)) continue;
    const s = getComputedStyle(e);
    if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && e.scrollWidth > e.clientWidth + 2) {
      problemes.push({ type: 'defilement-horizontal', detail: `${nom(e)} défile de gauche à droite (${e.scrollWidth} > ${e.clientWidth})` });
    }
  }
  return problemes;
}

// ---------- Mise en place des écrans (dans la page, avec le jeu en mode développement) ----------

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const session = () => (window as unknown as { __session: Any }).__session;

/** Arrive dans le lieu n (1 à 5) avec des jeux, des employés et des clients. */
async function installerLieu(page: Page, n: number, scene = false): Promise<void> {
  await page.evaluate(
    async ([num, avecScene]) => {
      const P = await import('/src/sim/progression.ts' as string);
      const G = await import('/src/sim/game.ts' as string);
      const Grid = await import('/src/sim/grid.ts' as string);
      const s = (window as unknown as { __session: Any }).__session;
      const c = s.content;
      s.speed = 0;
      s.popup.set(null);
      s.panel.set('none');
      const v = Object.values(c.venues as Record<string, Any>).find((q) => q.numero === num)!;
      s.replaceState(num === 1 ? s.state : P.arriverDirectement(s.state, c, v.id));
      const st = s.state;
      st.tuto = null; // le tutoriel a ses propres écrans (tuto-…)
      st.money = 1e9;
      const z = v.zones.find((q: Any) => q.prix === 0);
      const ici = Object.values(c.equipment as Record<string, Any>).filter((d) => d.lieux.includes(v.id));
      const poser = (defId: string, x: number, y: number) => {
        const spot = Grid.findPlacement(c, G.roomOf(st, c), st.equipment, defId, [x, y], 0);
        if (spot) G.buy(st, c, spot);
        return !!spot;
      };
      if (avecScene) {
        const def = ici.find((d) => d.scene);
        if (def) poser(def.id, (z.x + z.largeur / 2) * 2, z.y * 2);
      }
      const machine = ici.find((d) => d.categorie === 'machine');
      const table = ici.find((d) => d.categorie === 'table');
      for (let i = 0; i < 6 && machine; i++) poser(machine.id, z.x * 2, (z.y + z.hauteur - 1) * 2);
      for (let i = 0; i < 2 && table; i++) poser(table.id, (z.x + z.largeur / 2) * 2, (z.y + z.hauteur / 2) * 2);
      G.hire(st, c, 'croupier');
      G.hire(st, c, 'caissier');
      for (let i = 0; i < 12; i++) G.spawnClient(st, c, [], '*');
      G.advance(st, c, 30);
      st.money = num === 1 ? 4000 : 1e9;
      s.emit([{ type: 'layout' }]);
    },
    [n, scene] as const,
  );
  await page.waitForTimeout(1500);
}

const ferme = (page: Page) =>
  page.evaluate(() => {
    const s = session();
    s.popup.set(null);
    s.panel.set('none');
    s.closeBuild?.();
    // page d'accueil, cinématique ou message d'arrivée restés ouverts : retour au jeu
    if (s.ecran.get() !== 'jeu') {
      s.cineEnCours = null;
      s.cinePause.set(false);
      s.ecran.set('jeu');
    }
    s.finArrivee?.();
  });

interface Ecran {
  id: string;
  /** Écran de jeu (rien d'ouvert) : on contrôle aussi le joystick. */
  jeu?: boolean;
  /** Fenêtre du milieu de l'écran voulue (on ne la ferme pas). */
  popup?: boolean;
  /** Réservé au téléphone vertical, ou jamais au téléphone vertical. */
  vertical?: 'seul' | 'jamais';
  go: (page: Page) => Promise<void>;
}

const ouvrir = (page: Page, panel: string) => page.evaluate((p) => session().panel.set(p), panel);

/** Un paquet à ouvrir, deux cartes déjà possédées, et le menu Cartes ouvert. */
const ouvrirPaquet = (page: Page) =>
  page.evaluate(() => {
    const s = session();
    const ids = Object.keys(s.content.cartes);
    s.state.offreCartes = [ids[3], ids[40], ids[80]];
    s.state.cartes = [ids[10], ids[50]];
    s.emit([{ type: 'layout' }]);
    s.panel.set('cartes');
  });

/** Le menu Déménager, avec trois traits de patron à choisir. */
const ouvrirDemenagement = (page: Page) =>
  page.evaluate(() => {
    const s = session();
    s.state.meta.offreTraits = Object.keys(s.content.traits).slice(0, 3);
    s.state.meta.reputation = 7;
    s.openMove();
  });


/** Nouvelle partie, tutoriel amené à l'étape demandée (les achats des étapes d'avant sont faits), quelques secondes de jeu. */
const etapeTutoriel = (page: Page, etape: string, secondes = 4) =>
  page.evaluate(
    async ([id, sec]) => {
      const G = await import('/src/sim/game.ts' as string);
      const Grid = await import('/src/sim/grid.ts' as string);
      const T = await import('/src/sim/types.ts' as string);
      const s = session();
      s.resetGame();
      s.speed = 0;
      const st = s.state;
      const c = s.content;
      const k = c.tutoriel;
      const n = T.ETAPES_TUTO.indexOf(id);
      const avant = (q: string) => T.ETAPES_TUTO.indexOf(q) < n;
      const poser = (defId: string, [x, y]: [number, number]) => {
        const spot = Grid.findPlacement(c, G.roomOf(st, c), st.equipment, defId, [x, y], 0);
        if (spot) G.buy(st, c, spot);
      };
      if (avant('marcher')) st.player = { x: k.pointMarche[0], y: k.pointMarche[1] };
      if (avant('table')) poser(k.table, k.passer.table);
      if (avant('boissons')) poser(k.boissons, k.passer.boissons);
      if (avant('embaucher')) G.hire(st, c, k.dealer);
      if (avant('machine')) poser(k.machine, [2, 8]);
      st.tuto = { ...st.tuto, etape: n, depart: st.stats.totalEarned, t: 0 };
      if (avant('dealer')) for (let i = 0; i < 4; i++) G.spawnClient(st, c, [], '*');
      G.advance(st, c, sec);
      s.emit([{ type: 'layout' }]);
      s.notify();
    },
    [etape, secondes] as const,
  );

const ECRANS: Ecran[] = [
  { id: 'tourne-ton-telephone', vertical: 'seul', go: async () => undefined },
  {
    id: 'accueil',
    jeu: true,
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(() => {
        const s = session();
        s.speed = 1;
        s.state.money = 120;
      });
      await page.waitForTimeout(2500);
      await page.evaluate(() => (session().speed = 0));
    },
  },
  {
    id: 'tuto-boutique',
    vertical: 'jamais',
    go: async (page) => {
      await etapeTutoriel(page, 'table');
      await ouvrir(page, 'boutique');
      await page.waitForTimeout(800);
    },
  },
  {
    id: 'tuto-tricheur',
    jeu: true,
    vertical: 'jamais',
    go: async (page) => {
      await etapeTutoriel(page, 'tricheur', 20);
      await page.waitForTimeout(1500);
      await page.waitForTimeout(1500); // la première réplique a le temps de s'écrire
      await page.waitForTimeout(400);
    },
  },
  {
    id: 'tuto-clients',
    vertical: 'jamais',
    go: async (page) => {
      await etapeTutoriel(page, 'client-rare', 3);
      await ouvrir(page, 'clients');
      await page.waitForTimeout(1200);
    },
  },
  {
    id: 'tuto-passer',
    jeu: true,
    vertical: 'jamais',
    go: async (page) => {
      await etapeTutoriel(page, 'machine', 3);
      await page.waitForTimeout(500);
      await page.click('[data-testid=tuto-passer]', { force: true });
      await page.waitForTimeout(300);
    },
  },
  {
    id: 'page-accueil',
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(() => session().ouvrirAccueil());
      await page.waitForTimeout(1800);
    },
  },
  {
    id: 'page-accueil-options',
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(() => session().ouvrirAccueil());
      await page.waitForTimeout(800);
      await page.click('[data-testid=accueil-options]', { force: true });
      await page.waitForTimeout(400);
    },
  },
  {
    id: 'page-accueil-confirmation',
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(() => {
        session().aSauvegarde = true;
        session().ouvrirAccueil();
      });
      await page.waitForTimeout(800);
      await page.click('[data-testid=accueil-nouvelle]', { force: true });
    },
  },
  {
    id: 'cinematique',
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(() => session().lancerCine('bar-fetes', true));
      await page.waitForTimeout(9000);
    },
  },
  {
    id: 'cinematique-passer',
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(() => session().lancerCine('cave-bar', true));
      await page.waitForTimeout(2500);
      await page.click('[data-testid=cine-passer]', { force: true });
      await page.waitForTimeout(300);
    },
  },
  {
    id: 'arrivee-parrain',
    jeu: true,
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(() => {
        const s = session();
        s.state.tuto = null;
        s.state.meta.histoire.arrivee = 'bar-fetes';
        s.notify();
      });
      await page.waitForTimeout(7000);
    },
  },
  ...[1, 2, 3, 4, 5].map(
    (n): Ecran => ({
      id: `lieu-${n}`,
      jeu: true,
      vertical: 'jamais',
      go: (page) => installerLieu(page, n),
    }),
  ),
  {
    id: 'boutique-tables',
    vertical: 'jamais',
    go: async (page) => {
      await installerLieu(page, 3);
      await ouvrir(page, 'boutique');
      await page.waitForTimeout(400);
      await page.click('[data-testid=onglet-table]', { force: true });
    },
  },
  {
    id: 'boutique-machines',
    vertical: 'jamais',
    go: async (page) => {
      await ouvrir(page, 'boutique');
      await page.waitForTimeout(300);
      await page.click('[data-testid=onglet-machine]', { force: true });
    },
  },
  {
    id: 'boutique-deco',
    vertical: 'jamais',
    go: async (page) => {
      await ouvrir(page, 'boutique');
      await page.waitForTimeout(300);
      await page.click('[data-testid=onglet-deco]', { force: true });
    },
  },
  {
    id: 'boutique-magasin',
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(() => {
        const s = session();
        s.state.meta.gemmes = 70;
        s.state.meta.quetes['tricheurs-10'] = 'finie';
        s.state.boosts.temps = 215;
        s.state.boosts.vitesse = 10;
        s.state.boosts.equipements = 640;
      });
      await ouvrir(page, 'magasin');
    },
  },
  {
    id: 'boutique-magasin-quetes',
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(() => {
        const s = session();
        s.state.meta.gemmes = 12;
      });
      await ouvrir(page, 'magasin');
      await page.waitForTimeout(200);
      await page.evaluate(() => {
        for (const e of document.querySelectorAll('.panel-body')) e.scrollTop = 99999;
      });
    },
  },
  {
    id: 'pub-essai',
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(() => {
        session().state.meta.pubs = { total: 0, derniere: 0 };
        session().state.meta.gemmes = 0;
      });
      await ouvrir(page, 'magasin');
      await page.waitForTimeout(200);
      await page.click('[data-testid=regarder-pub]', { force: true });
      await page.waitForTimeout(700);
    },
  },
  {
    id: 'employes',
    vertical: 'jamais',
    go: async (page) => {
      await installerLieu(page, 4);
      await ouvrir(page, 'employes');
    },
  },
  {
    id: 'cartes-paquet',
    vertical: 'jamais',
    go: ouvrirPaquet,
  },
  {
    id: 'cartes-choix',
    vertical: 'jamais',
    go: async (page) => {
      await ouvrirPaquet(page);
      await page.waitForTimeout(500);
      await page.click('[data-testid=ouvrir-paquet]', { force: true });
      await page.waitForTimeout(1900);
    },
  },
  {
    id: 'cartes-collection',
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(() => {
        const s = session();
        const ids = Object.keys(s.content.cartes);
        s.state.offreCartes = null;
        s.state.cartes = [1, 20, 38, 55, 70, 90, 100, 115].map((i) => ids[i]);
        s.emit([{ type: 'layout' }]);
        s.panel.set('none');
        s.panel.set('cartes');
      });
    },
  },
  {
    id: 'clients',
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(() => {
        const s = session();
        const ids = Object.keys(s.content.npcs);
        for (const id of ids.filter((_, i) => i % 3 === 0)) s.state.seen[id] = 2 + (id.length % 4);
        s.emit([{ type: 'layout' }]);
        s.panel.set('clients');
      });
    },
  },
  {
    id: 'spectacle-menu',
    vertical: 'jamais',
    go: async (page) => {
      await installerLieu(page, 3, true);
      await ouvrir(page, 'scene');
    },
  },
  {
    id: 'spectacle-en-cours',
    jeu: true,
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(async () => {
        const s = session();
        const id = Object.keys(s.content.scene.spectacles)[0]!;
        s.panel.set('none');
        s.state.repos.spectacle = 0;
        delete s.state.patronCourse;
        delete s.state.patronJackpot;
        s.state.patronKO = false;
        s.lancerSpectacle(id);
        s.speed = 1;
      });
      await page.waitForFunction(() => (session().state.scene?.t ?? 99) >= 7, undefined, { timeout: 30000 }).catch(() => undefined);
      await page.evaluate(() => {
        session().popup.set(null);
        session().speed = 0;
      });
    },
  },
  {
    id: 'mariage-menu',
    vertical: 'jamais',
    go: async (page) => {
      await installerLieu(page, 5);
      const ok = await page.evaluate(async () => {
        const G = await import('/src/sim/game.ts' as string);
        const Grid = await import('/src/sim/grid.ts' as string);
        const S = await import('/src/sim/scene.ts' as string);
        const s = session();
        const st = s.state;
        const c = s.content;
        const z = c.venues[st.venueId].zones.find((q: Any) => q.prix === 0);
        if (!S.zoneMariageOf(st, c)) {
          const spot = Grid.findPlacement(c, G.roomOf(st, c), st.equipment, 'zone-mariage', [(z.x + z.largeur / 2) * 2, (z.y + z.hauteur / 2) * 2 + 4], 0);
          if (!spot || !G.buy(st, c, spot).ok) return false;
        }
        for (let i = 0; i < 10; i++) G.spawnClient(st, c, [], '*');
        G.advance(st, c, 15);
        st.repos.mariage = 0;
        s.emit([{ type: 'layout' }]);
        s.panel.set('scene');
        return true;
      });
      if (!ok) throw new Error('zone de mariage impossible à poser');
      await page.waitForTimeout(400);
    },
  },
  {
    id: 'mariage-ceremonie',
    jeu: true,
    vertical: 'jamais',
    go: async (page) => {
      await page.evaluate(() => {
        const s = session();
        delete s.state.patronCourse;
        delete s.state.patronJackpot;
        s.state.patronKO = false;
        s.lancerMariage();
        s.speed = 1;
      });
      await page.waitForFunction(() => {
        const sc = session().state.scene;
        return sc && sc.etape === 'ceremonie' && sc.dit >= 2;
      }, undefined, { timeout: 60000 }).catch(() => undefined);
      await page.evaluate(() => {
        session().popup.set(null);
        session().speed = 0;
      });
    },
  },
  {
    id: 'demenager',
    vertical: 'jamais',
    go: async (page) => {
      await installerLieu(page, 2);
      await ouvrirDemenagement(page);
    },
  },
  {
    id: 'demenager-reputation',
    vertical: 'jamais',
    go: async (page) => {
      await ouvrirDemenagement(page);
      await page.waitForTimeout(400);
      await page.click('[data-testid=onglet-reputation]', { force: true });
    },
  },
  {
    id: 'amenager',
    jeu: true,
    vertical: 'jamais',
    go: async (page) => {
      await ferme(page);
      await installerLieu(page, 1);
      await page.evaluate(() => session().openBuild());
    },
  },
  {
    id: 'options',
    vertical: 'jamais',
    go: async (page) => {
      await ferme(page);
      await ouvrir(page, 'options');
    },
  },
];

// ---------- Déroulement ----------

interface Resultat {
  profil: Profil;
  ecran: string;
  fichier: string;
  problemes: Probleme[];
}

async function main(): Promise<void> {
  const url = await lancerJeu();
  const profils = PROFILS.filter((p) => !filtreProfils || filtreProfils.includes(p.id));
  if (!profils.length) throw new Error(`Aucune taille « ${filtreProfils?.join(',')} » (choix : ${PROFILS.map((p) => p.id).join(', ')})`);
  mkdirSync(OUT, { recursive: true });
  const navigateur = await chromium.launch({ args: ['--use-angle=d3d11'] });
  const resultats: Resultat[] = [];

  for (const profil of profils) {
    const dossier = `${OUT}/${profil.id}`;
    // seules les captures des tailles rejouées sont remplacées
    rmSync(dossier, { recursive: true, force: true });
    mkdirSync(dossier, { recursive: true });
    const ctx = await navigateur.newContext({
      viewport: { width: profil.w, height: profil.h },
      deviceScaleFactor: profil.dpr,
      hasTouch: profil.tactile,
      isMobile: profil.tactile,
    });
    // la même marge d'encoche que sur un iPhone (Chromium ne sait pas la simuler : on remplace les variables du jeu)
    await ctx.addInitScript(
      ([enc]) => {
        // raccourci utilisé par les mises en place d'écran (elles tournent dans la page)
        (window as unknown as { session: () => unknown }).session = () => (window as unknown as { __session: unknown }).__session;
        document.addEventListener('DOMContentLoaded', () => {
          const st = document.createElement('style');
          st.textContent = `
            [data-testid=btn-test] { display: none !important; }
            :root { --safe-l: ${enc}px !important; --safe-r: ${enc}px !important; }
            #ui { --safe-l: calc(${enc}px / var(--z, 1)) !important; --safe-r: calc(${enc}px / var(--z, 1)) !important; }`;
          document.head.appendChild(st);
        });
      },
      [profil.encoche] as const,
    );
    const page = await ctx.newPage();
    let courant = 'chargement';
    const erreursConsole: Record<string, Probleme[]> = {};
    const noter = (detail: string) => (erreursConsole[courant] ??= []).push({ type: 'console', detail });
    page.on('console', (m) => {
      // bruits du navigateur de test sans écran graphique (pas des défauts du jeu)
      if (/GL Driver Message|GPU stall|CONTEXT_LOST_WEBGL|WebGL Context (lost|restored)/.test(m.text())) return;
      if (m.type() === 'error' || m.type() === 'warning') noter(`[${m.type()}] ${m.text().slice(0, 200)}`);
    });
    page.on('pageerror', (e) => noter(`[exception] ${e.message}`));

    await page.goto(url);
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${url}?accueil=non`);
    await page.waitForSelector('[data-testid=money]', { timeout: 30000 });
    await page.evaluate(() => (session().speed = 0));

    let numero = 0;
    for (const ecran of ECRANS) {
      if (ecran.vertical === 'seul' && profil.w >= profil.h) continue;
      if (ecran.vertical === 'jamais' && profil.w < profil.h && profil.tactile) continue;
      if (filtreEcran && !ecran.id.includes(filtreEcran)) {
        // on rejoue quand même la mise en place des écrans qui préparent les suivants ? non : chacun se prépare seul
        continue;
      }
      numero++;
      courant = ecran.id;
      let problemes: Probleme[] = [];
      try {
        await ecran.go(page);
        await page.waitForTimeout(700);
        if (!ecran.popup) await page.evaluate(() => session().popup.set(null));
        await page.waitForTimeout(150);
        problemes = await page.evaluate(auditer, { encoche: profil.encoche, jeu: !!ecran.jeu });
      } catch (e) {
        problemes.push({ type: 'test', detail: `écran impossible à préparer : ${(e as Error).message.split('\n')[0]}` });
      }
      const fichier = `${dossier}/${String(numero).padStart(2, '0')}-${ecran.id}.png`;
      await page.screenshot({ path: fichier });
      problemes.push(...(erreursConsole[ecran.id] ?? []));
      resultats.push({ profil, ecran: ecran.id, fichier, problemes });
      if (ecran.id !== 'tourne-ton-telephone') await ferme(page).catch(() => undefined);
    }
    await ctx.close();
  }
  await navigateur.close();
  serveur?.kill();

  // ---------- Rapport ----------
  const lignes: string[] = ['# Rapport des captures', ''];
  const parType = new Map<string, number>();
  const tableau: string[] = ['| Taille | Écrans | Problèmes |', '|---|---|---|'];
  let total = 0;
  const detail: string[] = [];
  for (const profil of profils) {
    const rs = resultats.filter((r) => r.profil === profil);
    let n = 0;
    const bloc: string[] = [`## ${profil.nom} (${profil.w}×${profil.h}${profil.encoche ? `, encoche ${profil.encoche} px` : ''})${profil.info ? ' — informatif' : ''}`, ''];
    for (const r of rs) {
      // les mêmes problèmes sont regroupés : « bouton … (×3) »
      const comptes = new Map<string, number>();
      for (const p of r.problemes) comptes.set(`${p.type}|${p.detail}`, (comptes.get(`${p.type}|${p.detail}`) ?? 0) + 1);
      if (!comptes.size) continue;
      bloc.push(`### ${r.ecran}  (${r.fichier})`);
      for (const [k, nb] of comptes) {
        const [type, ...reste] = k.split('|');
        bloc.push(`- **${type}** ${reste.join('|')}${nb > 1 ? ` (×${nb})` : ''}`);
        n++;
        if (!profil.info) parType.set(type!, (parType.get(type!) ?? 0) + 1);
      }
      bloc.push('');
    }
    if (n) detail.push(...bloc);
    tableau.push(`| ${profil.nom}${profil.info ? ' (informatif)' : ''} | ${rs.length} | ${n} |`);
    if (!profil.info) total += n;
  }
  lignes.push(...tableau, '', `**Total (hors informatif) : ${total} problèmes.**`, '');
  if (parType.size) lignes.push('Par type : ' + [...parType].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(' · '), '');
  lignes.push(...(detail.length ? detail : ['Aucun problème trouvé.']));
  writeFileSync(`${OUT}/rapport.md`, lignes.join('\n'));
  writeFileSync(`${OUT}/rapport.json`, JSON.stringify(resultats.map((r) => ({ taille: r.profil.id, ecran: r.ecran, fichier: r.fichier, problemes: r.problemes })), null, 1));

  console.log(lignes.slice(0, 4 + tableau.length).join('\n'));
  if (parType.size) console.log('Par type : ' + [...parType].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(' · '));
  console.log(`\nCaptures : ${OUT}/<taille>/   Liste détaillée : ${OUT}/rapport.md`);
  if (strict && total > 0) process.exitCode = 1;
}

main().catch((e) => {
  serveur?.kill();
  console.error(e);
  process.exit(1);
});
