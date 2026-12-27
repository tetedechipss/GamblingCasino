// Interface en HTML par-dessus le jeu : bandeau, menus, aménagement.
import { useEffect, useState } from 'preact/hooks';
import { TEST_SAVE_KEY, type Session } from '../app/session.ts';
import { formatMoney, formatNumber } from '../sim/format.ts';
import * as G from '../sim/game.ts';
import { decoReach, decoStats } from '../sim/bonus.ts';
import { nextMilestone } from '../sim/cards.ts';
import { magasinOuvert, pubsRestantes, vitesseBoost } from '../sim/magasin.ts';
import { peutPivoter } from '../sim/grid.ts';
import { compteurParLieu, listerClients, type LigneClient } from '../sim/clients.ts';
import { moveStatus, nodeLevel, nodeState } from '../sim/progression.ts';
import type { CarteDef, Content, EquipmentDef, GameState, NoeudDef, NpcDef, PlacedEquipment, Rarete, StatId, TraitDef, ZoneDef } from '../sim/types.ts';
import { useStore } from './hooks.ts';
import { CarteVisuelle, TraitTile, trierCartes } from './Carte.tsx';
import { FinScreen } from './Fin.tsx';
import { DemandeCard, ScenePanel, StatusColumn } from './Lieux.tsx';
import { Tutoriel } from './Tutoriel.tsx';
import { Accueil } from './Accueil.tsx';
import { Arrivee } from './Arrivee.tsx';
import { Cinematique } from './Cinematique.tsx';
import { Magasin } from './Magasin.tsx';
import { PubEcran } from './Pub.tsx';

export function App({ session }: { session: Session }) {
  useStore(session.version);
  const panel = useStore(session.panel);
  const build = useStore(session.build);
  const ecran = useStore(session.ecran);
  // page d'accueil et cinématiques : le jeu est caché derrière
  if (ecran === 'accueil')
    return (
      <>
        <Accueil session={session} />
        {panel === 'options' && <Options session={session} />}
        <Toasts session={session} />
        <TourneTonTelephone />
      </>
    );
  if (ecran === 'cine')
    return (
      <>
        <Cinematique session={session} />
        <TourneTonTelephone />
      </>
    );
  return (
    <>
      <Hud session={session} />
      {build.mode === 'off' && <StatusColumn session={session} />}
      {build.mode === 'off' && <DemandeCard session={session} />}
      {build.mode === 'off' && <MenuBar session={session} />}
      {build.mode !== 'off' && <BuildBar session={session} />}
      {panel === 'boutique' && <Shop session={session} />}
      {panel === 'magasin' && !session.state.tuto && (
        <Panel title="💎 Magasin" grand onClose={() => session.panel.set('none')}>
          <Magasin session={session} />
        </Panel>
      )}
      {panel === 'employes' && <Staff session={session} />}
      {panel === 'clients' && <Collection session={session} />}
      {panel === 'cartes' && <Cards session={session} />}
      {panel === 'demenager' && <Move session={session} />}
      {panel === 'options' && <Options session={session} />}
      {panel === 'scene' && <ScenePanel session={session} />}
      {import.meta.env.DEV && panel === 'test' && <DevTestMenu session={session} />}
      <AbsenceModal session={session} />
      <RedemarrageModal session={session} />
      <NouveautesModal session={session} />
      <PopupWindow session={session} />
      <FinScreen session={session} />
      <Toasts session={session} />
      <Tutoriel session={session} />
      <Arrivee session={session} />
      <PubEcran session={session} />
      <TourneTonTelephone />
    </>
  );
}

function TourneTonTelephone() {
  return (
    <div class="rotate-hint">
      <div class="rotate-phone">📱</div>
      <p>Tourne ton téléphone</p>
      <small>Le casino se gère à l'horizontale.</small>
    </div>
  );
}

/** Menu de test : chargé seulement pendant le développement (absent de la version en ligne). */
function DevTestMenu({ session }: { session: Session }) {
  const [Menu, setMenu] = useState<null | ((p: { session: Session }) => preact.JSX.Element)>(null);
  useEffect(() => {
    if (import.meta.env.DEV) void import('./TestMenu.tsx').then((m) => setMenu(() => m.default));
  }, []);
  return Menu ? <Menu session={session} /> : null;
}

