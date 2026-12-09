// Téléphone à l'horizontale dans un navigateur (barres de Safari visibles) : il ne reste parfois que 290 px de haut.
// Les menus sont dessinés pour des téléphones d'au moins 375 px de haut (iPhone SE en horizontal) : en dessous, on réduit un peu
// tout ce qui est en HTML (menus, boutons, cartes). Le jeu (canevas) et le joystick ne sont pas touchés. Dès 340 px de haut, rien ne change.
const HAUTEUR_DE_REFERENCE = 340;
const ECHELLE_MIN = 0.75;

export function echelleInterface(hauteur: number): number {
  if (!(hauteur > 0)) return 1;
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
  window.addEventListener('resize', appliquer);
  window.visualViewport?.addEventListener('resize', appliquer);
}
