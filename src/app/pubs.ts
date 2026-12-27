// Les pubs « avec récompense » : le joueur choisit de regarder une pub contre des gemmes ou un changement de choix.
// Jamais de pub imposée. Le jeu ne parle qu'à l'interface `FournisseurPub` ci-dessous :
//   - aujourd'hui : `PubSimulee`, un faux décompte de 3 secondes (pour tester si le principe marche bien) ;
//   - plus tard : une vraie régie (AdMob, AdSense pour les jeux, SDK d'une plateforme…) s'ajoute en écrivant une classe
//     qui respecte `FournisseurPub`, puis en la donnant à `session.fournisseurPub` dans src/main.ts. Rien d'autre à changer.
import { Store } from './store.ts';

/** D'où vient la demande de pub (utile pour les statistiques et les emplacements de la vraie régie). */
export type EmplacementPub = 'gemmes' | 'reroll-cartes' | 'reroll-traits';

export interface FournisseurPub {
  /** Une pub peut-elle être montrée maintenant (régie chargée, connexion…) ? */
  disponible(): boolean;
  /**
   * Montre une pub. Doit répondre `true` seulement si le joueur l'a regardée jusqu'au bout (la récompense est alors due),
   * `false` s'il l'a fermée avant la fin ou si elle n'a pas pu s'afficher. Ne doit jamais lever d'erreur.
   */
  montrer(emplacement: EmplacementPub): Promise<boolean>;
}

/** Ce que l'écran de pub simulée affiche. */
export interface PubSimuleeEtat {
  emplacement: EmplacementPub;
  /** Secondes restantes avant la fin. */
  reste: number;
}

/** Ce que l'écran de pub vidéo affiche. */
export interface PubVideoEtat {
  emplacement: EmplacementPub;
  src: string;
  /** La croix pour fermer apparaît après `delaiCroix` secondes. */
  croix: boolean;
}

/**
 * Pub en vidéo (public/assets/pub/pub.mp4) : la croix pour la quitter apparaît en haut à droite après 5 secondes.
 * La récompense n'est due que si la vidéo est regardée jusqu'au bout ; fermée avec la croix, ou vidéo illisible : pas de récompense.
 */
export class PubVideo implements FournisseurPub {
  readonly delaiCroix: number;
  readonly src: string;
  /** null : pas de pub à l'écran. */
  readonly etat = new Store<PubVideoEtat | null>(null);
  private terminer: ((vue: boolean) => void) | null = null;

  constructor(src: string, delaiCroix = 5) {
    this.src = src;
    this.delaiCroix = delaiCroix;
  }

  disponible(): boolean {
    return true;
  }

  montrer(emplacement: EmplacementPub): Promise<boolean> {
    if (this.etat.get()) return Promise.resolve(false);
    return new Promise((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      this.etat.set({ emplacement, src: this.src, croix: false });
      timer = setTimeout(() => {
        const e = this.etat.get();
        if (e) this.etat.set({ ...e, croix: true });
      }, this.delaiCroix * 1000);
      this.terminer = (vue) => {
        clearTimeout(timer);
        timer = undefined;
        this.terminer = null;
        this.etat.set(null);
        resolve(vue);
      };
    });
  }

  /** La vidéo est allée jusqu'au bout : récompense. */
  fini(): void {
    this.terminer?.(true);
  }

  /** Croix touchée (après 5 s) ou vidéo impossible à lire : pas de récompense. */
  abandonner(): void {
    this.terminer?.(false);
  }
}

/** Fausse pub : un compte à rebours de 3 secondes, avec un bouton pour fermer avant la fin (sans récompense). */
export class PubSimulee implements FournisseurPub {
  readonly duree: number;
  /** null : pas de pub à l'écran. */
  readonly etat = new Store<PubSimuleeEtat | null>(null);
  private fermer: (() => void) | null = null;

  constructor(duree = 3) {
    this.duree = duree;
  }

  disponible(): boolean {
    return true;
  }

  montrer(emplacement: EmplacementPub): Promise<boolean> {
    if (this.etat.get()) return Promise.resolve(false);
    return new Promise((resolve) => {
      const debut = performance.now();
      this.etat.set({ emplacement, reste: this.duree });
      const fin = (vue: boolean) => {
        clearInterval(timer);
        this.fermer = null;
        this.etat.set(null);
        resolve(vue);
      };
      const timer = setInterval(() => {
        const reste = this.duree - (performance.now() - debut) / 1000;
        if (reste <= 0) fin(true);
        else this.etat.set({ emplacement, reste });
      }, 100);
      this.fermer = () => fin(false);
    });
  }

  /** Le joueur ferme la pub avant la fin : pas de récompense. */
  abandonner(): void {
    this.fermer?.();
  }
}
