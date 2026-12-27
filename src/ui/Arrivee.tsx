// Message du Parrain à l'arrivée dans un nouveau lieu (après la cinématique) : même boîte et mêmes flèches que le tutoriel.
// Il explique une seule chose, montre où la trouver dans la boutique, puis s'efface (c'est la seule intervention
// du Parrain après le tutoriel).
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import type { Session } from '../app/session.ts';
import { arriveeEnCours } from '../sim/histoire.ts';
import { useStore } from './hooks.ts';
import { Fleches, type CiblesFleches } from './Tutoriel.tsx';

const BASE = import.meta.env.BASE_URL;
const VITESSE_TEXTE = 120;
const PAUSE_BASE = 1.4;
const PAUSE_PAR_LETTRE = 0.035;

export function Arrivee({ session }: { session: Session }) {
  useStore(session.version);
  const ecran = useStore(session.ecran);
  const panel = useStore(session.panel);
  const build = useStore(session.build);
  const popup = useStore(session.popup);
  const absence = useStore(session.absence);
  const nouveautes = useStore(session.nouveautes);
  const cine = ecran === 'jeu' ? arriveeEnCours(session.state, session.content) : null;
  const montre = cine?.arrivee?.montre;
  const [ligne, setLigne] = useState(0);
  const [lettres, setLettres] = useState(0);
  const [boite, setBoite] = useState<HTMLElement | null>(null);
  const [lu, setLu] = useState(false);
  const id = cine?.id ?? '';
  const derniere = useRef(id);
  if (derniere.current !== id) {
    derniere.current = id;
    setLigne(0);
    setLettres(0);
    setLu(false);
  }
  const repliques = cine?.arrivee?.repliques ?? [];
  const texte = repliques[Math.min(ligne, repliques.length - 1)] ?? '';
  const fini = lettres >= texte.length;
  const derniereLigne = ligne >= repliques.length - 1;
  const visible = !!cine && panel === 'none' && build.mode === 'off' && !popup && !absence && !nouveautes;

  // le texte s'écrit, puis la réplique suivante vient toute seule
  useEffect(() => {
    if (!visible) return;
    if (!fini) {
      const t = setTimeout(() => setLettres((n) => Math.min(texte.length, n + 2)), 2000 / VITESSE_TEXTE);
      return () => clearTimeout(t);
    }
    if (derniereLigne) {
      setLu(true);
      return;
    }
    const t = setTimeout(() => (setLigne((l) => l + 1), setLettres(0)), (PAUSE_BASE + PAUSE_PAR_LETTRE * texte.length) * 1000);
    return () => clearTimeout(t);
  }, [visible, fini, derniereLigne, texte, lettres]);

  // un appui n'importe où passe la réplique
  const appui = useRef<() => void>(() => {});
  appui.current = () => {
    if (!fini) setLettres(texte.length);
    else if (!derniereLigne) (setLigne((l) => l + 1), setLettres(0));
  };
  useEffect(() => {
    if (!visible) return;
    const f = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest?.('button, a, [role=button], input')) return;
      appui.current();
    };
    document.addEventListener('pointerdown', f);
    return () => document.removeEventListener('pointerdown', f);
  }, [visible]);

  // fini dès que le joueur a vu l'onglet montré (un instant), ou s'il referme la boutique : l'écran redevient normal,
  // sans flèche ni assombrissement. (L'onglet est relu dans la page : il change sans que le reste du jeu le sache.)
  const onglet = montre?.onglet;
  useEffect(() => {
    if (!onglet) return;
    let depuis = 0;
    let vu = false;
    const t = setInterval(() => {
      const p = session.panel.get();
      const surLeBonOnglet = p === 'boutique' && !!document.querySelector(`[data-testid=onglet-${onglet}][aria-selected=true]`);
      if (surLeBonOnglet) {
        vu = true;
        depuis ||= Date.now();
        if (Date.now() - depuis > 1500) session.finArrivee();
      } else {
        depuis = 0;
        if (vu && (p === 'none' || session.build.get().mode !== 'off')) session.finArrivee();
      }
    }, 150);
    return () => clearInterval(t);
  }, [onglet, id, session]);

  const lire = useCallback((): CiblesFleches | null => {
    const q = arriveeEnCours(session.state, session.content);
    const m = q?.arrivee?.montre;
    if (!q || !m) return null;
    const p = session.panel.get();
    const sel = (t: string) => `[data-testid=${t}]`;
    const existe = (s: string) => !!document.querySelector(s);
    const b = session.build.get();
    let menus: string[];
    if (b.mode === 'place') menus = [sel('btn-annuler')];
    else if (b.mode === 'select') menus = [sel('btn-fin-amenager')];
    else if (p !== 'boutique') menus = p === 'none' ? [sel('btn-boutique')] : ['[aria-label=Fermer]'];
    else if (!existe(`[data-testid=onglet-${m.onglet}][aria-selected=true]`)) menus = [sel(`onglet-${m.onglet}`)];
    else menus = m.objet && existe(sel(`fiche-${m.objet}`)) ? [sel(`fiche-${m.objet}`)] : !m.objet && m.onglet === 'zones' ? ['[data-testid^=fiche-]'] : [];
    return { cle: `${q.id}|${p}`, menus, monde: [] };
  }, [session]);

  if (!cine) return null;
  const sombre = !!montre && lu;
  return (
    <>
      {visible && (
        <section class="tuto-boite arrivee-boite" ref={setBoite} role="dialog" aria-label="Don Pépino te parle" data-testid="arrivee" data-lu={lu ? '1' : '0'}>
          <div class="tuto-portrait" style={{ backgroundImage: `url(${BASE}assets/characters/parrain.png)` }} aria-hidden="true" />
          <div class="tuto-texte">
            <b class="tuto-nom">{session.content.tutoriel?.parrain.nom ?? 'Don Pépino'}</b>
            <p class="tuto-dit" data-testid="arrivee-texte">
              {texte.slice(0, lettres)}
              <span class="tuto-reste">{texte.slice(lettres)}</span>
            </p>
          </div>
          <div class="tuto-boutons">
            <button class="tuto-passer" onClick={() => session.finArrivee()} data-testid="arrivee-ok">
              {lu && montre ? 'Plus tard' : 'OK'}
            </button>
          </div>
        </section>
      )}
      {montre && createPortal(<Fleches session={session} sombre={sombre} boite={visible ? boite : null} lire={lire} />, document.body)}
    </>
  );
}
