// Tutoriel de la cave : la boîte de dialogue de Don Pépino (en bas de l'écran, avec son portrait), les flèches animées
// qui montrent quoi toucher ou où aller, et l'ombre légère sur le reste de l'écran quand une action précise est attendue.
// Toute la logique (étapes, conditions, événements forcés) est dans src/sim/tutoriel.ts.
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import type { Session } from '../app/session.ts';
import { vueTuto } from '../sim/tutoriel.ts';
import type { EtapeTuto } from '../sim/types.ts';
import { useStore } from './hooks.ts';

const BASE = import.meta.env.BASE_URL;
/** Lettres écrites par seconde. */
const VITESSE_TEXTE = 120;
/** Temps de lecture d'une réplique écrite, avant la suivante : tant de secondes, plus tant par lettre. */
const PAUSE_BASE = 1.2;
const PAUSE_PAR_LETTRE = 0.03;
/** Le bouton « Fermer » du menu ouvert (volet ou plein écran). */
const FERMER = '[aria-label=Fermer]';

const tactile = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Ce qu'il faut toucher dans les menus pour faire l'étape, selon ce qui est ouvert (sélecteurs CSS). */
function ciblesMenus(session: Session, id: EtapeTuto): string[] {
  const c = session.content;
  const k = c.tutoriel!;
  const panel = session.panel.get();
  const b = session.build.get();
  const sel = (testid: string) => `[data-testid=${testid}]`;
  const existe = (q: string) => !!document.querySelector(q);
  // un menu est ouvert alors qu'il faut agir ailleurs : on montre comment le fermer
  const ailleurs = (ok: boolean) => (!ok && panel !== 'none' ? [FERMER] : null);
  const enAmenagement = () => (b.mode === 'place' ? [sel('btn-annuler')] : b.mode === 'select' ? [sel('btn-fin-amenager')] : null);
  // acheter un objet : Boutique → bon onglet → bouton d'achat → Poser
  const acheter = (defId: string, onglet: string, enPlus: string[] = []): string[] => {
    if (b.mode === 'place') return [sel(b.defId === defId ? 'btn-poser' : 'btn-annuler')];
    if (b.mode === 'select') return [sel('btn-fin-amenager')];
    if (panel === 'boutique') return existe(sel(`buy-${defId}`)) ? [sel(`buy-${defId}`), ...enPlus] : [sel(`onglet-${onglet}`)];
    return ailleurs(false) ?? [sel('btn-boutique')];
  };
  switch (id) {
    case 'table':
      return acheter(k.table, 'table');
    case 'boissons':
      return acheter(k.boissons, 'deco');
    case 'machine':
      return acheter(k.machine, 'machine', [sel(`jackpot-${k.machine}`)]);
    case 'embaucher':
      if (panel === 'employes') return [sel(`hire-${k.dealer}`)];
      return enAmenagement() ?? ailleurs(false) ?? [sel('btn-employes')];
    case 'client-rare': {
      const cl = session.state.clients.find((q) => q.id === session.state.tuto?.cible);
      if (panel === 'clients') return [...(cl ? [sel(`npc-${cl.npcId}`)] : []), sel('fermer-clients')];
      return enAmenagement() ?? ailleurs(false) ?? [sel('btn-clients')];
    }
    case 'cartes':
      if (panel === 'cartes') return existe('.card-offer.reveal') ? ['.card-offer.reveal'] : existe(sel('ouvrir-paquet')) ? [sel('ouvrir-paquet')] : [];
      return enAmenagement() ?? ailleurs(false) ?? [existe(sel('carte-a-choisir')) ? sel('carte-a-choisir') : sel('btn-cartes')];
    case 'etoiles':
      return enAmenagement() ?? ailleurs(false) ?? [sel('etoiles')];
    case 'bricoleur':
      if (panel === 'employes') return [sel(`hire-${k.bricoleur}`), FERMER];
      return enAmenagement() ?? ailleurs(false) ?? [sel('btn-employes')];
    case 'demenager':
      if (panel === 'demenager') return [sel('fermer-demenager')];
      return enAmenagement() ?? ailleurs(false) ?? [sel('btn-demenager')];
    default:
      // étapes dans la salle (marcher, distribuer, chasser le tricheur…) : d'abord revenir au jeu
      return enAmenagement() ?? ailleurs(false) ?? [];
  }
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Point de la salle (rond) ou élément des menus (rectangle). */
  rond: boolean;
}

