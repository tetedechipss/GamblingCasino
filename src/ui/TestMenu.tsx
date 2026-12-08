// Menu de test : UNIQUEMENT pendant le développement (npm run dev), absent de la version en ligne.
// Il ne touche jamais la vraie partie : tout se passe dans une sauvegarde à part (adresse avec ?test).
import { useState } from 'preact/hooks';
import { TEST_SAVE_KEY, type Session } from '../app/session.ts';
import { givePack } from '../sim/cards.ts';
import { formatMoney } from '../sim/format.ts';
import * as G from '../sim/game.ts';
import { revenuRef, triggerEvenement, triggerMecanique } from '../sim/mecaniques.ts';
import { packedPlacement } from '../sim/packing.ts';
import { arriverDirectement, nextVenue } from '../sim/progression.ts';
import type { SimEvent } from '../sim/types.ts';

function urlTest(on: boolean): string {
  const u = new URL(location.href);
  if (on) u.searchParams.set('test', '1');
  else u.searchParams.delete('test');
  return u.toString();
}

export default function TestMenu({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  const test = session.saveKey === TEST_SAVE_KEY;
  const [evId, setEvId] = useState('');
  const close = () => session.panel.set('none');
  const money = (amount: number) => {
    session.state.money += amount;
    session.toast(`+${formatMoney(amount)} (test)`, 'succes');
    session.notify();
  };
  const venues = Object.values(c.venues).sort((a, b) => a.numero - b.numero);
  const next = nextVenue(s, c);
  return (
    <div class="panel-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <section class="panel test-menu" role="dialog" aria-label="Menu de test">
        <header>
          <h2>🧪 Menu de test</h2>
          <button class="close" onClick={close} aria-label="Fermer">
            ✕
          </button>
        </header>
        <div class="panel-body">
          {!test ? (
            <>
              <p class="hint">
                Ce menu n'existe que sur ton ordinateur (il n'est pas dans la version en ligne). Il utilise une <b>sauvegarde à part</b> : ta vraie partie
                n'est jamais touchée.
              </p>
              <button class="big-action primary" onClick={() => location.assign(urlTest(true))} data-testid="test-entrer">
                Passer en mode test
              </button>
            </>
          ) : (
            <>
              <p class="hint">Mode test : sauvegarde séparée. Ta vraie partie t'attend, intacte.</p>
              <h3>Aller dans un lieu</h3>
              <div class="row wrap">
                {venues.map((v) => (
                  <button
                    key={v.id}
                    class={v.id === s.venueId ? 'primary' : ''}
                    onClick={() => {
                      session.replaceState(arriverDirectement(session.state, c, v.id));
                      session.toast(`Test : bienvenue à « ${v.nom} »`, 'succes');
                      close();
                    }}
                    data-testid={`test-lieu-${v.numero}`}
                  >
                    {v.numero}. {v.nom}
                  </button>
                ))}
              </div>
              <h3>Argent (tu as {formatMoney(s.money)})</h3>
              <div class="row wrap">
                <button onClick={() => money(Math.round(revenuRef(s, c) * 60))} data-testid="test-argent-minute">
                  +1 min de revenu
                </button>
                <button onClick={() => money(Math.round(revenuRef(s, c) * 600))}>+10 min de revenu</button>
                <button onClick={() => money(Math.max(1000, Math.round(s.money * 9)))} data-testid="test-argent-x10">
                  ×10
                </button>
                {next && (
                  <button onClick={() => money(next.bail)} data-testid="test-argent-bail">
                    + bail ({formatMoney(next.bail)})
                  </button>
                )}
              </div>
              <h3>Événements</h3>
              <div class="row wrap">
                <select value={evId} onChange={(e) => setEvId(e.currentTarget.value)} data-testid="test-evenement-choix">
                  <option value="">Au hasard</option>
                  {Object.values(c.evenements).map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.icone} {e.titre}
                      {e.lieux ? ` (lieux ${e.lieux.join(', ')})` : ''}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => {
                    const ev: SimEvent[] = [];
                    if (!triggerEvenement(session.state, c, ev, evId || undefined)) session.toast('Une demande attend déjà une réponse', 'erreur');
                    session.pushEvents(ev);
                    close();
                  }}
                  data-testid="test-evenement"
                >
                  Déclencher
                </button>
              </div>
              {G.venueOf(s, c).mecanique && (
                <button
                  onClick={() => {
                    const ev: SimEvent[] = [];
                    triggerMecanique(session.state, c, ev);
                    session.pushEvents(ev);
                    close();
                  }}
                  data-testid="test-mecanique"
                >
                  Déclencher : {G.venueOf(s, c).mecanique!.nom}
                </button>
              )}
              <h3>Divers</h3>
              <div class="row wrap">
                <button
                  onClick={() => {
                    for (let i = 0; i < 60; i++) session.state.fileArrivees.push('*');
                    session.toast('60 clients arrivent (test de performance)', 'succes');
                    close();
                  }}
                  data-testid="test-60-clients"
                >
                  Faire venir 60 clients
                </button>
                <button
                  onClick={() => {
                    const ev: SimEvent[] = [];
                    givePack(session.state, c, ev);
                    session.pushEvents(ev);
                  }}
                >
                  Paquet de cartes
                </button>
                <button
                  onClick={() => {
                    // remplit la salle de jeux (gratuitement) jusqu'au remplissage du déménagement
                    const st = session.state;
                    const ids = Object.values(c.equipment).filter((d) => d.lieux.includes(st.venueId) && d.categorie !== 'deco').map((d) => d.id);
                    for (const z of G.venueOf(st, c).zones) if (!st.zones.includes(z.id)) st.zones.push(z.id);
                    let k = 0;
                    for (let n = 0; n < 200 && G.fill(st, c) < G.venueOf(st, c).remplissageDemenagement; n++) {
                      const spot = packedPlacement(c, G.roomOf(st, c), st.equipment, ids[k++ % ids.length]!);
                      if (!spot) break;
                      st.equipment.push(G.newEquipment(st.nextUid++, spot.defId, spot.x, spot.y, spot.rot, 0));
                    }
                    session.replaceState(st);
                    session.toast(`Salle remplie à ${Math.round(G.fill(st, c) * 100)} % (test)`, 'succes');
                  }}
                  data-testid="test-remplir"
                >
                  Remplir la salle
                </button>
                <button onClick={() => (session.speed = session.speed >= 10 ? 1 : 10)}>Vitesse ×10 / ×1</button>
                <button
                  onClick={() => {
                    session.state.meta.fin ??= { temps: session.state.time, vue: false };
                    close();
                    session.fin.set(true);
                  }}
                  data-testid="test-fin"
                >
                  Voir l'écran de fin
                </button>
              </div>
              <button class="danger" onClick={() => location.assign(urlTest(false))} data-testid="test-quitter">
                Quitter le mode test (retour à ta vraie partie)
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
