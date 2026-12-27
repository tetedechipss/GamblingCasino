// Atelier PNJ : créer, dupliquer et modifier les clients du jeu sans toucher au code.
// Ouvert par `npm run npc` (ou http://localhost:5173/atelier pendant `npm run dev`). Absent de la version en ligne.
import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import comportementsData from '../../src/content/comportements.json';
import equipmentData from '../../src/content/equipment.json';
import sallesData from '../../src/content/salles.json';
import { partDans, rareteFromPart, validateNpc } from '../../src/sim/content.ts';
import type { ComportementDef, Rarete } from '../../src/sim/types.ts';
import { CHOIX, drawCharacter, type CharSpec } from '../art/characters.ts';
import { habiller, type Tenue } from '../../src/game/habits.ts';
import { hasTransparency, looksLikeSheet, prepareImport, type ImportOptions, type Rgba } from './image.ts';
import { startRows, startScene, toCanvas } from './preview.ts';
import { slugify } from './text.ts';
import { OngletCartes } from './cartes.tsx';
import { OngletPatron } from './patron.tsx';
import { OngletPrix } from './prix.tsx';
import './style.css';

const API = '/api/atelier/clients';
/** Enregistrement en cours : le serveur de développement recharge toutes les pages quand un client change, l'atelier compris. */
const PENDING = 'atelier-pnj/enregistrement';
/** Dernier enregistrement réussi (pour garder le message après ce rechargement). */
const SAVED = 'atelier-pnj/enregistre';

function recentSave(): string | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(SAVED) ?? 'null') as { id: string; t: number } | null;
    return v && Date.now() - v.t < 15_000 ? v.id : null;
  } catch {
    return null;
  }
}
const comportements = comportementsData as ComportementDef[];
// les jeux préférés portent sur le genre (« poker »), pas sur chaque version d'un lieu (« poker-cave »)
const jeux = (equipmentData as { id: string; nom: string; categorie: string; genre?: string }[]).filter((e) => e.categorie !== 'deco' && !e.genre);
const salles = sallesData as { numero: number; nom: string }[];
const RARETE_NOM: Record<Rarete, string> = { commun: 'Commun', rare: 'Rare', legendaire: 'Légendaire' };

interface Entry {
  id: string;
  json: Record<string, unknown> | null;
  erreur?: string;
  sprite?: string;
}

/** Valeurs du formulaire (les nombres restent du texte pendant la saisie). */
interface Form {
  id: string;
  nom: string;
  description: string;
  lieux: number[];
  qualiteMin: string;
  poids: string;
  budget: string;
  generosite: string;
  patience: string;
  vitesse: string;
  jeuxPreferes: string[];
  jeuxExclusifs: boolean;
  boit: boolean;
  marie: boolean;
  cinematique: boolean;
  comportement: string;
  arrivee: string;
  attente: string;
  depart: string;
  jackpot: string;
  grossePerte: string;
  jackpotVoisin: string;
  sortie: string;
  /** Chance de grosse mise par visite, en % (texte du champ). */
  grosseMise: string;
  /** Habits de mariage : décalage du cou, en pixels (texte du champ). */
  mariageCou: string;
}

type ImageMode =
  | { kind: 'actuelle' }
  | { kind: 'composer'; spec: CharSpec }
  | { kind: 'importer'; src: Rgba | null; name: string; options: ImportOptions };

const EMPTY_FORM: Form = {
  id: '',
  nom: '',
  description: '',
  lieux: [1, 2, 3],
  qualiteMin: '1',
  poids: '5',
  budget: '40',
  generosite: '1',
  patience: '90',
  vitesse: '1',
  jeuxPreferes: [],
  jeuxExclusifs: false,
  boit: true,
  marie: true,
  cinematique: false,
  comportement: 'normal',
  arrivee: '',
  attente: '',
  depart: '',
  jackpot: '',
  grossePerte: '',
  jackpotVoisin: '',
  sortie: '',
  grosseMise: '5',
  mariageCou: '0',
};

const REPLIQUES = [
  ['arrivee', 'En arrivant'],
  ['attente', 'En attendant'],
  ['depart', 'En partant'],
  ['jackpot', 'Quand il gagne le jackpot'],
  ['grossePerte', 'Quand il mise gros et perd tout'],
  ['jackpotVoisin', 'Quand un autre gagne le jackpot'],
  ['sortie', 'Raccompagné dehors, ruiné'],
] as const;

/** Salles d'un npc.json : « lieux », ou l'ancien « lieuMin » (de ce lieu jusqu'à Las Vegas). */
function lieuxOf(j: Record<string, unknown> | null): number[] {
  if (!j) return [];
  if (Array.isArray(j['lieux'])) return (j['lieux'] as unknown[]).filter((x): x is number => typeof x === 'number');
  const min = typeof j['lieuMin'] === 'number' ? j['lieuMin'] : 1;
  return salles.map((s) => s.numero).filter((n) => n >= min);
}

const poidsOf = (j: Record<string, unknown> | null) => (j && typeof j['poids'] === 'number' ? j['poids'] : 0);

/** Pourcentage arrondi lisible : 12 %, 3,5 %, 0,4 %. */
function pct(part: number): string {
  const v = part * 100;
  const r = v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
  return `${String(r).replace('.', ',')} %`;
}

// ---------- Outils ----------

const num = (s: string) => Number(String(s).replace(',', '.').trim());
const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

