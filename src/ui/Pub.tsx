// Écran de la fausse pub (PubSimulee) : un décompte de 3 secondes. Une vraie régie affiche sa propre pub : ce composant
// ne montre alors rien (voir src/app/pubs.ts).
import { Store } from '../app/store.ts';
import { PubSimulee, PubVideo, type PubSimuleeEtat, type PubVideoEtat } from '../app/pubs.ts';
import type { Session } from '../app/session.ts';
import { useStore } from './hooks.ts';

const AUCUNE = new Store<PubSimuleeEtat | null>(null);
const AUCUNE_VIDEO = new Store<PubVideoEtat | null>(null);

const QUOI: Record<PubSimuleeEtat['emplacement'], string> = {
  gemmes: 'Ta récompense : des gemmes',
  'reroll-cartes': 'Ta récompense : de nouvelles cartes',
  'reroll-traits': 'Ta récompense : de nouveaux traits',
};

export function PubEcran({ session }: { session: Session }) {
  const f = session.fournisseurPub;
  const video = f instanceof PubVideo ? f : null;
  const v = useStore(video ? video.etat : AUCUNE_VIDEO);
  if (video && v)
    return (
      <div class="pub-ecran pub-video" role="dialog" aria-label="Publicité" data-testid="pub-ecran">
        <video
          src={v.src}
          autoplay
          playsInline
          onEnded={() => video.fini()}
          onError={() => video.abandonner()}
          data-testid="pub-video"
        />
        {v.croix && (
          <button class="pub-croix" onClick={() => video.abandonner()} aria-label="Fermer la pub" data-testid="pub-fermer">
            ✕
          </button>
        )}
      </div>
    );
  const simulee = f instanceof PubSimulee ? f : null;
  const etat = useStore(simulee ? simulee.etat : AUCUNE);
  if (!simulee || !etat) return null;
  const part = Math.min(1, Math.max(0, 1 - etat.reste / simulee.duree));
  return (
    <div class="pub-ecran" role="dialog" aria-label="Publicité" data-testid="pub-ecran">
      <div class="pub-boite">
        <p class="pub-etiquette">📺 Pub (essai)</p>
        <h2>Ici viendra une vraie pub</h2>
        <p class="hint center">{QUOI[etat.emplacement]}</p>
        <div class="pub-barre" aria-hidden="true">
          <span style={{ width: `${Math.round(part * 100)}%` }} />
        </div>
        <p class="pub-compte">{Math.max(1, Math.ceil(etat.reste))} s</p>
        <button class="pub-fermer" onClick={() => simulee.abandonner()} data-testid="pub-fermer">
          Fermer (sans récompense)
        </button>
      </div>
    </div>
  );
}
