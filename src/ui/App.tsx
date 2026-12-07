// Interface en HTML par-dessus le jeu : bandeau, menus, aménagement.
import { useState } from 'preact/hooks';
import type { Session } from '../app/session.ts';
import { formatMoney, formatNumber } from '../sim/format.ts';
import * as G from '../sim/game.ts';
import type { EquipmentDef, ZoneDef } from '../sim/types.ts';
import { useStore } from './hooks.ts';

export function App({ session }: { session: Session }) {
  useStore(session.version);
  const panel = useStore(session.panel);
  const build = useStore(session.build);
  return (
    <>
      <Hud session={session} />
      {build.mode === 'off' && <MenuBar session={session} />}
      {build.mode !== 'off' && <BuildBar session={session} />}
      {panel === 'boutique' && <Shop session={session} />}
      {panel === 'employes' && <Staff session={session} />}
      {panel === 'options' && <Options session={session} />}
      <Toasts session={session} />
      <div class="rotate-hint">
        <div class="rotate-phone">📱</div>
        <p>Tourne ton téléphone</p>
        <small>Le casino se gère à l'horizontale.</small>
      </div>
    </>
  );
}

function Hud({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const q = G.quality(s, c);
  const obj = c.objectives[s.objectiveIndex];
  const [showStars, setShowStars] = useState(false);
  return (
    <div class="hud">
      <div class="hud-block">
        <div class="hud-money" data-testid="money">{formatMoney(s.money)}</div>
        <div class="hud-rate">+{formatNumber(s.stats.incomeRate)} $/s</div>
      </div>
      <button class="hud-stars" onClick={() => setShowStars(!showStars)} aria-label="Qualité de la clientèle">
        {'★'.repeat(q.stars)}
        <span class="dim">{'★'.repeat(Math.max(0, 5 - q.stars))}</span>
        {showStars && (
          <div class="stars-pop">
            <b>Qualité de la clientèle : {q.stars}/5</b>
            <br />
            {q.limite} Déménage pour viser plus haut.
          </div>
        )}
      </button>
      {obj && (
        <div class="hud-objective" data-testid="objective">
          <span class="obj-label">Objectif</span> {obj.texte}
        </div>
      )}
    </div>
  );
}

function MenuBar({ session }: { session: Session }) {
  const open = (p: 'boutique' | 'employes' | 'options') => session.panel.set(session.panel.get() === p ? 'none' : p);
  return (
    <nav class="menubar">
      <button onClick={() => open('boutique')} data-testid="btn-boutique">
        <span class="ico">🛒</span>Boutique
      </button>
      <button onClick={() => open('employes')} data-testid="btn-employes">
        <span class="ico">👔</span>Employés
      </button>
      <button onClick={() => session.openBuild()} data-testid="btn-amenager">
        <span class="ico">🔨</span>Aménager
      </button>
      <button onClick={() => open('options')} data-testid="btn-options">
        <span class="ico">⚙️</span>Options
      </button>
    </nav>
  );
}

function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: preact.ComponentChildren }) {
  return (
    <div class="panel-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <section class="panel" role="dialog" aria-label={title}>
        <header>
          <h2>{title}</h2>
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
  const file = def.imagesParRotation?.[0] ?? def.image;
  return <div class="thumb">{file && <img src={`${BASE}assets/equipment/${file}`} alt="" draggable={false} />}</div>;
}

/** Premier dessin du personnage (image simple 32×32 ou planche 128×96), agrandi ×2. */
function CharThumb({ image }: { image: string }) {
  return (
    <div class="thumb thumb-char">
      <img
        src={`${BASE}assets/characters/${image}`}
        alt=""
        draggable={false}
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

function Shop({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const zones = G.venueOf(s, c).zones.filter((z) => z.prix > 0);
  return (
    <Panel title="Boutique" onClose={() => session.panel.set('none')}>
      {session.shopItems().map((d) => {
        const price = session.priceOf(d.id);
        const owned = G.countOwned(s, d.id);
        const can = s.money >= price;
        return (
          <article class="card" key={d.id}>
            <EquipmentThumb def={d} />
            <div class="card-main">
              <h3>{d.nom}</h3>
              <p class="desc">{d.description}</p>
              <p class="stats">
                {d.places.length} place{d.places.length > 1 ? 's' : ''} · {formatNumber(d.revenuParPlace)} $/s par place
                {d.croupier ? ' · il faut un croupier' : ' · tourne toute seule'}
                {owned > 0 && <> · possédé : {owned}</>}
              </p>
            </div>
            <button class={`buy ${can ? '' : 'disabled'}`} onClick={() => session.startPlacing(d.id)} data-testid={`buy-${d.id}`}>
              {formatMoney(price)}
            </button>
          </article>
        );
      })}
      <p class="hint">Après l'achat, touche la salle pour choisir l'emplacement, puis « Poser ».</p>
      {zones.length > 0 && <h3>Agrandir la cave</h3>}
      {zones.map((z) => {
        const owned = G.zoneOwned(s, z);
        const available = G.zoneAvailable(s, c, z);
        const can = available && s.money >= z.prix;
        return (
          <article class={`card ${owned ? 'done' : ''}`} key={z.id}>
            <ZoneMap session={session} zone={z} />
            <div class="card-main">
              <h3>{z.nom}</h3>
              <p class="desc">{z.description}</p>
              <p class="stats">
                {z.largeur}×{z.hauteur} cases
                {!owned && !available && ' · achète d’abord une cave qui la touche'}
              </p>
            </div>
            {owned ? (
              <span class="owned-tag">À toi</span>
            ) : (
              <button
                class={`buy ${can ? '' : 'disabled'}`}
                onClick={() => (available ? session.buyZone(z.id) : session.toast('Achète d’abord une cave qui la touche', 'erreur'))}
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
    <Panel title="Employés" onClose={() => session.panel.set('none')}>
      {Object.values(c.staff).map((d) => {
        const count = G.staffCount(s, d.id);
        const max = G.staffMax(s, c, d);
        const price = G.hirePrice(s, c, d.id);
        const full = count >= max;
        const lvl = G.staffLevel(s, d.id);
        const up = G.staffUpgradePrice(s, c, d.id);
        const lvlMax = !Number.isFinite(up);
        return (
          <article class="card card-staff" key={d.id}>
            <CharThumb image={d.image} />
            <div class="card-main">
              <h3>
                {d.nom} {count > 0 && <span class="lvl">niv. {lvl}</span>}
              </h3>
              <p class="desc">{d.description}</p>
              <p class="stats">
                {d.tache === 'distribuer'
                  ? `${count} / ${max} (un par table)`
                  : count > 0
                    ? 'Embauché'
                    : 'Un seul suffit'}
                {count > 0 && <> · vitesse {formatNumber(G.staffSpeed(s, c, d.id))} cases/s</>}
                {count > 0 && lvl > 1 && d.bonusRevenuParNiveau > 0 && <> · +{Math.round(d.bonusRevenuParNiveau * (lvl - 1) * 100)} % de revenu</>}
              </p>
              <p class="stats dim">Embauché une fois pour toutes, sans salaire.</p>
            </div>
            <div class="buttons">
              {!full && (
                <button class={`buy ${s.money >= price ? '' : 'disabled'}`} onClick={() => session.hire(d.id)} data-testid={`hire-${d.id}`}>
                  Embaucher
                  <br />
                  {formatMoney(price)}
                </button>
              )}
              {full && d.tache === 'distribuer' && <span class="owned-tag small">Achète une table pour en avoir un de plus</span>}
              {count > 0 && (
                <button class={`buy ${lvlMax || s.money < up ? 'disabled' : ''}`} onClick={() => !lvlMax && session.upgradeStaff(d.id)}>
                  {lvlMax ? 'Niveau max' : <>Améliorer<br />{formatMoney(up)}</>}
                </button>
              )}
            </div>
          </article>
        );
      })}
      <p class="hint">Sans croupier, c'est toi qui distribues : va sur le tapis vert derrière la table.</p>
    </Panel>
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
          <span class={b.check.ok ? 'ok' : 'bad'}>{b.check.ok ? (b.movingUid ? 'Déplacement gratuit' : formatMoney(price)) : b.check.reason}</span>
        </div>
        <button onClick={() => session.rotateGhost()} data-testid="btn-rotate">
          <span class="ico">↻</span>Pivoter
        </button>
        <button class="primary" disabled={!b.check.ok} onClick={() => session.confirmPlace()} data-testid="btn-poser">
          <span class="ico">✔</span>Poser
        </button>
        <button onClick={() => session.cancelPlace()}>
          <span class="ico">✕</span>Annuler
        </button>
      </div>
    );
  }
  if (b.mode !== 'select') return null;
  const e = b.selectedUid !== null ? s.equipment.find((q) => q.uid === b.selectedUid) : undefined;
  const def = e && c.equipment[e.defId];
  return (
    <div class="buildbar">
      <div class="build-info">
        <b>{def ? def.nom : 'Aménagement'}</b>
        <span>{def ? 'Que faire de cet objet ?' : `Touche un objet pour le modifier · salle remplie à ${fillPct} %`}</span>
      </div>
      {e && def && (
        <>
          <button onClick={() => session.startMove(e.uid)} data-testid="btn-move">
            <span class="ico">✥</span>Déplacer
          </button>
          <button onClick={() => session.rotateInPlace(e.uid)}>
            <span class="ico">↻</span>Pivoter
          </button>
          <SellButton session={session} uid={e.uid} value={G.resaleValue(e)} />
        </>
      )}
      {!e && (
        <button onClick={() => session.panel.set('boutique')}>
          <span class="ico">🛒</span>Acheter
        </button>
      )}
      <button class="primary" onClick={() => session.closeBuild()} data-testid="btn-fin-amenager">
        <span class="ico">✔</span>Terminer
      </button>
    </div>
  );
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
        Son
      </label>
      <label class="toggle">
        <input type="checkbox" checked={settings.vibrations} onChange={(e) => session.setSettings({ vibrations: e.currentTarget.checked })} />
        Vibrations
      </label>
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
        <button onClick={() => setConfirmReset(true)}>Nouvelle partie…</button>
      ) : (
        <div class="row">
          <button
            class="danger"
            onClick={() => {
              session.resetGame();
              session.panel.set('none');
            }}
          >
            Oui, tout effacer
          </button>
          <button onClick={() => setConfirmReset(false)}>Non</button>
        </div>
      )}
      <p class="hint small">Aucun argent réel, aucune publicité. Bon jeu, patron !</p>
    </Panel>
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
