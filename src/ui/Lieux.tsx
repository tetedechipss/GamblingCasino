// Interface des lieux 3 à 5 : mécanique du lieu (jauge, minuteur), effets en cours, demandes à choix, spectacles et mariage.
// Rien n'est bloquant : le jeu continue pendant qu'une demande attend, et le choix par défaut s'applique tout seul.
import { useState } from 'preact/hooks';
import type { Session } from '../app/session.ts';
import { formatMoney } from '../sim/format.ts';
import * as G from '../sim/game.ts';
import { demandeDef } from '../sim/mecaniques.ts';
import { bonusSpectacle, lieuAScene, mariageBloque, prixSpectacle, rateCetteFois, sceneOf, spectacleBloque, spectaclesDispo, texteEffets } from '../sim/scene.ts';
import { useStore } from './hooks.ts';

/** 75 → « 1:15 ». */
export function mmss(sec: number): string {
  const t = Math.max(0, Math.ceil(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** Colonne à gauche, sous le bandeau : mécanique du lieu, scène (spectacles, mariage) et effets en cours. */
export function StatusColumn({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const m = G.venueOf(s, c).mecanique;
  const [open, setOpen] = useState(false);
  // le bonus du spectacle est affiché sur la pastille de la scène
  const effets = s.effets.filter((e) => !e.id.startsWith('meca#') && !e.id.startsWith('scene#'));
  const scene = sceneOf(s, c);
  if (!m && !effets.length && !scene) return null;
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
  }
  const actif = m?.type === 'fete' && s.meca.enCours > 0;
  return (
    <div class="status-col">
      {m && (
        <button class={`meca-chip ${actif ? 'actif' : ''}`} onClick={() => setOpen(!open)} data-testid="meca">
          <span>{chip}</span>
          <span class="meca-bar">
            <span style={{ width: `${Math.round(Math.min(1, Math.max(0, k)) * 100)}%` }} />
          </span>
          {open && <span class="meca-pop">{m.description}</span>}
        </button>
      )}
      {scene && <SceneChip session={session} />}
      {effets.map((e) => (
        <div key={e.id} class={`effet-chip ${e.bon ? 'bon' : 'mauvais'}`} title={e.nom}>
          {e.icone} {e.nom} · {mmss(e.reste)}
        </div>
      ))}
    </div>
  );
}

/** Pastille de la scène : spectacle en cours (avec son bonus), repos de la troupe, ou « prêt ! ». Un appui ouvre le menu. */
function SceneChip({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const sc = s.scene;
  const sp = sc?.type === 'spectacle' ? c.scene.spectacles[sc.id] : undefined;
  let chip: preact.ComponentChildren;
  let k: number;
  let etat: 'actif' | 'pret' | '' = '';
  if (sc && sp) {
    k = 1 - sc.t / sc.duree;
    etat = 'actif';
    chip = (
      <>
        {sp.icone} Spectacle : {mmss(sc.duree - sc.t)} · {texteEffets(c, bonusSpectacle(sp, sc.rate).effets)}
      </>
    );
  } else if (s.repos.spectacle > 0) {
    const max = Math.max(1, ...spectaclesDispo(s, c).map((q) => q.repos));
    k = 1 - s.repos.spectacle / max;
    chip = <>🎤 Prochain spectacle dans {mmss(s.repos.spectacle)}</>;
  } else if (sc?.type === 'mariage') {
    k = 0;
    chip = <>🎤 Spectacles après le mariage</>;
  } else {
    k = 1;
    etat = 'pret';
    chip = <>🎤 Lancer un spectacle !</>;
  }
  return (
    <button class={`meca-chip ${etat} ${etat === 'pret' ? 'pulse' : ''}`} onClick={() => session.panel.set('scene')} data-testid="scene-chip">
      <span>{chip}</span>
      <span class="meca-bar">
        <span style={{ width: `${Math.round(Math.min(1, Math.max(0, k)) * 100)}%` }} />
      </span>
    </button>
  );
}

/** Pastille de la zone de mariage (Las Vegas). */
export function MariageChip({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const md = c.scene.mariage;
  const enCours = s.scene?.type === 'mariage';
  const k = enCours ? 1 : 1 - s.repos.mariage / Math.max(1, md.repos);
  const pret = !mariageBloque(s, c);
  const chip = enCours ? <>{md.icone} Mariage en cours…</> : s.repos.mariage > 0 ? <>{md.icone} Prochain mariage dans {mmss(s.repos.mariage)}</> : <>{md.icone} Célébrer un mariage !</>;
  return (
    <button class={`meca-chip ${enCours ? 'actif' : ''} ${pret ? 'pret pulse' : ''}`} onClick={() => session.panel.set('scene')} data-testid="mariage-chip">
      <span>{chip}</span>
      <span class="meca-bar">
        <span style={{ width: `${Math.round(Math.min(1, Math.max(0, k)) * 100)}%` }} />
      </span>
    </button>
  );
}

function guillemets(t: string): string {
  return t.startsWith('«') ? t : `« ${t} »`;
}

/** Carte en bas à droite : une faveur du parrain, avec ses choix. Le jeu continue pendant ce temps. */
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

/** Menu de la scène : choisir un spectacle (ou un mariage à Las Vegas). On y voit la durée, le repos et le bonus. */
export function ScenePanel({ session }: { session: Session }) {
  useStore(session.version);
  const s = session.state;
  const c = session.content;
  const scene = sceneOf(s, c);
  const liste = spectaclesDispo(s, c);
  const sc = s.scene;
  const enCours = sc?.type === 'spectacle' ? c.scene.spectacles[sc.id] : undefined;
  const bloque = spectacleBloque(s, c);
  const close = () => session.panel.set('none');
  return (
    <div class="panel-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <section class="panel scene-panel" role="dialog" aria-label="Spectacles">
        <header>
          <h2>🎤 Spectacles</h2>
          <button class="close" onClick={close} aria-label="Fermer">
            ✕
          </button>
        </header>
        <div class="panel-body">
          {!scene && lieuAScene(s, c) && <p class="hint">Achète d’abord une scène (Boutique, Décoration), puis touche-la pour lancer un spectacle.</p>}
          {sc && enCours && (
            <div class="scene-encours" data-testid="scene-encours">
              <div class="scene-encours-titre">
                {enCours.icone} {enCours.nom}
              </div>
              <div class="scene-encours-temps">Encore {mmss(sc.duree - sc.t)}</div>
              <div class="meca-bar">
                <span style={{ width: `${Math.round((1 - sc.t / sc.duree) * 100)}%` }} />
              </div>
              <div class="scene-encours-bonus">Bonus pour tout le casino : {texteEffets(c, bonusSpectacle(enCours, sc.rate).effets)}</div>
            </div>
          )}
          {scene && bloque && !enCours && <p class="hint warn">{bloque}.</p>}
          {liste.map((sp) => {
            const prix = prixSpectacle(s, c, sp);
            const can = !bloque && s.money >= prix;
            return (
              <article class="card spectacle-card" key={sp.id}>
                <div class="thumb emoji">{sp.icone}</div>
                <div class="card-main">
                  <h3>{sp.nom}</h3>
                  <p class="desc">{sp.description}</p>
                  <p class="stats">
                    {sp.rate ? (
                      <>
                        Réussi : {texteEffets(c, sp.effets)} · Raté : {texteEffets(c, sp.rate.effets)}
                        <br />
                        {rateCetteFois(s, sp) ? 'Cette fois-ci… il va rater ! (une fois sur deux)' : 'Cette fois-ci, il va réussir !'}
                      </>
                    ) : (
                      <>Bonus : {texteEffets(c, sp.effets)}</>
                    )}
                  </p>
                  <p class="stats">
                    ⏱️ Dure {mmss(sp.duree)} · 😴 Repos ensuite {mmss(sp.repos)}
                  </p>
                </div>
                <button
                  class={`buy ${can ? '' : 'disabled'}`}
                  onClick={() => session.lancerSpectacle(sp.id)}
                  data-testid={`spectacle-${sp.id}`}
                  aria-label={`Lancer : ${sp.nom}, cachet ${formatMoney(prix)}`}
                >
                  {formatMoney(prix)}
                </button>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