function formFromJson(id: string, j: Record<string, unknown>): Form {
  const str = (k: string, d = '') => (typeof j[k] === 'string' ? (j[k] as string) : d);
  const n = (k: string, d: string) => (typeof j[k] === 'number' ? String(j[k]) : d);
  const rep = (typeof j['repliques'] === 'object' && j['repliques'] !== null ? j['repliques'] : {}) as Record<string, unknown>;
  const ls = (k: string) => (Array.isArray(rep[k]) ? (rep[k] as unknown[]).filter((x) => typeof x === 'string').join('\n') : '');
  return {
    id,
    nom: str('nom'),
    description: str('description'),
    lieux: lieuxOf(j),
    qualiteMin: n('qualiteMin', '1'),
    poids: n('poids', '5'),
    budget: n('budget', '40'),
    generosite: n('generosite', '1'),
    patience: n('patience', '90'),
    vitesse: n('vitesse', '1'),
    jeuxPreferes: Array.isArray(j['jeuxPreferes']) ? (j['jeuxPreferes'] as unknown[]).filter((x): x is string => typeof x === 'string') : [],
    jeuxExclusifs: j['jeuxExclusifs'] === true,
    boit: j['boit'] !== false,
    marie: j['marie'] !== false,
    cinematique: j['cinematique'] === true,
    comportement: str('comportement', 'normal'),
    arrivee: ls('arrivee'),
    attente: ls('attente'),
    depart: ls('depart'),
    jackpot: ls('jackpot'),
    grossePerte: ls('grossePerte'),
    jackpotVoisin: ls('jackpotVoisin'),
    sortie: ls('sortie'),
    grosseMise: typeof j['grosseMise'] === 'number' ? String(Math.round(j['grosseMise'] * 1000) / 10) : '0',
    mariageCou: (() => {
      const m = j['mariage'];
      return typeof m === 'object' && m !== null && typeof (m as { cou?: unknown }).cou === 'number' ? String((m as { cou: number }).cou) : '0';
    })(),
  };
}

function jsonFromForm(f: Form, base: Record<string, unknown> | null, apparence: CharSpec | null | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {
    ...(base ?? {}),
    id: f.id,
    nom: f.nom.trim(),
    description: f.description.trim(),
    lieux: [...f.lieux].sort((a, b) => a - b),
    qualiteMin: num(f.qualiteMin),
    poids: num(f.poids),
    budget: num(f.budget),
    generosite: num(f.generosite),
    patience: num(f.patience),
    vitesse: num(f.vitesse),
    jeuxPreferes: f.jeuxPreferes,
    jeuxExclusifs: f.jeuxPreferes.length > 0 && f.jeuxExclusifs,
    comportement: f.comportement,
    grosseMise: Math.min(1, Math.max(0, (num(f.grosseMise) || 0) / 100)),
    repliques: {
      arrivee: lines(f.arrivee),
      attente: lines(f.attente),
      depart: lines(f.depart),
      jackpot: lines(f.jackpot),
      grossePerte: lines(f.grossePerte),
      jackpotVoisin: lines(f.jackpotVoisin),
      sortie: lines(f.sortie),
    },
  };
  if (f.cinematique) out['cinematique'] = true;
  else delete out['cinematique'];
  if (f.boit) delete out['boit'];
  else out['boit'] = false;
  if (f.marie) delete out['marie'];
  else out['marie'] = false;
  // habits de mariage : seulement si on a déplacé le cou
  const cou = Math.max(-10, Math.min(10, Math.round(num(f.mariageCou) || 0)));
  if (cou) out['mariage'] = { cou };
  else delete out['mariage'];
  // anciens champs remplacés par « lieux » et par la rareté calculée
  delete out['lieuMin'];
  delete out['rarete'];
  // null = image importée : l'ancienne composition ne correspond plus. undefined = on garde ce qu'il y avait.
  if (apparence === null) delete out['apparence'];
  else if (apparence) out['apparence'] = apparence;
  return out;
}

const SKIN = ['#f2cfb0', '#f0c8a0', '#e0b088', '#c89070', '#a06a48', '#6a4430', '#dcdce8', '#7ad870', '#8a8a94', '#5a7aa8'];
const HAIR = ['#1a1418', '#3a2418', '#6a4428', '#c8a060', '#f0d060', '#d8d8e0', '#c4373b', '#7a3b8f', '#2f62c4'];
const CLOTH = ['#c4373b', '#e0702a', '#f0d060', '#3ad870', '#2aa8c8', '#2f62c4', '#8a4aa8', '#ff5aa8', '#f4f4f8', '#3a3a48', '#7a5232', '#1e1e2a'];
const pickOne = <T,>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)]!;
const keysOf = <K extends string>(o: Record<K, string>) => Object.keys(o) as K[];

function randomSpec(): CharSpec {
  const tete = Math.random() < 0.7 ? 'humain' : pickOne(keysOf(CHOIX.tete));
  const spec: CharSpec = {
    tete,
    peau: tete === 'alien' ? '#7ad870' : tete === 'raton' ? '#8a8a94' : tete === 'baleine' ? '#5a7aa8' : pickOne(SKIN.slice(0, 6)),
    cheveux: pickOne(HAIR),
    coiffure: pickOne(keysOf(CHOIX.coiffure)),
    habit: Math.random() < 0.75 ? 'normal' : pickOne(keysOf(CHOIX.habit)),
    haut: pickOne(CLOTH),
    bas: pickOne(['#2a2a34', '#3a4458', '#5a3a22', '#4a4a5a', '#f4f4f8']),
    motif: Math.random() < 0.7 ? 'aucun' : pickOne(keysOf(CHOIX.motif).filter((m) => m !== 'aucun')),
    chapeau: Math.random() < 0.5 ? 'aucun' : pickOne(keysOf(CHOIX.chapeau)),
    chapeauCouleur: pickOne(CLOTH),
    lunettes: Math.random() < 0.6 ? 'aucune' : pickOne(['rondes', 'soleil'] as const),
    accessoire: Math.random() < 0.4 ? 'aucun' : pickOne(keysOf(CHOIX.accessoire)),
  };
  if (Math.random() < 0.25) spec.cravate = pickOne(CLOTH);
  if (Math.random() < 0.15) spec.barbe = spec.cheveux;
  if (Math.random() < 0.15) spec.moustache = spec.cheveux;
  if (Math.random() < 0.1) spec.cape = '#141018';
  if (Math.random() < 0.1) spec.cigare = true;
  return spec;
}

