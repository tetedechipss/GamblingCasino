// Cartes bonus : une carte à jouer avec, comme un valet, une dame ou un roi, une illustration coupée en diagonale
// et répétée à l'envers. Le texte est sur un fond sombre (toujours lisible) ; la rareté se lit de quatre façons :
// couleur du cadre, lettre dans le coin, pastilles ♦ et nom écrit.
// Ce fichier ne dépend ni de la session ni de Phaser : l'atelier l'utilise aussi.
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { CarteDef, Content, FamilleCarte, RareteCarte, TraitDef } from '../sim/types.ts';
import './cartes.css';

const BASE = import.meta.env.BASE_URL;

export const RARETE_CARTE: Record<RareteCarte, string> = { commun: 'Commune', rare: 'Rare', epique: 'Épique', legendaire: 'Légendaire' };
export const RARETE_LETTRE: Record<RareteCarte, string> = { commun: 'C', rare: 'R', epique: 'É', legendaire: 'L' };
/** Ordre pour trier (du plus courant au plus fort). */
export const RARETE_RANG: Record<RareteCarte, number> = { commun: 0, rare: 1, epique: 2, legendaire: 3 };

export const FAMILLE_CARTE: Record<FamilleCarte, { nom: string; icone: string }> = {
  machines: { nom: 'Machines', icone: '🎰' },
  tables: { nom: 'Tables', icone: '🃏' },
  foule: { nom: 'Foule', icone: '👥' },
  luxe: { nom: 'Luxe', icone: '💎' },
  patron: { nom: 'Patron', icone: '😎' },
  bar: { nom: 'Bars et serveurs', icone: '🍸' },
  scene: { nom: 'Scènes et spectacles', icone: '🎭' },
};
/** Ordre des catégories pour trier. */
export const FAMILLES_ORDRE = Object.keys(FAMILLE_CARTE) as FamilleCarte[];

/** Tri : catégorie, puis nom de la carte, puis rareté. */
export function trierCartes<T extends { famille: FamilleCarte; rarete: RareteCarte; nom: string }>(liste: readonly T[]): T[] {
  return [...liste].sort(
    (a, b) => FAMILLES_ORDRE.indexOf(a.famille) - FAMILLES_ORDRE.indexOf(b.famille) || RARETE_RANG[a.rarete] - RARETE_RANG[b.rarete] || a.nom.localeCompare(b.nom, 'fr'),
  );
}

/**
 * Image d'après un code de dessin : « jeu:<équipement> », « perso:<employé> », « client:<client> », « patron:<tenue> » ou « fx:<image> ».
 * `perso` : feuille de personnage (on n'en montre que la première image, 32 × 32).
 */
export function imageDuCode(c: Content, code: string): { src: string; perso: boolean } | null {
  const [kind, id = ''] = code.split(':');
  if (kind === 'jeu') {
    const d = c.equipment[id];
    const f = d && (d.vignette ?? d.imagesParRotation?.[0] ?? d.image);
    return f ? { src: `${BASE}assets/equipment/${f}`, perso: false } : null;
  }
  if (kind === 'perso') {
    const d = c.staff[id];
    return d ? { src: `${BASE}assets/characters/${d.image}`, perso: true } : null;
  }
  if (kind === 'client') {
    const s = c.npcs[id]?.sprite;
    return s ? { src: s, perso: true } : null;
  }
  if (kind === 'patron') return { src: `${BASE}assets/characters/patron/${id}.png`, perso: true };
  if (kind === 'fx') return { src: `${BASE}assets/fx/${id}.png`, perso: false };
  return null;
}