function Hud({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const q = G.quality(s, c);
  const goal = moveStatus(s, c);
  const [showStars, setShowStars] = useState(false);
  // pendant le tutoriel, la bulle des étoiles se referme toute seule (elle cacherait les étapes suivantes)
  const enTuto = !!s.tuto;
  useEffect(() => {
    if (!showStars || !enTuto) return;
    const id = setTimeout(() => setShowStars(false), 6000);
    return () => clearTimeout(id);
  }, [showStars, enTuto]);
  return (
    <div class="hud">
      <div class="hud-block">
        <div class="hud-money" data-testid="money">{formatMoney(s.money)}</div>
        <div class="hud-rate">+{formatNumber(s.stats.incomeRate)} $/s</div>
        {goal.next && (
          <div
            class={`hud-goal ${goal.ok ? 'ok' : ''}`}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={goal.bail}
            aria-valuenow={Math.min(s.money, goal.bail)}
            aria-label={`Objectif : ${goal.next.nom}, bail de ${formatMoney(goal.bail)}`}
            data-testid="objectif-demenager"
          >
            <i style={{ width: `${Math.min(100, (s.money / Math.max(1, goal.bail)) * 100)}%` }} />
            <span>🚚 {goal.ok ? 'Prêt à déménager !' : formatMoney(goal.bail)}</span>
          </div>
        )}
        {!s.tuto && <Pointe s={s} c={c} />}
      </div>
      <button class="hud-stars" onClick={() => (setShowStars(!showStars), session.tutoGeste('etoiles'))} aria-label="Qualité de la clientèle" data-testid="etoiles">
        <Stars n={q.stars} />
        {showStars && (
          <div class="stars-pop">
            <b>
              {c.statistiques.qualite.emoji} {c.statistiques.qualite.nom} : {String(q.stars).replace('.', ',')} / 5
            </b>
            <br />
            {q.limite}
            <br />
            <span class="dim-text">Plus elle est haute, plus les clients sont riches et dépensent.</span>
          </div>
        )}
      </button>
      <SpeedButton session={session} />
      {s.offreCartes && (
        <button class="hud-card-offer" onClick={() => session.panel.set('cartes')} data-testid="carte-a-choisir">
          🎁 Paquet à ouvrir !{packsToOpen(session) > 1 && ` ×${packsToOpen(session)}`}
        </button>
      )}
    </div>
  );
}

/** Barre de l'heure de pointe, sous l'argent : compte à rebours (4min59s) puis, pendant la pointe, temps restant. */
function Pointe({ s, c }: { s: GameState; c: Content }) {
  const r = c.regles.pointe;
  const en = s.pointe.reste > 0;
  const sec = Math.max(0, Math.floor(en ? s.pointe.reste : s.pointe.prochaine));
  const temps = `${Math.floor(sec / 60)}min${String(sec % 60).padStart(2, '0')}s`;
  const part = en ? s.pointe.reste / r.duree : 1 - s.pointe.prochaine / r.periode;
  return (
    <div
      class={`hud-goal hud-pointe ${en ? 'en-cours' : ''}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(Math.min(1, Math.max(0, part)) * 100)}
      aria-label={en ? `Heure de pointe en cours, encore ${temps}` : `Prochaine heure de pointe dans ${temps}`}
      data-testid="heure-de-pointe"
    >
      <i style={{ width: `${Math.min(100, Math.max(0, part * 100))}%` }} />
      <span>
        {en ? '🔥' : '⏰'} Heure de pointe {temps}
      </span>
    </div>
  );
}

function SpeedButton({ session }: { session: Session }) {
  const choisie = useStore(session.vitesse);
  // l'accélérateur du magasin à gemmes impose sa vitesse tant qu'il dure
  const v = Math.max(choisie, vitesseBoost(session.state));
  return (
    <button class={`hud-speed ${v > 1 ? 'on' : ''}`} onClick={() => session.cycleSpeed()} aria-label={`Vitesse du temps : ×${v}`} data-testid="vitesse">
      {v > 1 ? '⏩' : '▶'} ×{v}
    </button>
  );
}

/** Étoiles pleines, demi-étoile, puis étoiles éteintes (sur 5). */
function Stars({ n }: { n: number }) {
  const full = Math.floor(n);
  const half = n - full >= 0.5;
  return (
    <>
      {'★'.repeat(full)}
      {half && <span class="half-star">★</span>}
      <span class="dim">{'★'.repeat(Math.max(0, 5 - full - (half ? 1 : 0)))}</span>
    </>
  );
}

function MenuBar({ session }: { session: Session }) {
  const discovered = useStore(session.discovered);
  const open = (p: 'boutique' | 'magasin' | 'employes' | 'clients' | 'cartes' | 'options') => session.panel.set(session.panel.get() === p ? 'none' : p);
  const offer = !!session.state.offreCartes;
  const canMove = moveStatus(session.state, session.content).ok;
  return (
    <nav class="menubar">
      <button onClick={() => open('boutique')} data-testid="btn-boutique">
        <span class="ico">🛒</span>Boutique
      </button>
      <button onClick={() => open('employes')} data-testid="btn-employes">
        <span class="ico">👔</span>Employés
      </button>
      <button onClick={() => open('clients')} data-testid="btn-clients" class="with-badge">
        <span class="ico">📖</span>Clients
        {discovered.length > 0 && <span class="badge">{discovered.length}</span>}
      </button>
      <button onClick={() => open('cartes')} data-testid="btn-cartes" class={`with-badge ${offer ? 'pulse' : ''}`}>
        <span class="ico">🃏</span>Cartes
        {offer && <span class="badge">{packsToOpen(session)}</span>}
      </button>
      {!session.state.tuto && (
        <button onClick={() => open('magasin')} data-testid="btn-magasin">
          <span class="ico">💎</span>Magasin
        </button>
      )}
      <button onClick={() => session.openMove()} data-testid="btn-demenager" class={`with-badge ${canMove ? 'pulse' : ''}`}>
        <span class="ico">🚚</span>Déménager
        {canMove && <span class="badge">!</span>}
      </button>
      <button onClick={() => session.openBuild()} data-testid="btn-amenager">
        <span class="ico">🔨</span>Aménager
      </button>
      <button onClick={() => open('options')} data-testid="btn-options">
        <span class="ico">⚙️</span>Options
      </button>
      {import.meta.env.DEV && (
        <button onClick={() => session.panel.set(session.panel.get() === 'test' ? 'none' : 'test')} data-testid="btn-test" class={session.saveKey === TEST_SAVE_KEY ? 'test-on' : ''}>
          <span class="ico">🧪</span>Test
        </button>
      )}
    </nav>
  );
}

/** `grand` : volet large, avec les objets en grille de tuiles (boutique, employés), comme dans une boutique de jeu mobile. */
/** `tabs` : les onglets, dans la barre du haut (à côté du titre) pour garder la place sur un petit écran. */
/** « Changer » les choix proposés (cartes d'un paquet, traits de patron) : avec des gemmes, ou en regardant une pub. */
export function Reroll({ session, quoi, onChange }: { session: Session; quoi: 'cartes' | 'traits'; onChange: (moyen: 'gemmes' | 'pub') => void }) {
  const c = session.content;
  const gemmes = session.state.meta.gemmes;
  const prix = c.magasin.reroll.gemmes;
  const pubs = pubsRestantes(session.state, c, quoi);
  return (
    <div class="reroll" data-testid={`reroll-${quoi}`}>
      <button disabled={gemmes < prix} onClick={() => onChange('gemmes')} data-testid={`reroll-${quoi}-gemmes`}>
        🔄 Changer : 💎 {prix}
      </button>
      <button disabled={pubs <= 0} onClick={() => onChange('pub')} data-testid={`reroll-${quoi}-pub`}>
        📺 Changer en regardant une pub{pubs > 0 ? ` (${pubs})` : ''}
      </button>
      <span class="reroll-solde">💎 {gemmes}</span>
    </div>
  );
}

function Panel({ title, onClose, grand = false, tabs, children }: { title: string; onClose: () => void; grand?: boolean; tabs?: preact.ComponentChildren; children: preact.ComponentChildren }) {
  return (
    <div class="panel-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <section class={`panel ${grand ? 'grand' : ''}`} role="dialog" aria-label={title}>
        <header>
          <h2>{title}</h2>
          {tabs}
          <button class="close" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </header>
        <div class="panel-body">{children}</div>
      </section>
    </div>
  );
}

const BASE = import.meta.env.BASE_URL;

/** Image de l'objet telle qu'elle apparaît dans la salle. */
function EquipmentThumb({ def }: { def: EquipmentDef }) {
  const file = def.vignette ?? def.animation?.images[0] ?? def.imagesParRotation?.[0] ?? def.image;
  return <div class="thumb">{file && <img src={`${BASE}assets/equipment/${file}`} alt="" draggable={false} />}</div>;
}

/** Premier dessin du personnage (image simple 32×32 ou planche 128×96), agrandi ×2. */
function CharThumb({ src, hidden = false }: { src: string; hidden?: boolean }) {
  return (
    <div class={`thumb thumb-char ${hidden ? 'silhouette' : ''}`}>
      <img
        src={src}
        alt=""
        draggable={false}
        onError={(e) => {
          const img = e.currentTarget;
          const fallback = `${BASE}assets/characters/fallback.png`;
          if (!img.src.endsWith(fallback)) img.src = fallback;
        }}
        onLoad={(e) => {
          const img = e.currentTarget;
          img.style.width = `${img.naturalWidth * 2}px`;
          img.style.height = `${img.naturalHeight * 2}px`;
        }}
      />
    </div>
  );
}

/** Petit plan de la cave : zones possédées en gris, celle-ci en jaune. */
function ZoneMap({ session, zone }: { session: Session; zone: ZoneDef }) {
  const v = G.venueOf(session.state, session.content);
  const k = 4;
  return (
    <div class="thumb">
      <svg width={v.largeur * k} height={v.hauteur * k} viewBox={`0 0 ${v.largeur * k} ${v.hauteur * k}`}>
        {v.zones.map((z) => (
          <rect
            key={z.id}
            x={z.x * k + 0.5}
            y={z.y * k + 0.5}
            width={z.largeur * k - 1}
            height={z.hauteur * k - 1}
            fill={z.id === zone.id ? '#ffd84a' : G.zoneOwned(session.state, z) ? '#8a7f92' : '#2a2030'}
            stroke="#120c14"
          />
        ))}
      </svg>
    </div>
  );
}

/** Une statistique en émoji. Un appui (ou le survol à la souris) affiche son nom. */
function Stat({ c, id, bon = true, children }: { c: Content; id: StatId; bon?: boolean; children: preact.ComponentChildren }) {
  const [open, setOpen] = useState(false);
  const st = c.statistiques[id];
  return (
    <button type="button" class={`stat ${bon ? '' : 'bad'} ${open ? 'open' : ''}`} title={st.nom} aria-label={st.nom} onClick={() => setOpen(!open)} data-testid={`stat-${id}`}>
      <span class="stat-ico" aria-hidden="true">
        {st.emoji}
      </span>
      {children}
      {open && <small>{st.nom}</small>}
    </button>
  );
}

type ShopTab = 'table' | 'machine' | 'deco' | 'zones';
const SHOP_TABS: { id: ShopTab; label: string }[] = [
  { id: 'table', label: '🃏 Tables' },
  { id: 'machine', label: '🎰 Machines' },
  { id: 'deco', label: '🪴 Décoration' },
  { id: 'zones', label: '🧱 Emplacements' },
];
/** Dernier onglet ouvert de la boutique (gardé quand on la referme). */
let lastShopTab: ShopTab = 'table';

function Shop({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const zones = G.venueOf(s, c).zones.filter((z) => z.prix > 0);
  // pas d'espace à acheter dans ce lieu (la cave) : pas d'onglet Emplacements
  const tabs = SHOP_TABS.filter((q) => zones.length || q.id !== 'zones');
  const [tabState, setTabState] = useState<ShopTab>(lastShopTab);
  const tab: ShopTab = tabs.some((q) => q.id === tabState) ? tabState : 'table';
  const setTab = (t: ShopTab) => {
    lastShopTab = t;
    setTabState(t);
  };
  const items = session.shopItems();
  const mult = G.decoMult(s, c);
  const card = (d: EquipmentDef) => {
        const price = session.priceOf(d.id);
        const owned = G.countOwned(s, d.id);
        const can = s.money >= price;
        const lvl = G.typeLevel(s, d.id);
        const up = G.typeUpgradePrice(s, c, d.id);
        return (
          <article class="card" key={d.id} data-testid={`fiche-${d.id}`}>
            <EquipmentThumb def={d} />
            <div class="card-main">
              <h3>{d.nom}</h3>
              <p class="desc">{d.description}</p>
              {d.categorie === 'deco' ? (
                <>
                  <div class="stat-row">
                    {decoStats(d, mult, G.mods(s, c).bar).map((e) => (
                      <Stat key={e.stat} c={c} id={e.stat} bon={e.bon}>
                        {e.valeur}
                      </Stat>
                    ))}
                    {d.pause && (
                      <Stat c={c} id="places">
                        {d.places.length}
                      </Stat>
                    )}
                  </div>
                  <p class="stats dim">
                    {decoReach(d) || 'Agit sur toute la salle.'}
                    {d.pause?.type === 'boire' && ' · des clients viennent s’y asseoir pour boire un verre'}
                    {d.pause?.type === 'fumer' && ' · certains clients viennent y fumer'}
                    {d.boisson && (d.boisson.serveurs ? ' · permet d’embaucher des serveurs' : ' · les clients viennent s’y servir un verre')}
                    {d.mur && ' · à poser dos au mur'}
                    {d.couche === 'sol' && ' · on marche dessus, et on peut poser des meubles dessus'}
                    {d.lumiere ? ' · éclaire la salle' : ''}
                    {d.max ? ` · ${owned} / ${d.max} au plus` : owned > 0 && <> · possédé : {owned}</>}
                  </p>
                </>
              ) : (
                <>
                  <div class="stat-row">
                    <Stat c={c} id="revenu">
                      {formatNumber(d.revenuParPlace * G.venueOf(s, c).multiplicateur)} $/s/place
                    </Stat>
                    <Stat c={c} id="places">
                      {d.places.length}
                    </Stat>
                    <Stat c={c} id="attrait">
                      {formatNumber(d.prestige ?? 1)}
                    </Stat>
                  </div>
                  <p class="stats dim">
                    {d.croupier ? 'il faut un croupier' : d.debout ? 'on y joue debout' : 'tourne toute seule'}
                    {d.groupe && (
                      <>
                        {' '}
                        · {d.groupe.min} côte à côte : {c.statistiques.revenu.emoji} +{Math.round(d.groupe.revenu * 100)} %
                      </>
                    )}
                    {d.panneApres && ' · tombe parfois en panne'}
                    {owned > 0 && <> · possédé : {owned}</>}
                    {lvl > 1 && (
                      <>
                        {' '}
                        · <b>niveau {lvl}</b> : {c.statistiques.revenu.emoji} +{Math.round((G.levelMult(c, lvl) - 1) * 100)} %
                      </>
                    )}
                  </p>
                </>
              )}
              {d.jackpot && (
                <p class="stats risk" data-testid={`jackpot-${d.id}`}>
                  {c.statistiques.jackpot.emoji} Jackpot : {pctText(d.jackpot.chance)} par minute · le casino paie {formatMoney(d.jackpot.montant * G.venueOf(s, c).multiplicateur)} au plus
                </p>
              )}
            </div>
            <div class="buttons">
              <button class={`buy ${can && !(d.max && owned >= d.max) ? '' : 'disabled'}`} onClick={() => session.startPlacing(d.id)} data-testid={`buy-${d.id}`}>
                {d.max && owned >= d.max ? 'Maximum' : price === 0 ? 'Offerte' : formatMoney(price)}
              </button>
              {d.categorie !== 'deco' && owned > 0 && (
                <button
                  class={`buy ${Number.isFinite(up) && s.money >= up ? '' : 'disabled'}`}
                  onClick={() => Number.isFinite(up) && session.upgradeType(d.id)}
                  title={`Tous tes ${d.nomCourt ?? d.nom} passent au niveau ${lvl + 1} : +${Math.round((c.paliers.jeux[lvl - 1]?.bonus ?? 0) * 100)} % de gains`}
                  data-testid={`niveau-${d.id}`}
                >
                  {Number.isFinite(up) ? (
                    <>
                      Améliorer (niv. {lvl + 1})<br />
                      {formatMoney(up)}
                    </>
                  ) : (
                    'Niveau max'
                  )}
                </button>
              )}
            </div>
          </article>
        );
  };
  return (
    <Panel
      title="Boutique"
      grand
      onClose={() => session.panel.set('none')}
      tabs={
        <div class="tabs shop-tabs" role="tablist">
          {tabs.map((o) => (
            <button role="tab" key={o.id} aria-selected={tab === o.id} class={tab === o.id ? 'on' : ''} onClick={() => setTab(o.id)} data-testid={`onglet-${o.id}`}>
              {o.label}
            </button>
          ))}
        </div>
      }
    >
      {(tab === 'table' || tab === 'machine') && (
        <>
          {items.filter((d) => d.categorie === tab).map(card)}
          {!items.some((d) => d.categorie === tab) && <p class="hint">Rien de ce genre ici pour l'instant : ça viendra dans un prochain lieu.</p>}
        </>
      )}
      {tab === 'deco' && (
        <>
          {items.filter((d) => d.categorie === 'deco').map(card)}
        </>
      )}
      {tab === 'zones' && <p class="hint">Agrandis la salle : plus de place pour les jeux et pour les clients qui se baladent.</p>}
      {tab === 'zones' && zones.map((z) => {
        const owned = G.zoneOwned(s, z);
        const available = G.zoneAvailable(s, c, z);
        const can = available && s.money >= z.prix;
        return (
          <article class={`card ${owned ? 'done' : ''}`} key={z.id} data-testid={`fiche-${z.id}`}>
            <ZoneMap session={session} zone={z} />
            <div class="card-main">
              <h3>{z.nom}</h3>
              <p class="desc">{z.description}</p>
              <p class="stats">
                {z.largeur}×{z.hauteur} cases
                {!owned && !available && ' · achète d’abord un espace qui le touche'}
              </p>
            </div>
            {owned ? (
              <span class="owned-tag">À toi</span>
            ) : (
              <button
                class={`buy ${can ? '' : 'disabled'}`}
                onClick={() => (available ? session.buyZone(z.id) : session.toast('Achète d’abord un espace qui le touche', 'erreur'))}
                data-testid={`zone-${z.id}`}
              >
                {available ? formatMoney(z.prix) : '🔒'}
              </button>
            )}
          </article>
        );
      })}
    </Panel>
  );
}

function Staff({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  return (
    <Panel title="Employés" grand onClose={() => session.panel.set('none')}>
      {Object.values(c.staff).map((d) => {
        const count = G.staffCount(s, d.id);
        const max = G.staffMax(s, c, d);
        const price = G.hirePrice(s, c, d.id);
        const full = count >= max;
        const blocked = G.staffBlocked(s, c, d);
        return (
          <article class="card card-staff" key={d.id}>
            <CharThumb src={`${BASE}assets/characters/${G.staffImage(c, d.id, G.venueOf(s, c).numero)}`} />
            <div class="card-main">
              <h3>
                {d.nom}
              </h3>
              <p class="desc">{d.description}</p>
              {d.service && (
                <>
                  {/* les chiffres viennent de staff.json, les mêmes que ceux appliqués par la simulation */}
                  <p class="stats gain" data-testid="bonus-serveur">
                    Client servi : {c.statistiques.patience.emoji}{' '}+{Math.round(G.serviceEffectif(s, c, d)!.patience * 100)}{' '}%, gros gains{' '}+
                    {Math.round(d.service.grosGains * 100)}{' '}%
                  </p>
                  <p class="stats dim">Gros gains : seulement pour les clients qui en font parfois.</p>
                </>
              )}
              <p class="stats">
                {d.tache === 'distribuer'
                  ? `${count} / ${max} (un par table)`
                  : max > 1
                    ? `${count} / ${max}`
                    : count > 0
                      ? 'Embauché'
                      : 'Un seul'}
                {count > 0 && <> · vitesse {formatNumber(G.staffSpeed(s, c, d.id))} cases/s</>}
                {count > 0 && d.exigeBar && !G.barAServeurs(s, c) && <> · <b>attend un bar</b></>}
              </p>
              <p class="stats dim">Embauché une fois pour toutes, sans salaire.</p>
              {d.tache === 'distribuer' && count > 0 && <DealerChoix session={session} />}
            </div>
            <div class="buttons">
              {blocked && <span class="owned-tag small">{blocked}</span>}
              {!blocked && !full && (
                <button class={`buy ${s.money >= price ? '' : 'disabled'}`} onClick={() => session.hire(d.id)} data-testid={`hire-${d.id}`}>
                  Embaucher
                  <br />
                  {formatMoney(price)}
                </button>
              )}
              {full && d.tache === 'distribuer' && <span class="owned-tag small">Achète une table pour en avoir un de plus</span>}
            </div>
          </article>
        );
      })}
      <p class="hint">
        Sans employés, c'est toi qui fais tout : une table ne rapporte que si quelqu'un la tient. Va sur le tapis vert derrière une table pour devenir son dealer, reste à côté d'une machine en panne pour la
        réparer, ou reste un instant à côté d'un tricheur pour le mettre dehors.
      </p>
    </Panel>
  );
}

/** Nom d'une table pour la distinguer des autres du même modèle (« Poker en bois n°2 »). */
function nomTable(s: GameState, c: Content, e: PlacedEquipment): string {
  const def = c.equipment[e.defId];
  const memes = s.equipment.filter((q) => q.defId === e.defId);
  return `${def?.nomCourt ?? def?.nom ?? 'Table'}${memes.length > 1 ? ` n°${memes.indexOf(e) + 1}` : ''}`;
}

/** Chaque dealer : on touche son bouton pour lui donner la table suivante (ou le laisser choisir tout seul). */
function DealerChoix({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const tabs = G.tables(s, c);
  return (
    <div class="dealers" data-testid="dealers">
      {G.dealers(s, c).map((m, i) => {
        const cur = m.affecte != null ? tabs.findIndex((t) => t.uid === m.affecte) : -1;
        const suivante = cur + 1 < tabs.length ? tabs[cur + 1]!.uid : null;
        const a = cur >= 0 ? tabs[cur] : (tabs.find((t) => t.uid === m.targetUid) ?? null);
        const up = G.staffUpgradePrice(s, c, m);
        const max = !Number.isFinite(up);
        const niv = G.staffLevel(s, m);
        const bonus = G.staffRevenuBonus(s, c, m);
        return (
          <div class="dealer-ligne" key={m.uid}>
            <button type="button" class="dealer-btn" onClick={() => session.assignDealer(m.uid, suivante)} data-testid={`dealer-${i}`}>
              <span>
                <b>Dealer {i + 1}</b> <span class="lvl">niv. {niv}</span> : {a ? nomTable(s, c, a) : 'aucune table'}
              </span>
              <small>
                {cur >= 0 ? 'table choisie · touche pour changer' : 'il choisit tout seul · touche pour lui donner une table'}
                {bonus > 0 && <> · {c.statistiques.revenu.emoji} +{Math.round(bonus * 100)} %</>}
              </small>
            </button>
            <button
              type="button"
              class={`buy dealer-up ${max || s.money < up ? 'disabled' : ''}`}
              onClick={() => !max && session.upgradeStaff(m.uid)}
              title="Seul ce dealer monte d'un niveau : améliore celui de ta meilleure table"
              data-testid={`dealer-up-${i}`}
            >
              {max ? 'Niveau max' : <>Améliorer<br />{formatMoney(up)}</>}
            </button>
          </div>
        );
      })}
    </div>
  );
}

const RARETE: Record<Rarete, string> = { commun: 'Commun', rare: 'Rare', legendaire: 'Légendaire' };

/** Où et quand ce client peut venir (pour les clients encore jamais vus). */
function whereNpc(session: Session, n: NpcDef): string {
  const s = session.state;
  const c = session.content;
  const v = G.venueOf(s, c);
  if (!n.lieux.includes(v.numero))
    return n.lieux.some((l) => l > v.numero)
      ? 'Fréquente des lieux plus prestigieux. Déménage pour le rencontrer.'
      : 'Ne fréquente plus des lieux aussi chics que le tien.';
  if (n.qualiteMin > G.quality(s, c).stars) return `Ne vient que si ta clientèle atteint ${'★'.repeat(n.qualiteMin)}.`;
  return 'Peut passer ici. Patience…';
}

/** « Lieu 2 », « Lieux 1 à 3 », « Lieux 1, 4 et 5 » : où ce client vient. */
function lieuxTexte(lieux: readonly number[]): string {
  if (lieux.length === 1) return `Lieu ${lieux[0]}`;
  const suite = lieux.every((n, i) => i === 0 || n === lieux[i - 1]! + 1);
  if (suite) return `Lieux ${lieux[0]} à ${lieux[lieux.length - 1]}`;
  return `Lieux ${lieux.slice(0, -1).join(', ')} et ${lieux[lieux.length - 1]}`;
}

/** Une fiche de client : silhouette et « ??? » tant qu'on ne l'a pas rencontré. */
function ClientCard({ session, ligne, nouveau }: { session: Session; ligne: LigneClient; nouveau: boolean }) {
  const s = session.state;
  const c = session.content;
  const n = ligne.npc;
  const seen = ligne.visites;
  const special = c.comportements[n.comportement];
  const gameName = (id: string) => c.equipment[id]?.nom.split(' ').slice(0, 3).join(' ') ?? id;
  return (
    <article class={`card npc ${ligne.vu ? '' : 'unknown'} rarete-${n.rarete}`} data-testid={`npc-${n.id}`} data-vu={ligne.vu ? '1' : '0'}>
      <CharThumb src={n.sprite ?? `${BASE}assets/characters/fallback.png`} hidden={!ligne.vu} />
      <div class="card-main">
        <h3>
          {ligne.vu ? n.nom : '???'} <span class={`rarete ${n.rarete}`}>{RARETE[n.rarete]}</span>
          {nouveau && <span class="new-tag">Nouveau !</span>}
        </h3>
        {ligne.vu ? (
          <>
            <p class="desc">{n.description}</p>
            <p class="stats">
              Budget {formatMoney(n.budget * G.venueOf(s, c).multiplicateur)} · Générosité ×{formatNumber(n.generosite)} · {c.statistiques.patience.emoji} Patience{' '}
              {Math.round(n.patience)} s · Vitesse ×{formatNumber(n.vitesse)}
            </p>
            {n.jeuxPreferes.length > 0 && (
              <p class="stats dim">
                {n.jeuxExclusifs ? 'Ne joue qu’à' : 'Adore'} : {n.jeuxPreferes.map(gameName).join(', ')}
              </p>
            )}
            <p class={`stats ${n.grosseMise > 0 ? 'gain' : 'dim'}`}>
              {n.grosseMise > 0 ? (
                <>
                  {c.statistiques.grosGain.emoji} Gros gain : {pctText(n.grosseMise)} de ses visites · +{formatMoney(n.budget * G.venueOf(s, c).multiplicateur * c.regles.grosseMise.multBudget)} pour le casino
                </>
              ) : (
                `${c.statistiques.grosGain.emoji} Ne fait jamais de gros gain pour le casino.`
              )}
            </p>
            {special?.actif && special.joueur && <p class="stats special">{special.joueur}</p>}
            <p class="stats dim">
              Venu {seen} fois · {lieuxTexte(n.lieux)}
            </p>
          </>
        ) : (
          <p class="desc">{whereNpc(session, n)}</p>
        )}
      </div>
    </article>
  );
}

/** Page Clients, en plein écran : tous les clients du jeu, par lieu puis par rareté, avec un compteur par lieu. */
function Collection({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  // Les clients découverts depuis la dernière visite restent marqués « Nouveau ! » tant que le menu est ouvert,
  // et la pastille du bouton s'éteint.
  const [discovered] = useState(() => session.discovered.get());
  useEffect(() => session.discovered.set([]), [session]);
  // tutoriel : « ouvre la page Clients », puis « referme-la »
  useEffect(() => {
    session.tutoSignal('clients-ouvert');
    return () => session.tutoSignal('clients-ferme');
  }, [session]);
  const liste = listerClients(s, c);
  const seenCount = liste.filter((l) => l.vu).length;
  const lieux = compteurParLieu(liste);
  const nomLieu = (n: number) => Object.values(c.venues).find((v) => v.numero === n)?.nom ?? `Lieu ${n}`;
  const close = () => session.panel.set('none');
  return (
    <div class="fullscreen clients" role="dialog" aria-label="Clients">
      <header>
        <h2>📖 Clients</h2>
        <button class="close" onClick={close} aria-label="Fermer" data-testid="fermer-clients">
          ✕
        </button>
      </header>
      <div class="fullscreen-body">
        <p class="hint center" data-testid="collection-count">
          Collection : <b>{seenCount}</b> / {liste.length} clients rencontrés.
        </p>
        {lieux.map((k) => (
          <section key={k.lieu} data-testid={`clients-lieu-${k.lieu}`}>
            <h3 class="lieu-titre">
              <span>
                {k.lieu}. {nomLieu(k.lieu)}
              </span>
              <span class={`lieu-compteur ${k.vus === k.total ? 'complet' : ''}`} data-testid={`compteur-lieu-${k.lieu}`}>
                {k.vus} / {k.total}
              </span>
            </h3>
            <div class="clients-grille">
              {liste
                .filter((l) => l.lieu === k.lieu)
                .map((l) => (
                  <ClientCard key={l.npc.id} session={session} ligne={l} nouveau={discovered.includes(l.npc.id)} />
                ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/** Paquet de cartes de casino (boîte rouge, rabat, emblème). */
function PackBox() {
  return (
    <>
      <span class="pack-flap" />
      <span class="pack-suits">♠ ♥ ♣ ♦</span>
      <span class="pack-emblem">♠</span>
      <span class="pack-brand">Road to Vegas</span>
      <span class="pack-title">Cartes bonus</span>
    </>
  );
}

/** Nombre de paquets de cartes à ouvrir. */
/** Pourcentage lisible : 3 %, 0,6 %, 25 %. */
function pctText(part: number): string {
  const v = part * 100;
  const r = v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
  return `${String(r).replace('.', ',')} %`;
}

export function packsToOpen(session: Session): number {
  const s = session.state;
  return s.offreCartes ? 1 + s.cartesEnAttente : 0;
}

type PackStage = 'ferme' | 'ouverture' | 'revele' | 'choisi';

/** Onglet Cartes, en plein écran : paquets à ouvrir, puis toute la collection (cartes, traits, Réputation). */
function Cards({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const [stage, setStage] = useState<PackStage>('ferme');
  const [shown, setShown] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  // change à chaque « Changer les cartes » : les cartes se retournent de nouveau
  const [nouveau, setNouveau] = useState(0);
  const packs = packsToOpen(session);
  const next = nextMilestone(s, c);
  // pas de paquet à ouvrir : on peut en acheter un avec des gemmes (même article que dans le magasin)
  const paquetEnVente = magasinOuvert(s) ? c.magasin.articles.find((a) => a.effet.type === 'paquet') : undefined;
  const owned = trierCartes(s.cartes.map((id) => c.cartes[id]).filter((k): k is CarteDef => !!k));
  const traits = s.meta.traits.map((id) => c.traits[id]).filter((t): t is TraitDef => !!t);
  const arbre = Object.entries(s.meta.arbre)
    .map(([id, n]) => ({ def: c.arbre[id], n }))
    .filter((x): x is { def: NoeudDef; n: number } => !!x.def && x.n > 0);
  const close = () => {
    if (stage === 'ouverture' || stage === 'choisi') return; // on laisse l'animation finir
    session.panel.set('none');
  };
  const open = () => {
    if (!s.offreCartes) return;
    setShown([...s.offreCartes]);
    setChosen(null);
    setStage('ouverture');
    session.packOpened();
    setTimeout(() => setStage('revele'), 1100);
  };
  // bouton « Ouvrir le paquet » de la fenêtre du milieu de l'écran : on l'ouvre tout de suite
  useEffect(() => {
    if (session.ouvrirPaquet) {
      session.ouvrirPaquet = false;
      open();
    }
  }, []);
  const pick = (id: string) => {
    if (stage !== 'revele') return;
    setChosen(id);
    setStage('choisi');
    session.chooseCard(id);
    setTimeout(() => {
      setStage('ferme');
      setShown([]);
      setChosen(null);
    }, 1400);
  };
  return (
    <div class="fullscreen" role="dialog" aria-label="Cartes">
      <header>
        <h2>🃏 Cartes et améliorations</h2>
        <button class="close" onClick={close} aria-label="Fermer" data-testid="fermer-cartes">
          ✕
        </button>
      </header>
      <div class="fullscreen-body">
        {stage !== 'ferme' ? (
          <section class={`pack-stage ${stage}`}>
            {stage === 'ouverture' && (
              <div class="pack opening" aria-hidden="true">
                <span class="pack-burst" />
                <PackBox />
              </div>
            )}
            {(stage === 'revele' || stage === 'choisi') && (
              <>
                <p class="hint center">{stage === 'revele' ? 'Choisis une carte : elle est à toi pour toujours.' : 'Bon choix !'}</p>
                {stage === 'revele' && !s.tuto && (
                  <Reroll
                    session={session}
                    quoi="cartes"
                    onChange={(moyen) =>
                      void session.changerCartes(moyen).then((ok) => {
                        if (ok && session.state.offreCartes) {
                          setShown([...session.state.offreCartes]);
                          setNouveau((v) => v + 1);
                        }
                      })
                    }
                  />
                )}
                <div class="card-offer reveal" key={nouveau}>
                  {shown.map((id, i) => {
                    const k = c.cartes[id];
                    if (!k) return null;
                    const cls = stage === 'choisi' ? (id === chosen ? 'chosen' : 'gone') : '';
                    return (
                      <div class={`flip ${cls}`} style={{ animationDelay: `${i * 0.18}s` }} key={id}>
                        <CarteVisuelle card={k} content={c} onPick={() => pick(id)} />
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        ) : packs > 0 ? (
          <section class="pack-stage">
            <button class="pack" onClick={open} data-testid="ouvrir-paquet" aria-label="Ouvrir le paquet de cartes">
              <PackBox />
              {packs > 1 && <span class="pack-count">×{packs}</span>}
            </button>
            <p class="hint center">Touche le paquet pour l'ouvrir !</p>
          </section>
        ) : (
          <p class="hint center">
            {next !== null
              ? `Prochain paquet quand tu auras gagné ${formatMoney(next)} dans ce lieu (pour l'instant : ${formatMoney(s.stats.totalEarned)}).`
              : 'Plus de paquet à gagner dans ce lieu. Il faudra déménager !'}
          </p>
        )}
        {stage === 'ferme' && packs === 0 && paquetEnVente && (
          <p class="center">
            <button class={`buy ${s.meta.gemmes >= paquetEnVente.prix ? '' : 'poor'}`} disabled={s.meta.gemmes < paquetEnVente.prix} onClick={() => session.acheterArticle(paquetEnVente.id)} data-testid="acheter-paquet">
              🎴 Acheter un paquet : 💎 {paquetEnVente.prix}
            </button>
            <span class="hint"> Tu as 💎 {s.meta.gemmes}</span>
          </p>
        )}
        <h3>Tes cartes ({owned.length})</h3>
        {owned.length ? (
          <div class="card-grid">
            {owned.map((k) => (
              <CarteVisuelle key={k.id} card={k} content={c} petite />
            ))}
          </div>
        ) : (
          <p class="hint">Aucune pour l'instant. Les cartes se combinent : machines, tables, foule, luxe ou patron, à toi de choisir ta stratégie.</p>
        )}
        <h3>Gardé en déménageant</h3>
        {traits.length || arbre.length ? (
          <div class="card-grid">
            {traits.map((t) => (
              <TraitTile key={t.id} content={session.content} trait={t} />
            ))}
            {arbre.map(({ def, n }) => (
              <div class="bonus-card small reputation" key={def.id}>
                <span class="card-family">⭐ Réputation · {def.branche}</span>
                <b class="card-name">{def.nom}</b>
                <span class="card-effect">{def.effet}</span>
                <span class="rarete">
                  Niveau {n}/{def.niveaux}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p class="hint">Rien encore. En déménageant, tu choisis un trait de patron et tu gagnes de la Réputation (menu Déménager).</p>
        )}
        <h3>Garde-robe du patron</h3>
        <p class="hint">Plus ton casino grandit, plus le patron s'habille… à sa façon.</p>
        <div class="card-grid">
          {c.tenues.map((t) => {
            const on = t.salle <= G.venueOf(s, c).numero;
            const porte = G.tenueOf(s, c)?.id === t.id;
            return (
              <div class={`bonus-card small tenue ${on ? '' : 'locked'} ${porte ? 'worn' : ''}`} key={t.id} data-testid={`tenue-${t.id}`}>
                <CharThumb src={`${BASE}assets/characters/patron/${t.id}.png`} />
                <b class="card-name">{t.nom}</b>
                <span class="card-flavor">{on ? t.description : `Débloquée dans la salle ${t.salle}.`}</span>
                {porte && <span class="rarete">Portée</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function duree(sec: number): string {
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/** Déménagement, en plein écran : conditions, choix du trait (à côté des cartes qu'on a déjà), Réputation. */
function Move({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const [tab, setTab] = useState<'demenager' | 'reputation'>('demenager');
  const [trait, setTrait] = useState<string | null>(null);
  const st = moveStatus(s, c);
  const v = G.venueOf(s, c);
  const offer = s.meta.offreTraits ?? [];
  const needTrait = offer.length > 0;
  const traits = s.meta.traits.map((id) => c.traits[id]).filter((t): t is TraitDef => !!t);
  const owned = trierCartes(s.cartes.map((id) => c.cartes[id]).filter((k): k is CarteDef => !!k));
  const hired = s.staff.length;
  return (
    <div class="fullscreen move" role="dialog" aria-label="Déménager">
      <header>
        <h2>🚚 Déménager</h2>
        <button class="close" onClick={() => session.panel.set('none')} aria-label="Fermer" data-testid="fermer-demenager">
          ✕
        </button>
      </header>
      <div class="fullscreen-body">
        <div class="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'demenager'} class={tab === 'demenager' ? 'on' : ''} onClick={() => setTab('demenager')}>
            🚚 Prochain lieu
          </button>
          <button role="tab" aria-selected={tab === 'reputation'} class={tab === 'reputation' ? 'on' : ''} onClick={() => setTab('reputation')} data-testid="onglet-reputation">
            ⭐ Réputation ({s.meta.reputation})
          </button>
        </div>
        {tab === 'demenager' ? (
          !st.next ? (
            <p class="hint">Las Vegas, c'est le bout du voyage : il n'y a pas plus prestigieux ! Profite du Mirage Doré.</p>
          ) : (
            <>
              <p class="hint">
                <b>{st.next.nom}</b> : clientèle jusqu'à {st.next.qualiteMax} étoile{st.next.qualiteMax > 1 ? 's' : ''}, revenus ×{st.next.multiplicateur}, de
                nouveaux jeux et de nouveaux clients.
              </p>
              <ul class="conditions">
                <li class={st.moneyOk ? 'ok' : 'ko'}>
                  {st.moneyOk ? '✔' : '✘'} Bail du nouveau lieu : {formatMoney(st.bail)} (tu as {formatMoney(s.money)})
                </li>
              </ul>
              <div class="move-summary">
                <div>
                  <h3>Tu perds</h3>
                  <p>
                    Ton argent, tes {s.equipment.length} équipements et tes {hired} employé{hired > 1 ? 's' : ''}.
                  </p>
                </div>
                <div>
                  <h3>Tu gardes</h3>
                  <p>
                    Ta collection de clients, tes cartes bonus, ta Réputation et son arbre, tes traits de patron.
                    <br />
                    <b>+{st.reputation} points de Réputation</b> en partant (plus tu gagnes ici, plus tu en as).
                  </p>
                </div>
              </div>
              {needTrait && (
                <>
                  <h3>Choisis ton trait de patron (carte d'héritage, gardée pour toujours)</h3>
                  <p class="hint">Regarde plus bas tes cartes bonus et tes traits : choisis celui qui va le mieux avec.</p>
                  <div class="card-offer">
                    {offer.map((id) => {
                      const t = c.traits[id];
                      return t ? <TraitTile key={id} content={session.content} trait={t} selected={trait === id} onPick={() => setTrait(id)} /> : null;
                    })}
                  </div>
                  {!s.tuto && <Reroll session={session} quoi="traits" onChange={(moyen) => void session.changerTraits(moyen).then((ok) => ok && setTrait(null))} />}
                </>
              )}
              <button class="big-action primary" disabled={!st.ok || (needTrait && !trait)} onClick={() => session.demenager(trait)} data-testid="btn-demenager-go">
                {!st.ok ? 'Pas encore prêt' : needTrait && !trait ? 'Choisis un trait' : `Déménager vers « ${st.next.nom} »`}
              </button>
            </>
          )
        ) : (
          <Reputation session={session} />
        )}
        <h3>Tes cartes bonus ({owned.length})</h3>
        {owned.length ? (
          <div class="card-grid">
            {owned.map((k) => (
              <CarteVisuelle key={k.id} card={k} content={c} petite />
            ))}
          </div>
        ) : (
          <p class="hint">Aucune pour l'instant : on en gagne dans les paquets.</p>
        )}
        <h3>Tes traits de patron ({traits.length})</h3>
        {traits.length ? (
          <div class="card-grid">
            {traits.map((t) => (
              <TraitTile key={t.id} content={session.content} trait={t} />
            ))}
          </div>
        ) : (
          <p class="hint">Aucun encore : ce sera ton premier.</p>
        )}
        {s.meta.historique.length > 0 && (
          <p class="hint small">
            Tu as quitté :{' '}
            {s.meta.historique.map((h, i) => (
              <span key={i}>
                {i > 0 && ', '}
                {c.venues[h.lieu]?.nom ?? h.lieu} après {duree(h.duree)} ({formatMoney(h.gagne)} gagnés)
              </span>
            ))}
            . Ici depuis {duree(s.time - s.meta.arriveeLieu)}, dans « {v.nom} ».
          </p>
        )}
      </div>
    </div>
  );
}

function Reputation({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const branches = new Map<string, NoeudDef[]>();
  for (const n of Object.values(c.arbre)) branches.set(n.branche, [...(branches.get(n.branche) ?? []), n]);
  return (
    <>
      <p class="hint">
        Tu as <b>{s.meta.reputation} point{s.meta.reputation > 1 ? 's' : ''} de Réputation</b>. On en gagne à chaque déménagement. Ce que tu achètes ici reste
        pour toujours, dans tous les lieux.
      </p>
      <div class="tree">
        {[...branches].map(([b, nodes]) => (
          <div class="tree-branch" key={b}>
            <h3>{b}</h3>
            {nodes.map((n) => {
              const lvl = nodeLevel(s, n.id);
              const state = nodeState(s, n);
              return (
                <div class={`tree-node ${state}`} key={n.id}>
                  <b>{n.nom}</b>
                  <span>{n.effet}</span>
                  <span class="dim-text">
                    Niveau {lvl}/{n.niveaux}
                    {n.requis && state === 'bloque' && ` · après « ${c.arbre[n.requis]?.nom ?? n.requis} »`}
                  </span>
                  {state !== 'max' && (
                    <button disabled={state !== 'achetable'} onClick={() => session.buyNode(n.id)} data-testid={`noeud-${n.id}`}>
                      {state === 'bloque' ? '🔒' : `${n.cout} ⭐`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}

function BuildBar({ session }: { session: Session }) {
  const b = useStore(session.build);
  const s = session.state;
  const c = session.content;
  const fillPct = Math.round(G.fill(s, c) * 100);
  if (b.mode === 'place') {
    const def = c.equipment[b.defId]!;
    const price = b.movingUid ? 0 : session.priceOf(b.defId);
    return (
      <div class="buildbar">
        <div class="build-info">
          <b>{def.nom}</b>
          <span class={b.check.ok ? 'ok' : 'bad'}>
            {!b.check.ok
              ? b.check.reason
              : b.movingUid === null
                ? formatMoney(price)
                : def.categorie === 'deco'
                  ? decoStats(def, G.decoMult(s, c), G.mods(s, c).bar)
                      .map((e) => `${c.statistiques[e.stat].emoji} ${e.valeur}`)
                      .join(' · ')
                  : G.layoutBonus(s, c, b.movingUid).labels.map((l) => l.texte).join(' · ') || 'Fais-le glisser, puis Poser (gratuit)'}
          </span>
        </div>
        {peutPivoter(def) && (
          <button onClick={() => session.rotateGhost()} data-testid="btn-rotate">
            <span class="ico">↻</span>Pivoter
          </button>
        )}
        {b.movingUid !== null && <MovingSell session={session} uid={b.movingUid} />}
        <button class="primary" disabled={!b.check.ok} onClick={() => session.confirmPlace()} data-testid="btn-poser">
          <span class="ico">✔</span>Poser
        </button>
        <button onClick={() => session.cancelPlace()} data-testid="btn-annuler">
          {b.poses ? (
            <>
              <span class="ico">✔</span>Terminé ({b.poses})
            </>
          ) : (
            <>
              <span class="ico">✕</span>Annuler
            </>
          )}
        </button>
      </div>
    );
  }
  if (b.mode !== 'select') return null;
  return (
    <div class="buildbar">
      <div class="build-info">
        <b>Aménagement</b>
        <span>Touche un objet · salle remplie à {fillPct} %</span>
      </div>
      <button onClick={() => session.panel.set('boutique')}>
        <span class="ico">🛒</span>Acheter
      </button>
      <button class="primary" onClick={() => session.closeBuild()} data-testid="btn-fin-amenager">
        <span class="ico">✔</span>Terminer
      </button>
    </div>
  );
}

/** Revendre l'objet qu'on est en train de déplacer. */
function MovingSell({ session, uid }: { session: Session; uid: number }) {
  const e = session.state.equipment.find((q) => q.uid === uid);
  // les tables à boissons offertes restent dans la salle
  return e && !session.content.equipment[e.defId]?.deBase ? <SellButton session={session} uid={uid} value={G.resaleValue(e)} /> : null;
}

function SellButton({ session, uid, value }: { session: Session; uid: number; value: number }) {
  const [confirm, setConfirm] = useState(false);
  if (!confirm)
    return (
      <button onClick={() => setConfirm(true)}>
        <span class="ico">💸</span>Revendre
      </button>
    );
  return (
    <button class="danger" onClick={() => session.sell(uid)}>
      <span class="ico">💸</span>Sûr ? +{formatMoney(value)}
    </button>
  );
}

function Options({ session }: { session: Session }) {
  const settings = useStore(session.settings);
  const [code, setCode] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  return (
    <Panel title="Options" onClose={() => session.panel.set('none')}>
      <label class="toggle">
        <input type="checkbox" checked={settings.son} onChange={(e) => session.setSettings({ son: e.currentTarget.checked })} />
        Sons
      </label>
      <label class="toggle">
        <input type="checkbox" checked={settings.musique} onChange={(e) => session.setSettings({ musique: e.currentTarget.checked })} data-testid="opt-musique" />
        Musique (une petite mélodie par lieu)
      </label>
      <label class="toggle">
        <input type="checkbox" checked={settings.vibrations} onChange={(e) => session.setSettings({ vibrations: e.currentTarget.checked })} />
        Vibrations
      </label>
      {session.state.meta.fin && (
        <button onClick={() => (session.panel.set('none'), session.fin.set(true))} data-testid="btn-revoir-fin">
          🏆 Revoir l'écran de fin du voyage
        </button>
      )}
      <h3>Sauvegarde</h3>
      <p class="hint">La partie se sauvegarde toute seule. Pour la transférer sur un autre appareil, copie ce code puis colle-le là-bas.</p>
      <div class="row">
        <button
          onClick={() => {
            const c = session.exportCode();
            setCode(c);
            navigator.clipboard?.writeText(c).then(
              () => session.toast('Code copié !', 'succes'),
              () => undefined,
            );
          }}
          data-testid="btn-export"
        >
          Exporter
        </button>
        <button onClick={() => code.trim() && session.importCode(code) && session.panel.set('none')} data-testid="btn-import">
          Importer
        </button>
      </div>
      <textarea
        value={code}
        onInput={(e) => setCode(e.currentTarget.value)}
        placeholder="Colle ici un code de sauvegarde (CAVE1:…)"
        rows={4}
        spellcheck={false}
        data-testid="save-code"
      />
      <h3>Recommencer</h3>
      {!confirmReset ? (
        <>
          <button onClick={() => setConfirmReset(true)}>Nouvelle partie…</button>
          <p class="hint small">Ta partie actuelle est gardée en copie sur cet appareil.</p>
        </>
      ) : (
        <div class="row">
          <button
            class="danger"
            onClick={() => {
              session.panel.set('none');
              session.nouvellePartieHistoire();
            }}
            data-testid="options-nouvelle-oui"
          >
            Oui, recommencer
          </button>
          <button onClick={() => setConfirmReset(false)}>Non</button>
        </div>
      )}
      <p class="hint small">Aucun argent réel, aucune publicité. Bon jeu, patron !</p>
    </Panel>
  );
}

/** Ancienne partie d'avant les grandes retouches : on explique pourquoi une nouvelle partie commence. */
function RedemarrageModal({ session }: { session: Session }) {
  const open = useStore(session.redemarrage);
  if (!open) return null;
  const close = () => session.redemarrage.set(false);
  return (
    <div class="panel-backdrop center">
      <section class="panel popup" role="dialog" aria-label="Nouvelle partie" data-testid="redemarrage">
        <div class="popup-icon">🏚️</div>
        <h2>Nouvelle partie !</h2>
        <p>Le jeu a beaucoup changé : nouveaux lieux, salles redessinées, plus de gérant ni d'imprévus. Ton ancienne partie ne peut plus continuer, alors tu repars de la cave.</p>
        <p class="hint">Ton ancienne partie n'est pas effacée : elle est gardée en copie sur cet appareil.</p>
        <button class="big-action primary" onClick={close} data-testid="redemarrage-ok">
          C'est parti !
        </button>
      </section>
    </div>
  );
}

function NouveautesModal({ session }: { session: Session }) {
  const text = useStore(session.nouveautes);
  const absence = useStore(session.absence);
  if (!text || absence) return null;
  return (
    <div class="panel-backdrop center">
      <section class="panel popup" role="dialog" aria-label="Du nouveau" data-testid="nouveautes">
        <div class="popup-icon">📦</div>
        <h2>Du nouveau !</h2>
        <p>{text}</p>
        <button class="big-action primary" onClick={() => session.nouveautes.set(null)} data-testid="nouveautes-ok">
          D’accord
        </button>
      </section>
    </div>
  );
}

function AbsenceModal({ session }: { session: Session }) {
  const a = useStore(session.absence);
  if (!a) return null;
  const close = () => session.absence.set(null);
  const limite = a.comptees < a.secondes;
  return (
    <div class="panel-backdrop center" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <section class="panel absence" role="dialog" aria-label="Pendant ton absence" data-testid="absence">
        <h2>Pendant ton absence…</h2>
        <p>Tu es parti {duree(a.secondes)}.</p>
        {a.gain > 0 ? (
          <>
            <p class="absence-gain">+{formatMoney(a.gain)}</p>
            <p class="hint">
              Tes caissiers ont continué de ramasser ({Math.round((100 * a.gain) / Math.max(1e-9, a.revenu * a.comptees))} % du rythme habituel)
              {limite && `, sur ${duree(a.comptees)} au plus`}.
            </p>
          </>
        ) : (
          <p class="hint">Personne n'a ramassé l'argent. Embauche un caissier : il continuera pendant que tu n'es pas là.</p>
        )}
        <button class="big-action" onClick={close} data-testid="absence-ok">
          {a.gain > 0 ? 'Merci, l’équipe !' : 'D’accord'}
        </button>
      </section>
    </div>
  );
}

/** Fenêtre au milieu de l'écran : « Tu peux déménager ! » ou « Veuillez ouvrir votre paquet ». */
function PopupWindow({ session }: { session: Session }) {
  const p = useStore(session.popup);
  if (!p) return null;
  const non = () => session.answerPopup(false);
  const next = p === 'demenager' ? moveStatus(session.state, session.content).next : null;
  return (
    <div class="panel-backdrop center" onPointerDown={(e) => e.target === e.currentTarget && non()}>
      <section class="panel popup" role="dialog" aria-label={p === 'demenager' ? 'Tu peux déménager' : 'Paquet de cartes'} data-testid={`popup-${p}`}>
        {p === 'demenager' ? (
          <>
            <div class="popup-icon">🚚</div>
            <h2>Tu peux déménager !</h2>
            {next && (
              <p>
                « {next.nom} » t'attend : clientèle plus riche, revenus ×{next.multiplicateur}, nouveaux jeux et nouveaux clients.
              </p>
            )}
            <p class="hint">Tu peux aussi rester ici : plus tu gagnes avant de partir, plus tu emportes de Réputation. Le bouton Déménager reste en haut.</p>
          </>
        ) : (
          <>
            <div class="popup-pack">
              <div class="pack mini">
                <PackBox />
              </div>
            </div>
            <h2>Veuillez ouvrir votre paquet</h2>
            <p class="hint">Un paquet de cartes bonus gratuit, gagné en faisant tourner ton casino.</p>
          </>
        )}
        <div class="row">
          <button class="big-action primary" onClick={() => session.answerPopup(true)} data-testid="popup-oui">
            {p === 'demenager' ? 'Déménager maintenant' : 'Ouvrir le paquet'}
          </button>
          <button class="big-action ghost" onClick={non} data-testid="popup-non">
            {p === 'demenager' ? 'Continuer ici' : 'Plus tard'}
          </button>
        </div>
      </section>
    </div>
  );
}

function Toasts({ session }: { session: Session }) {
  const list = useStore(session.toasts);
  return (
    <div class="toasts">
      {list.map((t) => (
        <div key={t.id} class={`toast ${t.kind}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