const DEFAULT_SPEC: CharSpec = { tete: 'humain', peau: '#f0c8a0', cheveux: '#6a4428', coiffure: 'court', habit: 'normal', haut: '#2aa8c8', bas: '#3a4458' };

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image illisible'));
    img.src = src;
  });
}

function rgbaFromSource(img: CanvasImageSource & { width: number; height: number }): Rgba {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  return { w: d.width, h: d.height, data: d.data };
}

async function readFile(file: File): Promise<Rgba> {
  const bmp = await createImageBitmap(file);
  try {
    return rgbaFromSource(bmp);
  } finally {
    bmp.close();
  }
}

// ---------- Application ----------

function Atelier() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [current, setCurrent] = useState<string | null>(null); // id en cours, null = nouveau
  const [base, setBase] = useState<Record<string, unknown> | null>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [idTouched, setIdTouched] = useState(false);
  const [image, setImage] = useState<ImageMode>({ kind: 'composer', spec: DEFAULT_SPEC });
  const [existing, setExisting] = useState<HTMLCanvasElement | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; lignes: string[] } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Le créateur a déjà choisi un client ou « Nouveau » : la fin du chargement ne doit pas le remplacer par un autre. */
  const choisi = useRef(false);

  const refresh = async (): Promise<Entry[]> => {
    const r = await fetch(API);
    const list = (await r.json()) as Entry[];
    setEntries(list);
    return list;
  };

  useEffect(() => {
    refresh().then((list) => {
      if (choisi.current) return;
      // Après un enregistrement, la page a pu être rechargée : on rouvre le même client avec le message.
      const pending = sessionStorage.getItem(PENDING) ?? recentSave();
      sessionStorage.removeItem(PENDING);
      sessionStorage.removeItem(SAVED);
      const wanted = pending ?? decodeURIComponent(location.hash.slice(1));
      const e = list.find((q) => q.id === wanted && q.json) ?? list.find((q) => q.json);
      if (!e) return startNew();
      open(e);
      if (pending && e.id === pending) setMessage(savedMessage(pending));
    });
  }, []);

  const confirmLeave = () => !dirty || confirm('Les modifications non enregistrées seront perdues. Continuer ?');

  function open(e: Entry): void {
    if (!e.json) return;
    history.replaceState(null, '', `#${e.id}`);
    setCurrent(e.id);
    setBase(e.json);
    setForm(formFromJson(e.id, e.json));
    setIdTouched(true);
    setMessage(null);
    setDirty(false);
    setExisting(null);
    const look = e.json['apparence'] as CharSpec | undefined;
    setImage(look && typeof look === 'object' ? { kind: 'composer', spec: look } : { kind: 'actuelle' });
    if (e.sprite) loadImage(e.sprite).then((img) => setExisting(toCanvas(rgbaFromSource(img))), () => setExisting(null));
  }

  function startNew(): void {
    history.replaceState(null, '', location.pathname);
    setCurrent(null);
    setBase(null);
    setForm(EMPTY_FORM);
    setIdTouched(false);
    setImage({ kind: 'composer', spec: randomSpec() });
    setExisting(null);
    setMessage(null);
    setDirty(false);
  }

  function duplicate(): void {
    const id = slugify(`${form.id}-copie`);
    let n = 2;
    let free = id;
    while (entries.some((e) => e.id === free)) free = `${id}-${n++}`;
    setCurrent(null);
    setForm({ ...form, id: free, nom: `${form.nom} (copie)` });
    setIdTouched(true);
    if (image.kind === 'actuelle' && existing) {
      // l'image actuelle devient une image importée (identique)
      const src = rgbaFromSource(existing);
      setImage({
        kind: 'importer',
        src,
        name: `image de ${form.nom}`,
        options: { fond: false, contour: false, miroir: false, planche: looksLikeSheet(src) },
      });
    }
    setMessage({ ok: true, lignes: ['Copie prête : change le nom, puis Enregistre.'] });
    setDirty(true);
  }

  const set = (patch: Partial<Form>) => {
    setForm((f) => {
      const next = { ...f, ...patch };
      if (patch.nom !== undefined && current === null && !idTouched) next.id = slugify(patch.nom);
      return next;
    });
    setDirty(true);
  };

  // Image finale (celle qui sera enregistrée), recalculée à chaque changement.
  const prepared = useMemo((): { canvas: HTMLCanvasElement | null; notes: string[]; erreur?: string } => {
    if (image.kind === 'composer') return { canvas: toCanvas(toRgba(drawCharacter(image.spec))), notes: [] };
    if (image.kind === 'importer') {
      if (!image.src) return { canvas: null, notes: [] };
      const r = prepareImport(image.src, image.options);
      return { canvas: toCanvas(r.image), notes: r.notes };
    }
    if (!existing) return { canvas: null, notes: [], erreur: "Ce client n'a pas encore d'image : compose-en une ou importe un PNG." };
    const ok = (existing.width === 32 && existing.height === 32) || (existing.width === 128 && existing.height === 96);
    return ok
      ? { canvas: existing, notes: [] }
      : { canvas: existing, notes: [], erreur: `Cette image fait ${existing.width}×${existing.height} : le jeu affichera un personnage de secours. Utilise « Importer » pour l'ajuster.` };
  }, [image, existing]);

  const spriteRef = useRef<HTMLCanvasElement | null>(null);
  spriteRef.current = prepared.canvas;

  async function supprimer(): Promise<void> {
    if (!current) return;
    const nom = form.nom.trim() || current;
    if (!confirm(`Supprimer « ${nom} » pour de bon ?
(Une copie est gardée dans le dossier .corbeille-atelier.)`)) return;
    setBusy(true);
    try {
      const r = await fetch(API, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: current }) });
      const res = (await r.json()) as { ok: boolean; erreurs?: string[] };
      if (!res.ok) {
        setMessage({ ok: false, lignes: res.erreurs ?? ['Suppression impossible.'] });
        return;
      }
      const list = await refresh();
      const next = list.find((q) => q.json);
      if (next) open(next);
      else startNew();
      setMessage({ ok: true, lignes: [`« ${nom} » est supprimé.`] });
    } catch {
      setMessage({ ok: false, lignes: ["Le serveur de l'atelier ne répond pas. Relance « npm run npc »."] });
    } finally {
      setBusy(false);
    }
  }

  async function save(): Promise<void> {
    const isNew = current === null;
    const id = isNew ? slugify(form.id) : current;
    const apparence = image.kind === 'composer' ? image.spec : image.kind === 'importer' ? null : undefined;
    const json = jsonFromForm({ ...form, id }, base, apparence);
    const errs = validateNpc({ folder: id, json }).errors.map((e) => e.replace(/^Client « [^»]+ » \([^)]+\) : /, ''));
    if (!id) errs.unshift("Donne un nom au client (l'identifiant se remplit tout seul).");
    else if (isNew && entries.some((e) => e.id === id)) errs.unshift(`Un client « ${id} » existe déjà : choisis un autre nom ou identifiant.`);
    if (image.kind === 'importer' && !image.src) errs.push("Choisis d'abord une image à importer (ou passe sur « Composer »).");
    if (errs.length) {
      setMessage({ ok: false, lignes: errs });
      return;
    }
    let png: string | undefined;
    if (image.kind !== 'actuelle' && prepared.canvas) png = prepared.canvas.toDataURL('image/png').split(',')[1];
    setBusy(true);
    sessionStorage.setItem(PENDING, id);
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, nouveau: isNew, json, png }) });
      const res = (await r.json()) as { ok: boolean; erreurs?: string[]; dossier?: string };
      if (!res.ok) {
        sessionStorage.removeItem(PENDING);
        setMessage({ ok: false, lignes: res.erreurs ?? ['Enregistrement impossible.'] });
        return;
      }
      const list = await refresh();
      sessionStorage.removeItem(PENDING);
      sessionStorage.setItem(SAVED, JSON.stringify({ id, t: Date.now() }));
      const saved = list.find((e) => e.id === id);
      if (saved) open(saved);
      setMessage(savedMessage(id));
    } catch {
      sessionStorage.removeItem(PENDING);
      setMessage({ ok: false, lignes: ["Le serveur de l'atelier ne répond pas. Relance « npm run npc »."] });
    } finally {
      setBusy(false);
    }
  }

  // Taux d'apparition : ce client (avec les valeurs du formulaire) parmi tous les autres.
  const others = entries.filter((e) => e.json && e.id !== current).map((e) => ({ id: e.id, poids: poidsOf(e.json), lieux: lieuxOf(e.json) }));
  const me = { id: '\u0000moi', poids: Math.max(0, num(form.poids) || 0), lieux: form.lieux };
  const all = [...others, me];
  const partIn = (lieu: number) => partDans(all, me.id, lieu);
  const firstLieu = [...form.lieux].sort((a, b) => a - b)[0];
  const myPart = firstLieu ? partIn(firstLieu) : 0;
  const othersIn = (lieu: number) => others.filter((o) => o.lieux.includes(lieu)).reduce((a, o) => a + Math.max(0, o.poids), 0);
  const [pctText, setPctText] = useState<string | null>(null); // saisie en cours dans la case %
  const setPercent = (text: string) => {
    setPctText(text);
    const p = num(text);
    if (!firstLieu || !Number.isFinite(p) || p <= 0 || p >= 100) return;
    const w = othersIn(firstLieu);
    // part = poids / (poids + W)  ⇒  poids = p·W / (100 − p)
    const poids = w > 0 ? (p * w) / (100 - p) : 10;
    set({ poids: String(Math.max(0.1, Math.round(poids * 10) / 10)) });
  };
  const rarityOfEntry = (e: Entry): Rarete => {
    if (!e.json) return 'commun';
    const list = entries.filter((q) => q.json).map((q) => ({ id: q.id, poids: poidsOf(q.json), lieux: lieuxOf(q.json) }));
    const l = lieuxOf(e.json).sort((a, b) => a - b)[0] ?? 1;
    return rareteFromPart(partDans(list, e.id, l));
  };

  const problems = (e: Entry): string[] => {
    if (!e.json) return [e.erreur ?? 'illisible'];
    const p = validateNpc({ folder: e.id, json: e.json }).errors;
    if (!e.sprite) p.push('pas de sprite.png');
    return p;
  };

  return (
    <div class="atelier">
      <header class="top">
        <h1>Atelier PNJ</h1>
        <span class="sub">Crée et modifie les clients du casino, sans toucher au code.</span>
        <a class="btn" href="/" target="jeu">
          Ouvrir le jeu
        </a>
      </header>
      <aside class="list">
        <button class="btn primary wide" onClick={() => confirmLeave() && ((choisi.current = true), startNew())} data-testid="nouveau">
          + Nouveau client
        </button>
        {entries.map((e) => {
          const p = problems(e);
          return (
            <button
              key={e.id}
              class={`entry ${current === e.id ? 'active' : ''} ${p.length ? 'warn' : ''}`}
              onClick={() => current !== e.id && confirmLeave() && ((choisi.current = true), open(e))}
              title={p.join('\n')}
              data-testid={`entree-${e.id}`}
            >
              <span class="mini">{e.sprite ? <img src={e.sprite} alt="" /> : '?'}</span>
              <span class="label">
                {(e.json?.['nom'] as string | undefined) ?? e.id}
                <small>{p.length ? `⚠ ${p[0]}` : RARETE_NOM[rarityOfEntry(e)]}</small>
              </span>
            </button>
          );
        })}
      </aside>

      <main class="form">
        <div class="title-row">
          <h2>{current ? form.nom || current : 'Nouveau client'}</h2>
          {current && (
            <button class="btn" onClick={duplicate} data-testid="dupliquer">
              Dupliquer
            </button>
          )}
        </div>
        <Field label="Nom" help="Le nom affiché dans le jeu.">
          <input value={form.nom} onInput={(e) => set({ nom: e.currentTarget.value })} placeholder="Ex. : Tonton Flambeur" data-testid="champ-nom" />
        </Field>
        <Field
          label="Identifiant"
          help={current ? "Ne change plus après la création (les sauvegardes s'en servent)." : 'Nom du dossier. Rempli tout seul à partir du nom.'}
        >
          <input
            value={form.id}
            disabled={current !== null}
            onInput={(e) => {
              setIdTouched(true);
              // (les tirets en trop sont nettoyés à l'enregistrement)
              set({ id: e.currentTarget.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-') });
            }}
            data-testid="champ-id"
          />
        </Field>
        <Field label="Description" help="Une phrase drôle, affichée dans la collection.">
          <textarea rows={2} value={form.description} onInput={(e) => set({ description: e.currentTarget.value })} data-testid="champ-description" />
        </Field>
        <div class="grid">
          <Field label="Taux d'apparition (score)" help="Plus grand = vient plus souvent. Mamie : 10, La Baleine : 1.">
            <input
              type="number"
              min="0"
              step="0.5"
              value={form.poids}
              onInput={(e) => {
                setPctText(null);
                set({ poids: e.currentTarget.value });
              }}
              data-testid="champ-poids"
            />
          </Field>
          <Field label="… ou en pourcentage" help={firstLieu ? `Chance que le prochain client soit lui, salle ${firstLieu}.` : 'Coche au moins une salle.'}>
            <input
              type="number"
              min="0.1"
              max="99"
              step="0.1"
              disabled={!firstLieu}
              value={pctText ?? (firstLieu ? String(Math.round(myPart * 1000) / 10) : '')}
              onInput={(e) => setPercent(e.currentTarget.value)}
              onBlur={() => setPctText(null)}
              data-testid="champ-pourcent"
            />
          </Field>
          <Field label="Étoiles minimum" help="Qualité de clientèle exigée.">
            <select value={form.qualiteMin} onChange={(e) => set({ qualiteMin: e.currentTarget.value })}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option value={String(n)}>{'★'.repeat(n)}</option>
              ))}
            </select>
          </Field>
          <Field label="Budget ($)" help="Ce qu'il vient dépenser (×lieu).">
            <input type="number" min="1" value={form.budget} onInput={(e) => set({ budget: e.currentTarget.value })} />
          </Field>
          <Field label="Générosité" help="×1 = normal, ×2 = paie double.">
            <input type="number" min="0.1" step="0.1" value={form.generosite} onInput={(e) => set({ generosite: e.currentTarget.value })} />
          </Field>
          <Field label="Patience (s)" help="Temps qu'il accepte de rester.">
            <input type="number" min="5" step="5" value={form.patience} onInput={(e) => set({ patience: e.currentTarget.value })} />
          </Field>
          <Field label="Vitesse de marche" help="1 = normal, 0,5 = lent.">
            <input type="number" min="0.1" max="10" step="0.1" value={form.vitesse} onInput={(e) => set({ vitesse: e.currentTarget.value })} />
          </Field>
          <Field label="🤑 Gros gain (%)" help="Chance, à chaque visite, de miser énormément et de tout perdre : le casino encaisse un gros gain (son budget ×6). 0 = jamais. Ce taux s'affiche dans l'onglet Clients du jeu.">
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              value={form.grosseMise}
              onInput={(e) => set({ grosseMise: e.currentTarget.value })}
              data-testid="champ-grosse-mise"
            />
          </Field>
        </div>
        <Field
          label="Salles où il vient"
          help={
            form.lieux.length
              ? `Rareté calculée : ${RARETE_NOM[rareteFromPart(myPart)]} (${pct(myPart)} des clients dans sa première salle). Commun dès ${pct(0.04)}, rare dès ${pct(0.015)}, légendaire en dessous.`
              : "Coche au moins une salle, sinon il ne viendra jamais."
          }
        >
          <div class="checks salles">
            {salles.map((v) => (
              <label class="check" key={v.numero}>
                <input
                  type="checkbox"
                  checked={form.lieux.includes(v.numero)}
                  onChange={(e) =>
                    set({ lieux: e.currentTarget.checked ? [...form.lieux, v.numero] : form.lieux.filter((x) => x !== v.numero) })
                  }
                  data-testid={`salle-${v.numero}`}
                />
                {v.numero} · {v.nom}
                {form.lieux.includes(v.numero) && <small class="pct">{pct(partIn(v.numero))}</small>}
              </label>
            ))}
          </div>
        </Field>
        <Field
          label="Jeux"
          help={
            form.jeuxPreferes.length === 0
              ? 'Aucun coché : il joue à tout.'
              : form.jeuxExclusifs
                ? "Il ne joue qu'à ces jeux. S'il n'y a pas de place, il attend puis repart."
                : "Il cherche d'abord une place à ces jeux, sinon il va ailleurs."
          }
        >
          <div class="checks">
            {jeux.map((g) => (
              <label class="check">
                <input
                  type="checkbox"
                  checked={form.jeuxPreferes.includes(g.id)}
                  onChange={(e) =>
                    set({ jeuxPreferes: e.currentTarget.checked ? [...form.jeuxPreferes, g.id] : form.jeuxPreferes.filter((x) => x !== g.id) })
                  }
                />
                {g.id === 'machine-a-sous' ? 'Machines à sous (la « machine de la tombola »)' : g.nom}
              </label>
            ))}
          </div>
          {form.jeuxPreferes.length > 0 && (
            <div class="checks">
              <label class="check">
                <input type="radio" name="exclusif" checked={!form.jeuxExclusifs} onChange={() => set({ jeuxExclusifs: false })} />
                De préférence
              </label>
              <label class="check">
                <input type="radio" name="exclusif" checked={form.jeuxExclusifs} onChange={() => set({ jeuxExclusifs: true })} data-testid="seulement" />
                Seulement ces jeux
              </label>
            </div>
          )}
        </Field>
        <Field label="Habitudes" help="Décoche pour que ce client ne le fasse jamais.">
          <div class="checks">
            <label class="check">
              <input type="checkbox" checked={form.boit} onChange={(e) => set({ boit: e.currentTarget.checked })} data-testid="boit" />
              Boit des verres
            </label>
            <label class="check">
              <input type="checkbox" checked={form.marie} onChange={(e) => set({ marie: e.currentTarget.checked })} data-testid="marie" />
              Peut se marier
            </label>
            <label class="check">
              <input type="checkbox" checked={form.cinematique} onChange={(e) => set({ cinematique: e.currentTarget.checked })} data-testid="cinematique" />
              Seulement dans les cinématiques (jamais client du casino)
            </label>
          </div>
        </Field>
        <Field label="Comportement" help={comportements.find((c) => c.id === form.comportement)?.description ?? ''}>
          <select value={form.comportement} onChange={(e) => set({ comportement: e.currentTarget.value })}>
            {comportements.map((c) => (
              <option value={c.id}>
                {c.nom}
                {c.actif ? '' : ' (effet pas encore actif)'}
              </option>
            ))}
          </select>
        </Field>
        <h3>Répliques (une phrase par ligne)</h3>
        <div class="grid three">
          {REPLIQUES.map(([k, label]) => (
            <Field label={label} key={k} help={k === 'jackpotVoisin' ? 'Vide : phrases communes (« Le prochain jackpot sera pour moi ! »…).' : undefined}>
              <textarea rows={3} value={form[k]} onInput={(e) => set({ [k]: e.currentTarget.value })} />
            </Field>
          ))}
        </div>
      </main>

      <section class="look">
        <div class="tabs">
          {current && (
            <button class={`tab ${image.kind === 'actuelle' ? 'on' : ''}`} onClick={() => setImage({ kind: 'actuelle' })}>
              Image actuelle
            </button>
          )}
          <button
            class={`tab ${image.kind === 'composer' ? 'on' : ''}`}
            onClick={() => {
              if (image.kind === 'composer') return;
              setImage({ kind: 'composer', spec: (base?.['apparence'] as CharSpec | undefined) ?? DEFAULT_SPEC });
              setDirty(true);
            }}
            data-testid="onglet-composer"
          >
            Composer
          </button>
          <button
            class={`tab ${image.kind === 'importer' ? 'on' : ''}`}
            onClick={() => {
              if (image.kind !== 'importer')
                setImage({ kind: 'importer', src: null, name: '', options: { fond: true, contour: true, miroir: false, planche: false } });
              setDirty(true);
            }}
            data-testid="onglet-importer"
          >
            Importer une image
          </button>
        </div>
        {image.kind === 'composer' && (
          <Composer
            spec={image.spec}
            onChange={(spec) => {
              setImage({ kind: 'composer', spec });
              setDirty(true);
            }}
          />
        )}
        {image.kind === 'importer' && (
          <Importer
            mode={image}
            onChange={(m) => {
              setImage(m);
              setDirty(true);
            }}
          />
        )}
        {image.kind === 'actuelle' && (
          <p class="help">C'est l'image enregistrée dans le dossier du client. Pour la changer : « Composer » ou « Importer une image ».</p>
        )}
        {prepared.erreur && <p class="msg bad">{prepared.erreur}</p>}
        {prepared.notes.length > 0 && <p class="help">{prepared.notes.join(' ')}</p>}
        <h3>Aperçu animé</h3>
        <Preview get={() => spriteRef.current} />
        <p class="help">
          {prepared.canvas && prepared.canvas.width === 128
            ? 'Planche complète : immobile, marche, assis.'
            : 'Image simple : le jeu la fait rebondir et se balancer tout seul.'}
        </p>
        <h3>Habits de mariage (Las Vegas)</h3>
        <HabitsMariage get={() => spriteRef.current} cou={form.mariageCou} onCou={(v) => set({ mariageCou: v })} />
        <div class="actions">
          <button class="btn primary big" disabled={busy} onClick={save} data-testid="enregistrer">
            {busy ? 'Enregistrement…' : current ? 'Enregistrer les modifications' : 'Créer ce client'}
          </button>
          {current && (
            <button class="btn big" disabled={busy} onClick={supprimer} data-testid="supprimer">
              Supprimer ce client
            </button>
          )}
          {current && !dirty && (
            <a class="btn big" href={`/?client=${current}`} target="jeu-test" data-testid="tester">
              Tester dans le jeu
            </a>
          )}
        </div>
        {message && (
          <div class={`msg ${message.ok ? 'ok' : 'bad'}`} data-testid="message">
            {message.lignes.map((l) => (
              <p>{l}</p>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function savedMessage(id: string): { ok: boolean; lignes: string[] } {
  return {
    ok: true,
    lignes: [
      `Enregistré dans src/content/npcs/${id}/`,
      'Si le jeu est ouvert dans un autre onglet, il se recharge tout seul. Clique sur « Tester dans le jeu » pour le voir arriver.',
    ],
  };
}

function toRgba(p: { w: number; h: number; data: Uint8Array }): Rgba {
  return { w: p.w, h: p.h, data: new Uint8ClampedArray(p.data) };
}

function Field({ label, help, children }: { label: string; help?: string; children: preact.ComponentChildren }) {
  return (
    <div class="field">
      <span class="field-label">{label}</span>
      {children}
      {help && <span class="help">{help}</span>}
    </div>
  );
}

/** Le client en robe et en costume, comme au mariage dans le jeu ; on peut monter ou descendre le cou si l'habit tombe mal. */
function HabitsMariage({ get, cou, onCou }: { get: () => HTMLCanvasElement | null; cou: string; onCou: (v: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const decalage = Math.max(-10, Math.min(10, Math.round(num(cou) || 0)));
  useEffect(() => {
    let stop = false;
    const draw = () => {
      if (stop) return;
      const out = ref.current;
      const src = get();
      if (out && src) {
        const ctx = out.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = '#3a2f48';
        ctx.fillRect(0, 0, out.width, out.height);
        (['aucune', 'robe', 'costume'] as const).forEach((t, i) => {
          const c = document.createElement('canvas');
          c.width = src.width;
          c.height = src.height;
          const cx = c.getContext('2d')!;
          cx.drawImage(src, 0, 0);
          if (t !== 'aucune') {
            const img = cx.getImageData(0, 0, c.width, c.height);
            habiller(img.data, c.width, c.height, t as Tenue, { cou: decalage });
            cx.putImageData(img, 0, 0);
          }
          ctx.drawImage(c, 0, 0, 32, 32, 16 + i * 144, 8, 128, 128);
        });
      }
      requestAnimationFrame(draw);
    };
    draw();
    return () => {
      stop = true;
    };
  }, [decalage]);
  return (
    <div class="field">
      <canvas ref={ref} width={448} height={144} data-testid="apercu-mariage" />
      <span class="help">Sans habits · en robe et voile · en costume. Les habits sont dessinés par-dessus son image, à partir du cou.</span>
      <label class="field-label">
        Hauteur du cou : {decalage > 0 ? `+${decalage}` : decalage} (0 = calculé tout seul ; + = plus bas, − = plus haut)
      </label>
      <input type="range" min="-10" max="10" step="1" value={String(decalage)} onInput={(e) => onCou(e.currentTarget.value)} data-testid="champ-mariage-cou" />
    </div>
  );
}

function Preview({ get }: { get: () => HTMLCanvasElement | null }) {
  const scene = useRef<HTMLCanvasElement>(null);
  const rows = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const a = startScene(scene.current!, get);
    const b = startRows(rows.current!, get);
    return () => {
      a();
      b();
    };
  }, []);
  return (
    <div class="preview">
      <canvas ref={scene} width={640} height={256} data-testid="apercu" />
      <canvas ref={rows} width={480} height={192} />
    </div>
  );
}

function Composer({ spec, onChange }: { spec: CharSpec; onChange: (s: CharSpec) => void }) {
  const up = (patch: Partial<CharSpec>) => onChange({ ...spec, ...patch });
  const choice = <K extends keyof typeof CHOIX>(key: K, label: string, fallback: string) => (
    <Field label={label}>
      <select value={(spec[key as keyof CharSpec] as string | undefined) ?? fallback} onChange={(e) => up({ [key]: e.currentTarget.value } as Partial<CharSpec>)}>
        {Object.entries(CHOIX[key]).map(([v, l]) => (
          <option value={v}>{l as string}</option>
        ))}
      </select>
    </Field>
  );
  const color = (key: keyof CharSpec, label: string) => (
    <Field label={label}>
      <input type="color" value={(spec[key] as string | undefined) ?? '#888888'} onInput={(e) => up({ [key]: e.currentTarget.value } as Partial<CharSpec>)} />
    </Field>
  );
  const optional = (key: keyof CharSpec, label: string, def: string) => (
    <Field label={label}>
      <span class="opt">
        <input type="checkbox" checked={!!spec[key]} onChange={(e) => up({ [key]: e.currentTarget.checked ? def : undefined } as Partial<CharSpec>)} />
        {spec[key] && (
          <input type="color" value={spec[key] as string} onInput={(e) => up({ [key]: e.currentTarget.value } as Partial<CharSpec>)} />
        )}
      </span>
    </Field>
  );
  const flag = (key: 'crocs' | 'cigare' | 'cernes' | 'dentOr' | 'bande', label: string) => (
    <Field label={label}>
      <input type="checkbox" checked={!!spec[key]} onChange={(e) => up({ [key]: e.currentTarget.checked || undefined })} data-testid={`flag-${key}`} />
    </Field>
  );
  return (
    <div class="composer">
      <div class="row-btns">
        <button class="btn" onClick={() => onChange(randomSpec())} data-testid="hasard">
          🎲 Au hasard
        </button>
        <label class="check">
          <input
            type="checkbox"
            checked={spec.format === 'simple'}
            onChange={(e) => up({ format: e.currentTarget.checked ? 'simple' : 'planche' })}
          />
          Image simple (sinon planche animée)
        </label>
      </div>
      <div class="grid four">
        {choice('tete', 'Corps / tête', 'humain')}
        {color('peau', spec.tete === 'casque' ? 'Peau (cachée)' : 'Peau / pelage')}
        {choice('coiffure', 'Cheveux', 'court')}
        {color('cheveux', spec.tete === 'casque' ? 'Plumet' : 'Couleur cheveux')}
        {choice('habit', 'Habit', 'normal')}
        {color('haut', 'Haut')}
        {color('bas', 'Bas')}
        {choice('motif', 'Motif', 'aucun')}
        {choice('chapeau', 'Chapeau', 'aucun')}
        {color('chapeauCouleur', 'Couleur chapeau')}
        {choice('lunettes', 'Lunettes', 'aucune')}
        {choice('accessoire', 'Accessoire', 'aucun')}
        {optional('cravate', 'Cravate', '#c4373b')}
        {optional('collier', 'Collier', '#f8d870')}
        {choice('echarpe', 'Écharpe', 'aucune')}
        {optional('barbe', 'Barbe', '#4a2a18')}
        {optional('moustache', 'Moustache', '#4a2a18')}
        {optional('cape', 'Cape', '#141018')}
        {flag('crocs', 'Crocs')}
        {flag('cigare', 'Cigare')}
        {flag('cernes', 'Cernes')}
        {flag('dentOr', 'Dent en or')}
        {flag('bande', 'En bande (2 copains)')}
      </div>
    </div>
  );
}

function Importer({ mode, onChange }: { mode: Extract<ImageMode, { kind: 'importer' }>; onChange: (m: ImageMode) => void }) {
  const [error, setError] = useState('');
  const take = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const src = await readFile(file);
      const isSheet = looksLikeSheet(src);
      const exact = (src.w === 32 && src.h === 32) || isSheet;
      onChange({
        kind: 'importer',
        src,
        name: file.name,
        options: { fond: !hasTransparency(src), contour: !exact, miroir: false, planche: isSheet },
      });
    } catch {
      setError("Impossible de lire cette image. Essaie un fichier PNG ou JPG.");
    }
  };
  const opt = (k: keyof ImportOptions, label: string) => (
    <label class="check">
      <input type="checkbox" checked={mode.options[k]} onChange={(e) => onChange({ ...mode, options: { ...mode.options, [k]: e.currentTarget.checked } })} />
      {label}
    </label>
  );
  return (
    <div class="importer">
      <label
        class="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void take(e.dataTransfer?.files[0]);
        }}
      >
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => void take(e.currentTarget.files?.[0])} data-testid="fichier" />
        <b>{mode.src ? `📄 ${mode.name} (${mode.src.w}×${mode.src.h})` : 'Choisis une image ou glisse-la ici'}</b>
        <span class="help">
          Idéal : PNG de 32×32 (ou planche de 128×96) à fond transparent, personnage tourné vers la droite. Sinon l'atelier l'ajuste tout seul.
        </span>
      </label>
      {error && <p class="msg bad">{error}</p>}
      {mode.src && (
        <div class="checks">
          {opt('fond', 'Enlever le fond')}
          {opt('contour', 'Contour sombre')}
          {opt('miroir', 'Retourner (regarder à droite)')}
          {opt('planche', "C'est une planche de 12 images")}
        </div>
      )}
    </div>
  );
}

