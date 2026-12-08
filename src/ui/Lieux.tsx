// Interface des lieux 3 à 6 : mécanique du lieu (jauge, minuteur), effets en cours, demandes à choix, spectacles.
// Rien n'est bloquant : le jeu continue pendant qu'une demande attend, et le choix par défaut s'applique tout seul.
import { useState } from 'preact/hooks';
import type { Session } from '../app/session.ts';
import { formatMoney } from '../sim/format.ts';
import * as G from '../sim/game.ts';
import { demandeDef, spectacleBlocked, spectaclePrice } from '../sim/mecaniques.ts';
import { useStore } from './hooks.ts';

/** 75 → « 1:15 ». */
export function mmss(sec: number): string {
  const t = Math.max(0, Math.ceil(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** Colonne à gauche, sous le bandeau : mécanique du lieu et effets en cours. */
export function StatusColumn({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const m = G.venueOf(s, c).mecanique;
  const [open, setOpen] = useState(false);
  const effets = s.effets.filter((e) => !e.id.startsWith('meca#'));
  if (!m && !effets.length) return null;
  let chip: preact.ComponentChildren = null;
  let k = 0;
  if (m?.type === 'fete') {
    k = s.meca.enCours > 0 ? s.meca.enCours / m.duree : s.meca.jauge / m.clientsParFete;
    chip = s.meca.enCours > 0 ? <>🎉 C'est la fête ! {mmss(s.meca.enCours)}</> : <>🎉 Fête au village : {s.meca.jauge}/{m.clientsParFete}</>;
  } else if (m?.type === 'parrain') {
    k = s.meca.faveurs / m.faveursPourCadeau;
    chip = (
      <>
        🤵 Faveurs au parrain : {s.meca.faveurs}/{m.faveursPourCadeau}
      </>
    );
  } else if (m?.type === 'pointe') {
    k = s.meca.enCours > 0 ? s.meca.enCours / m.duree : 1 - s.meca.timer / m.periode;
    chip = s.meca.enCours > 0 ? <>🚇 Heure de pointe ! {mmss(s.meca.enCours)}</> : <>🚇 Heure de pointe dans {mmss(s.meca.timer)}</>;
  } else if (m?.type === 'spectacle') {
    const sp = m.spectacles.find((q) => q.id === s.meca.dernier);
    k = s.meca.enCours > 0 && sp ? s.meca.enCours / sp.duree : 1 - s.meca.timer / m.recharge;
    chip =
      s.meca.enCours > 0 ? (
        <>
          {sp?.icone ?? '🎤'} {sp?.nom ?? 'Spectacle'} : {mmss(s.meca.enCours)}
        </>
      ) : s.meca.timer > 0 ? (
        <>🎤 Prochain spectacle dans {mmss(s.meca.timer)}</>
      ) : (
        <>🎤 Lancer un spectacle !</>
      );
  }
  const actif = (m?.type === 'fete' || m?.type === 'pointe' || m?.type === 'spectacle') && s.meca.enCours > 0;
  const pret = m?.type === 'spectacle' && s.meca.enCours <= 0 && s.meca.timer <= 0;
  return (
    <div class="status-col">
      {m && (
        <button
          class={`meca-chip ${actif ? 'actif' : ''} ${pret ? 'pret pulse' : ''}`}
          onClick={() => (m.type === 'spectacle' ? session.panel.set('spectacles') : setOpen(!open))}
          data-testid="meca"
        >
          <span>{chip}</span>
          <span class="meca-bar">
            <span style={{ width: `${Math.round(Math.min(1, Math.max(0, k)) * 100)}%` }} />
          </span>
          {open && <span class="meca-pop">{m.description}</span>}
        </button>
      )}
      {effets.map((e) => (
        <div key={e.id} class={`effet-chip ${e.bon ? 'bon' : 'mauvais'}`} title={e.nom}>
          {e.icone} {e.nom} · {mmss(e.reste)}
        </div>
      ))}
    </div>
  );
}

function guillemets(t: string): string {
  return t.startsWith('«') ? t : `« ${t} »`;
}

/** Carte en bas à droite : un événement ou une faveur du parrain, avec ses choix. Le jeu continue pendant ce temps. */
export function DemandeCard({ session }: { session: Session }) {
  useStore(session.version);
  const s = session.state;
  const def = demandeDef(s, session.content);
  const d = s.demande;
  if (!def || !d) return null;
  return (
    <section class={`demande ${d.source}`} role="dialog" aria-label={def.titre} data-testid="demande">
      <h3>
        {def.icone ?? '❗'} {def.titre}
      </h3>
      <p>{def.texte}</p>
      <div class="demande-choix">
        {def.choix.map((ch, i) => (
          <button key={i} onClick={() => session.answerDemande(i)} data-testid={`choix-${i}`} class={i === def.defaut ? 'defaut' : ''}>
            {ch.texte}
          </button>
        ))}
      </div>
      <div class="demande-temps">
        <span style={{ width: `${Math.round((d.reste / d.duree) * 100)}%` }} />
      </div>
      <p class="dim-text">Sans réponse dans {Math.ceil(d.reste)} s : {guillemets(def.choix[def.defaut]?.texte ?? '')}</p>
    </section>
  );
}

/** Las Vegas : choisir un spectacle à lancer. */
export function Spectacles({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const m = G.venueOf(s, c).mecanique;
  if (m?.type !== 'spectacle') return null;
  const blocked = spectacleBlocked(s, c);
  return (
    <div class="panel-backdrop" onPointerDown={(e) => e.target === e.currentTarget && session.panel.set('none')}>
      <section class="panel" role="dialog" aria-label={m.nom}>
        <header>
          <h2>🎤 {m.nom}</h2>
          <button class="close" onClick={() => session.panel.set('none')} aria-label="Fermer">
            ✕
          </button>
        </header>
        <div class="panel-body">
          <p class="hint">{m.description}</p>
          {blocked && <p class="hint warn">{blocked}.</p>}
          {m.spectacles.map((sp) => {
            const price = spectaclePrice(s, c, sp);
            const can = !blocked && s.money >= price;
            return (
              <article class="card" key={sp.id}>
                <div class="thumb emoji">{sp.icone}</div>
                <div class="card-main">
                  <h3>{sp.nom}</h3>
                  <p class="desc">{sp.description}</p>
                  <p class="stats">Dure {mmss(sp.duree)}</p>
                </div>
                <button class={`buy ${can ? '' : 'disabled'}`} onClick={() => session.launchSpectacle(sp.id)} data-testid={`spectacle-${sp.id}`}>
                  {formatMoney(price)}
                </button>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
