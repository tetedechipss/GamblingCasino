// Téléphone à l'horizontale dans un navigateur (barres de Safari visibles) : il ne reste parfois que 290 px de haut.
// Les menus sont dessinés pour des téléphones d'au moins 375 px de haut (iPhone SE en horizontal) : en dessous, on réduit un peu
// tout ce qui est en HTML (menus, boutons, cartes). Le jeu (canevas) et le joystick ne sont pas touchés. Dès 340 px de haut, rien ne change.
const HAUTEUR_DE_REFERENCE = 340;
const ECHELLE_MIN = 0.75;
/** Téléphone : tout le HTML (textes, boutons, cartes) est réduit à 80 %, à la demande du créateur. */
export const HAUTEUR_TELEPHONE = 500;
export const REDUCTION_TELEPHONE = 0.8;

/**
 * Est-ce un téléphone ? Le plus petit côté de l'écran physique ne change jamais (contrairement à la hauteur de la page, qui bouge
 * quand on quitte l'appli et qu'on revient, quand les barres du navigateur apparaissent…) : c'est lui qui décide.
 */
export function estTelephone(hauteur: number): boolean {
  const petit = typeof screen !== 'undefined' && screen.width > 0 && screen.height > 0 && Math.min(screen.width, screen.height) <= 600;
  return petit || (hauteur > 0 && hauteur <= HAUTEUR_TELEPHONE);
}

export function echelleInterface(hauteur: number): number {
  if (!(hauteur > 0)) return 1;
  // (téléphone tenu à la verticale : seul « Tourne ton téléphone » s'affiche, on ne le réduit pas)
  const vertical = typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
  // Téléphone : taille FIXE, qui ne dépend pas de la hauteur de la page (elle bouge quand on quitte l'appli et qu'on revient).
  if (estTelephone(hauteur)) return vertical ? 1 : REDUCTION_TELEPHONE;
  return Math.round(Math.min(1, Math.max(ECHELLE_MIN, hauteur / HAUTEUR_DE_REFERENCE)) * 100) / 100;
}

export function installEchelle(ui: HTMLElement): void {
  const appliquer = () => {
    const z = echelleInterface(window.visualViewport?.height ?? window.innerHeight);
    ui.style.setProperty('zoom', z === 1 ? '' : String(z));
    // utilisé par le style pour corriger les marges de l'encoche
    ui.style.setProperty('--z', String(z));
  };
  appliquer();
  // retour dans l'appli : on recalcule tout de suite, puis un peu plus tard (le navigateur donne des tailles provisoires)
  const retour = () => {
    if (document.visibilityState === 'hidden') return;
    appliquer();
    for (const ms of [150, 600, 1500]) setTimeout(appliquer, ms);
  };
  document.addEventListener('visibilitychange', retour);
  window.addEventListener('pageshow', retour);
  window.addEventListener('focus', retour);
  window.addEventListener('orientationchange', retour);
  window.addEventListener('resize', appliquer);
  window.visualViewport?.addEventListener('resize', appliquer);
}