/** Un dessin, agrandi d'un nombre entier de fois (pixels nets) pour tenir dans la boîte ; réduit si trop grand. */
function Figure({ src, perso, maxW, maxH }: { src: string; perso: boolean; maxW: number; maxH: number }) {
  const fit = (img: HTMLImageElement) => {
    const w = perso ? 32 : img.naturalWidth;
    const h = perso ? 32 : img.naturalHeight;
    const s0 = Math.min(maxW / w, maxH / h);
    const k = s0 >= 1 ? Math.floor(s0) : s0;
    img.style.width = `${img.naturalWidth * k}px`;
    img.style.height = `${img.naturalHeight * k}px`;
    img.style.imageRendering = k >= 1 ? 'pixelated' : 'auto';
    if (perso) {
      const crop = img.parentElement as HTMLElement;
      crop.style.width = `${32 * k}px`;
      crop.style.height = `${32 * k}px`;
    }
  };
  const img = (
    <img
      src={src}
      alt=""
      draggable={false}
      style={{ width: 0 }}
      onLoad={(e) => fit(e.currentTarget)}
      onError={(e) => {
        const fallback = `${BASE}assets/characters/fallback.png`;
        if (!e.currentTarget.src.endsWith(fallback)) e.currentTarget.src = fallback;
      }}
    />
  );
  return perso ? <span class="carte-crop">{img}</span> : img;
}

/** Les dessins d'une carte, côte à côte (un code par dessin, séparés par un espace). */
function Figures({ content, code, maxW, maxH }: { content: Content; code: string; maxW: number; maxH: number }) {
  const codes = code.split(/\s+/).filter(Boolean).slice(0, 3);
  const images = codes.map((q) => imageDuCode(content, q)).filter((q): q is NonNullable<typeof q> => !!q);
  if (!images.length) return <span class="carte-emoji">{FAMILLE_CARTE.patron.icone}</span>;
  return (
    <span class="carte-figures">
      {images.map((im, i) => (
        <Figure key={i} src={im.src} perso={im.perso} maxW={Math.floor(maxW / images.length)} maxH={maxH} />
      ))}
    </span>
  );
}

/** Dessin de fond d'une carte : la même image, en haut à gauche et à l'envers en bas à droite, coupées par une diagonale. */
export function CarteIllustration({ content, code, petite = false, famille, children }: { content: Content; code: string; petite?: boolean; famille?: FamilleCarte; children?: preact.ComponentChildren }) {
  const maxW = petite ? 56 : 78;
  const maxH = petite ? 30 : 42;
  return (
    <span class={`carte-art ${famille ? `fam-${famille}` : ''}`}>
      <span class="carte-rayons" />
      <span class="carte-demi">
        <Figures content={content} code={code} maxW={maxW} maxH={maxH} />
      </span>
      <span class="carte-demi envers">
        <Figures content={content} code={code} maxW={maxW} maxH={maxH} />
      </span>
      {children}
    </span>
  );
}

/** Pastilles de rareté : ♦ (commune) à ♦♦♦♦ (légendaire). */
export function Pastilles({ rarete }: { rarete: RareteCarte }) {
  return <span class="carte-pastilles">{'♦'.repeat(RARETE_RANG[rarete] + 1)}</span>;
}

/**
 * Une carte bonus. Avec `onPick`, c'est un bouton (choix dans un paquet) ; sinon une carte à regarder.
 * `petite` : format réduit (collection, atelier).
 */
