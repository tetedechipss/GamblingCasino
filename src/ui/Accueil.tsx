// Page d'accueil : le titre par-dessus le décor animé (dessiné par la scène « cine » de Phaser), puis les boutons
// Continuer (s'il y a une partie), Nouvelle partie et Options.
import { useState } from 'preact/hooks';
import type { Session } from '../app/session.ts';
import { useStore } from './hooks.ts';

export function Accueil({ session }: { session: Session }) {
  const [confirmer, setConfirmer] = useState(false);
  // les Options s'ouvrent par-dessus : les boutons de l'accueil se cachent pour ne pas se mélanger avec elles
  const panelOuvert = useStore(session.panel) !== 'none';
  const h = session.content.histoire;
  const titre = h?.accueil.titre ?? 'Road to Vegas';
  const sous = h?.accueil.sousTitre ?? '';
  const partie = session.aSauvegarde;
  const options = () => session.panel.set('options');
  return (
    <div class="accueil" data-testid="accueil">
      <div class="accueil-titre">
        <h1 data-testid="accueil-titre">{titre}</h1>
        {sous && <p class="accueil-sous">{sous}</p>}
      </div>
      {panelOuvert ? null : !confirmer ? (
        <nav class="accueil-boutons" aria-label="Menu principal">
          {partie && (
            <button class="primary accueil-gros" onClick={() => session.continuer()} data-testid="accueil-continuer">
              ▶ Continuer
            </button>
          )}
          <button class={partie ? '' : 'primary accueil-gros'} onClick={() => (partie ? setConfirmer(true) : session.nouvellePartieHistoire())} data-testid="accueil-nouvelle">
            {partie ? 'Nouvelle partie' : '▶ Nouvelle partie'}
          </button>
          <button onClick={options} data-testid="accueil-options">
            ⚙ Options
          </button>
        </nav>
      ) : (
        <section class="accueil-confirme" role="dialog" aria-label="Nouvelle partie" data-testid="accueil-confirme">
          <p>Commencer une nouvelle partie ? Ta partie actuelle est gardée en copie sur cet appareil.</p>
          <div class="accueil-boutons rang">
            <button class="primary" onClick={() => (setConfirmer(false), session.nouvellePartieHistoire())} data-testid="accueil-confirme-oui">
              Oui, nouvelle partie
            </button>
            <button onClick={() => setConfirmer(false)} data-testid="accueil-confirme-non">
              Non, retour
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