/** Sens de la flèche : vers le bas (cible en dessous), vers le haut, ou vers la droite (menu du téléphone, à droite). */
type Sens = 'bas' | 'haut' | 'droite';

function sensPour(r: Rect, vw: number, rond: boolean): Sens {
  if (!rond && r.x > vw * 0.72) return 'droite';
  return r.y < 110 ? 'haut' : 'bas';
}

/** Ce que les flèches montrent à un moment : une clé (change à chaque étape), des éléments des menus, des points de la salle. */
export interface CiblesFleches {
  cle: string;
  menus: string[];
  monde: { x: number; y: number; r: number }[];
}

/** Flèches et ombre : positions recalculées à chaque image (la caméra suit le patron, les menus défilent). */
export function Fleches({ session, sombre, boite, lire }: { session: Session; sombre: boolean; boite: HTMLElement | null; lire: () => CiblesFleches | null }) {
  const [rects, setRects] = useState<Rect[]>([]);
  const [trous, setTrous] = useState<Rect[]>([]);
  const vus = useRef(new Set<string>());
  useEffect(() => {
    let raf = 0;
    let sig = '';
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const out: Rect[] = [];
      const panel = session.panel.get();
      const build = session.build.get();
      // relu à chaque image : les personnages visés bougent
      const v = lire();
      if (!v) return;
      for (const q of v.menus) {
        const el = [...document.querySelectorAll<HTMLElement>(q)].find((e) => e.getClientRects().length);
        if (!el) continue;
        // une fois par étape : on fait défiler le menu jusqu'à l'élément montré
        const cle = `${v.cle}|${q}`;
        if (!vus.current.has(cle)) {
          vus.current.add(cle);
          if (panel !== 'none') el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
        const r = el.getBoundingClientRect();
        out.push({ x: r.left, y: r.top, w: r.width, h: r.height, rond: false });
      }
      // points de la salle : seulement quand on voit la salle (aucun menu ouvert)
      const proj = session.projeter;
      if (proj && panel === 'none' && build.mode === 'off') {
        for (const m of v.monde) {
          const p = proj(m.x, m.y);
          if (p) out.push({ x: p.x - m.r * p.k, y: p.y - m.r * p.k, w: 2 * m.r * p.k, h: 2 * m.r * p.k, rond: true });
        }
      }
      // l'ombre laisse voir le patron (il doit aller quelque part) et la boîte du Parrain
      const holes = [...out];
      if (proj && v.monde.length && panel === 'none' && build.mode === 'off') {
        const p = proj(session.state.player.x, session.state.player.y - 0.4);
        if (p) holes.push({ x: p.x - 0.9 * p.k, y: p.y - 0.9 * p.k, w: 1.8 * p.k, h: 1.8 * p.k, rond: true });
      }
      if (boite?.isConnected) {
        const r = boite.getBoundingClientRect();
        if (r.width) holes.push({ x: r.left, y: r.top, w: r.width, h: r.height, rond: false });
      }
      const s = JSON.stringify([out, holes].map((l) => l.map((r) => [Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h)])));
      if (s !== sig) {
        sig = s;
        setRects(out);
        setTrous(holes);
      }
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [session, boite, lire]);

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const marge = 6;
  return (
    <div class="tuto-couche" aria-hidden="true">
      {sombre && rects.length > 0 && (
        <svg class="tuto-ombre" width={vw} height={vh} viewBox={`0 0 ${vw} ${vh}`}>
          <defs>
            <mask id="tuto-trous">
              <rect x="0" y="0" width={vw} height={vh} fill="white" />
              {trous.map((r, i) =>
                r.rond ? (
                  <circle key={i} cx={r.x + r.w / 2} cy={r.y + r.h / 2} r={r.w / 2 + marge} fill="black" />
                ) : (
                  <rect key={i} x={r.x - marge} y={r.y - marge} width={r.w + 2 * marge} height={r.h + 2 * marge} rx="10" fill="black" />
                ),
              )}
            </mask>
          </defs>
          <rect x="0" y="0" width={vw} height={vh} fill="rgba(8, 4, 12, 0.5)" mask="url(#tuto-trous)" />
        </svg>
      )}
      {rects.map((r, i) => {
        const sens = sensPour(r, vw, r.rond);
        const style =
          sens === 'droite'
            ? { left: `${r.x - 8}px`, top: `${r.y + r.h / 2}px` }
            : sens === 'bas'
              ? { left: `${r.x + r.w / 2}px`, top: `${r.y - 4}px` }
              : { left: `${r.x + r.w / 2}px`, top: `${r.y + r.h + 4}px` };
        return (
          <div key={i}>
            {r.rond ? (
              <div class="tuto-cercle" style={{ left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` }} />
            ) : (
              <div class="tuto-cadre" style={{ left: `${r.x - 4}px`, top: `${r.y - 4}px`, width: `${r.w + 8}px`, height: `${r.h + 8}px` }} />
            )}
            <div class={`tuto-fleche ${sens}`} style={style} data-testid="tuto-fleche">
              <svg viewBox="0 0 36 44" width="36" height="44">
                <path d="M11 2 H25 V24 H34 L18 42 L2 24 H11 Z" fill="#ffd75e" stroke="#2a1404" stroke-width="3" stroke-linejoin="round" />
              </svg>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Boîte de dialogue du Parrain + flèches. Rien quand il n'y a pas de tutoriel.
 * Les répliques défilent toutes seules (on ne peut pas les passer) ; l'étape se termine quand le joueur fait ce qui est
 * demandé, ou, pour une simple explication, quand tout a été dit.
 */
export function Tutoriel({ session }: { session: Session }) {
  useStore(session.version);
  const panel = useStore(session.panel);
  const build = useStore(session.build);
  const popup = useStore(session.popup);
  const absence = useStore(session.absence);
  const nouveautes = useStore(session.nouveautes);
  const redemarrage = useStore(session.redemarrage);
  const ecran = useStore(session.ecran);
  const vue = vueTuto(session.state, session.content, tactile());
  const [ligne, setLigne] = useState(0);
  const [lettres, setLettres] = useState(0);
  const [confirmer, setConfirmer] = useState(false);
  const [boite, setBoite] = useState<HTMLElement | null>(null);
  // nouvelle étape (ou l'événement attendu vient d'arriver) : on reprend à la première réplique
  const cle = vue ? `${vue.numero}|${vue.id}|${vue.repliques[0] ?? ''}` : '';
  const derniere = useRef(cle);
  if (derniere.current !== cle) {
    derniere.current = cle;
    if (ligne !== 0) setLigne(0);
    if (lettres !== 0) setLettres(0);
  }
  const visible = panel === 'none' && build.mode === 'off' && !popup && !absence && !nouveautes && !redemarrage;
  // regles.json → texte.vitesse : 3 = trois fois plus vite (lettres écrites et temps de lecture)
  const vitesse = Math.max(0.1, session.content.regles.texte.vitesse);
  const nbLignes = vue?.repliques.length ?? 0;
  const texte = vue?.repliques[Math.min(ligne, nbLignes - 1)] ?? '';
  const fini = lettres >= texte.length;
  const derniereLigne = ligne >= nbLignes - 1;
  const lecture = vue?.suite === 'lecture' && vue.appui;
  // le texte s'écrit progressivement (seulement quand on voit la boîte), puis la réplique suivante vient d'elle-même ;
  // après la dernière, une simple explication se termine toute seule
  useEffect(() => {
    if (!visible || confirmer) return;
    if (!fini) {
      const id = setTimeout(() => setLettres((n) => Math.min(texte.length, n + Math.max(1, Math.round(2 * vitesse)))), 2000 / VITESSE_TEXTE);
      return () => clearTimeout(id);
    }
    if (derniereLigne && !lecture) return;
    const id = setTimeout(
      () => {
        if (!derniereLigne) {
          setLigne((l) => l + 1);
          setLettres(0);
        } else session.tutoGeste('lecture');
      },
      ((PAUSE_BASE + PAUSE_PAR_LETTRE * texte.length) * 1000) / vitesse,
    );
    return () => clearTimeout(id);
  }, [visible, confirmer, fini, derniereLigne, lecture, texte, lettres, session, vitesse]);
  // un appui n'importe où passe la réplique (d'abord elle s'écrit d'un coup, puis la suivante) ; la dernière réplique d'une
  // étape qui demande une action ne se passe jamais : seule l'action fait avancer
  const appui = useRef<() => void>(() => {});
  appui.current = () => {
    if (!fini) setLettres(texte.length);
    else if (!derniereLigne) {
      setLigne((l) => l + 1);
      setLettres(0);
    } else if (lecture) session.tutoGeste('lecture');
  };
  useEffect(() => {
    if (!visible || confirmer) return;
    const surAppui = (e: Event) => {
      // les boutons gardent leur rôle (Passer, menu…)
      if ((e.target as HTMLElement | null)?.closest?.('button, a, [role=button], input')) return;
      appui.current();
    };
    document.addEventListener('pointerdown', surAppui);
    return () => document.removeEventListener('pointerdown', surAppui);
  }, [visible, confirmer]);
  // « ouvre ce menu, puis referme-le » (bricoleur : Employés ; déménager : Déménager)
  const ouvert = useRef(false);
  const menu = vue?.suite === 'employes' || vue?.suite === 'demenager' ? vue.suite : null;
  useEffect(() => {
    if (!menu) {
      ouvert.current = false;
      return;
    }
    if (panel === menu) ouvert.current = true;
    else if (panel === 'none' && ouvert.current) {
      ouvert.current = false;
      session.tutoGeste(menu);
    }
  }, [menu, panel, session]);
  const lireTuto = useCallback((): CiblesFleches | null => {
    const v = vueTuto(session.state, session.content, tactile());
    return v ? { cle: String(v.numero), menus: ciblesMenus(session, v.id), monde: v.monde } : null;
  }, [session]);
  if (!vue || ecran !== 'jeu') return null;
  // ombre : quand l'action est expliquée (dernière réplique écrite), ou quand on est dans un menu (la boîte est cachée)
  const sombre = vue.action && ((derniereLigne && fini) || !visible);
  const notes = [vue.aparte].filter((n): n is string => !!n);
  return (
    <>
      {visible && (
        <section
          class="tuto-boite"
          ref={setBoite}
          role="dialog"
          aria-label={`${vue.nom} te parle`}
          data-testid="tuto"
          data-etape={vue.id}
          data-lu={derniereLigne && fini ? '1' : '0'}
        >
          <div class="tuto-portrait" style={{ backgroundImage: `url(${BASE}assets/characters/parrain.png)` }} aria-hidden="true" />
          {confirmer ? (
            <div class="tuto-texte">
              <p class="tuto-dit">Passer le tutoriel ? Ta table de poker et ta table à boissons seront posées pour toi.</p>
              <div class="tuto-actions">
                <button class="primary" onClick={() => (setConfirmer(false), session.passerTutoriel())} data-testid="tuto-passer-oui">
                  Oui, passer
                </button>
                <button onClick={() => setConfirmer(false)} data-testid="tuto-passer-non">
                  Non
                </button>
              </div>
            </div>
          ) : (
            <>
              <div class="tuto-texte">
                <b class="tuto-nom">
                  {vue.nom} <span class="tuto-num">{vue.numero}/{vue.total}</span>
                </b>
                <p class="tuto-dit" data-testid="tuto-texte">
                  {texte.slice(0, lettres)}
                  <span class="tuto-reste">{texte.slice(lettres)}</span>
                </p>
                {derniereLigne &&
                  fini &&
                  vue.jauges.map((j) => (
                    <div class="tuto-jauge" key={j.texte}>
                      <span>{j.texte}</span>
                      <span class="tuto-barre">
                        <span style={{ width: `${Math.round(j.k * 100)}%` }} />
                      </span>
                    </div>
                  ))}
                {notes.map((n) => (
                  <p class="tuto-note" key={n}>
                    {n}
                  </p>
                ))}
              </div>
              <div class="tuto-boutons">
                <button class="tuto-passer" onClick={() => setConfirmer(true)} data-testid="tuto-passer">
                  Passer
                </button>
              </div>
            </>
          )}
        </section>
      )}
      {createPortal(<Fleches session={session} sombre={sombre} boite={visible ? boite : null} lire={lireTuto} />, document.body)}
    </>
  );
}