export function CarteVisuelle({ card, content, petite = false, onPick }: { card: CarteDef; content: Content; petite?: boolean; onPick?: () => void }) {
  const fam = FAMILLE_CARTE[card.famille];
  // la phrase drôle n'est montrée que si elle tient en entier (jamais une demi-ligne coupée)
  const flavor = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const f = flavor.current;
    if (f) f.style.visibility = f.scrollHeight > f.clientHeight + 1 ? 'hidden' : '';
  });
  const corner = (cls: string) => (
    <span class={`poker-corner ${cls}`} aria-hidden="true">
      <b>{RARETE_LETTRE[card.rarete]}</b>
      <i>{fam.icone}</i>
    </span>
  );
  const corps = (
    <>
      <CarteIllustration content={content} code={card.illustration} petite={petite} famille={card.famille}>
        {corner('tl')}
        {corner('br')}
      </CarteIllustration>
      <span class="poker-face">
        <span class="card-family">
          {fam.icone} {fam.nom}
        </span>
        <b class="card-name">{card.nom}</b>
        <span class="card-effect">{card.effet}</span>
        <span class="card-flavor" ref={flavor}>
          {card.description}
        </span>
        <span class={`rarete-etiquette ${card.rarete}`}>
          <Pastilles rarete={card.rarete} /> {RARETE_CARTE[card.rarete]}
        </span>
      </span>
    </>
  );
  const classe = `poker rarete-${card.rarete} ${petite ? 'small' : ''}`;
  return onPick ? (
    <button class={classe} onClick={onPick} data-testid={`carte-${card.id}`} aria-label={`${card.nom}, ${RARETE_CARTE[card.rarete]} : ${card.effet}`}>
      {corps}
    </button>
  ) : (
    <div class={classe} data-testid={`carte-${card.id}`}>
      {corps}
    </div>
  );
}

/**
 * Dessin d'une carte d'héritage (format tarot), d'après `illustration` dans traits.json :
 * « jeu:<équipement> », « perso:<employé> », « client:<client> », « patron:<tenue> » ou « fx:<image de assets/fx> ».
 */
function IllustrationTarot({ content, code, small = false }: { content: Content; code?: string; small?: boolean }) {
  const dessin = imageDuCode(content, code ?? '');
  const perso = dessin?.perso ?? false;
  const boxW = small ? 120 : 160;
  const boxH = small ? 76 : 112;
  // agrandi d'un nombre entier de fois (pixels nets), le plus possible dans le cadre
  const fit = (img: HTMLImageElement) => {
    const w = perso ? 32 : img.naturalWidth;
    const h = perso ? 32 : img.naturalHeight;
    const k = Math.max(1, Math.floor(Math.min((boxW - 12) / w, (boxH - 20) / h)));
    img.style.width = `${img.naturalWidth * k}px`;
    img.style.height = `${img.naturalHeight * k}px`;
    if (perso) {
      const crop = img.parentElement as HTMLElement;
      crop.style.width = `${32 * k}px`;
      crop.style.height = `${32 * k}px`;
    }
  };
  const img = dessin && (
    <img
      src={dessin.src}
      alt=""
      draggable={false}
      style={{ width: 0 }}
      onLoad={(e) => fit(e.currentTarget)}
      onError={(e) => {
        const im = e.currentTarget;
        const fallback = `${BASE}assets/characters/fallback.png`;
        if (!im.src.endsWith(fallback)) im.src = fallback;
      }}
    />
  );
  return (
    <span class="tarot-art" aria-hidden="true">
      <span class="tarot-rays" />
      {img ? perso ? <span class="tarot-crop">{img}</span> : img : <span class="tarot-emoji">😎</span>}
    </span>
  );
}

/** Carte d'héritage (trait de patron) au format tarot, avec un dessin. */
export function TraitTile({ content, trait, selected, onPick }: { content: Content; trait: TraitDef; selected?: boolean; onPick?: () => void }) {
  const body = (
    <>
      <span class="tarot-top">Trait de patron</span>
      <IllustrationTarot content={content} code={trait.illustration} small={!onPick} />
      <b class="tarot-name">{trait.nom}</b>
      <span class="card-effect">{trait.effet}</span>
      <span class="card-flavor">{trait.description}</span>
      <span class={`rarete ${trait.rarete}`}>{RARETE_CARTE[trait.rarete]}</span>
    </>
  );
  return onPick ? (
    <button class={`tarot rarete-${trait.rarete} ${selected ? 'selected' : ''}`} onClick={onPick} aria-pressed={selected} data-testid={`trait-${trait.id}`}>
      {body}
    </button>
  ) : (
    <div class={`tarot small rarete-${trait.rarete}`}>{body}</div>
  );
}