type OngletId = 'personnages' | 'cartes' | 'prix' | 'patron';
const ONGLET_CLE = 'atelier/onglet';

/** Trois onglets : Personnages (l'atelier des clients), Cartes (lecture seule) et Prix. Tous restent affichés en mémoire pour ne rien perdre en changeant d'onglet. */
function Racine() {
  // /atelier?onglet=cartes (ou prix) ouvre directement cet onglet (le « # » de l'adresse sert déjà à retenir le client ouvert) ;
  // sinon le dernier onglet utilisé (l'atelier se recharge tout seul quand un fichier du jeu change)
  const voulu = new URLSearchParams(location.search).get('onglet') ?? (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(ONGLET_CLE) : null);
  const [onglet, setOnglet] = useState<OngletId>(voulu === 'cartes' || voulu === 'prix' || voulu === 'patron' ? voulu : 'personnages');
  const aller = (o: OngletId) => {
    setOnglet(o);
    try {
      sessionStorage.setItem(ONGLET_CLE, o);
    } catch {
      // pas de stockage : tant pis
    }
  };
  return (
    <>
      <nav class="onglets" role="tablist">
        <button role="tab" class={onglet === 'personnages' ? 'on' : ''} aria-selected={onglet === 'personnages'} onClick={() => aller('personnages')} data-testid="onglet-personnages">
          👤 Personnages
        </button>
        <button role="tab" class={onglet === 'cartes' ? 'on' : ''} aria-selected={onglet === 'cartes'} onClick={() => aller('cartes')} data-testid="onglet-cartes">
          🃏 Cartes
        </button>
        <button role="tab" class={onglet === 'prix' ? 'on' : ''} aria-selected={onglet === 'prix'} onClick={() => aller('prix')} data-testid="onglet-prix">
          💰 Prix
        </button>
        <button role="tab" class={onglet === 'patron' ? 'on' : ''} aria-selected={onglet === 'patron'} onClick={() => aller('patron')} data-testid="onglet-patron">
          👔 Patron
        </button>
      </nav>
      <div hidden={onglet !== 'personnages'}>
        <Atelier />
      </div>
      <div hidden={onglet !== 'cartes'}>
        <OngletCartes />
      </div>
      <div hidden={onglet !== 'prix'}>
        <OngletPrix />
      </div>
      <div hidden={onglet !== 'patron'}>
        <OngletPatron />
      </div>
    </>
  );
}

render(<Racine />, document.getElementById('atelier')!);
