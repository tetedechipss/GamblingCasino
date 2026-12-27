// Par-dessus une cinématique : le bouton « Passer » (avec confirmation). Le décor, les personnages et les bulles
// sont dessinés par la scène « cine » de Phaser (src/game/cinematique.ts).
import { useState } from 'preact/hooks';
import type { Session } from '../app/session.ts';
import { useStore } from './hooks.ts';

export function Cinematique({ session }: { session: Session }) {
  const [confirmer, setConfirmer] = useState(false);
  const vitesse = useStore(session.cineVitesse);
  const demander = (oui: boolean) => {
    setConfirmer(oui);
    session.cinePause.set(oui);
  };
  return (
    <div class="cine-couche" data-testid="cine">
      {!confirmer && (
        <button class={`cine-accelerer ${vitesse > 1 ? 'on' : ''}`} onClick={() => session.cineVitesse.set(vitesse > 1 ? 1 : 2)} aria-pressed={vitesse > 1} data-testid="cine-accelerer">
          ⏩ Accélérer ×2
        </button>
      )}
      {!confirmer && (
        <button class="cine-passer" onClick={() => demander(true)} data-testid="cine-passer">
          Passer ⏭
        </button>
      )}
      {confirmer && (
        <div class="panel-backdrop center">
          <section class="panel popup cine-confirme" role="dialog" aria-label="Passer la cinématique" data-testid="cine-confirme">
            <p>Passer la cinématique ?</p>
            <div class="row">
              <button class="primary" onClick={() => (setConfirmer(false), session.cinePause.set(false), session.cinePasser.set(session.cinePasser.get() + 1))} data-testid="cine-passer-oui">
                Oui, passer
              </button>
              <button onClick={() => demander(false)} data-testid="cine-passer-non">
                Non, continuer
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
