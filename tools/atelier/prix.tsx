// Atelier, onglet « Prix » : tous les prix du jeu à régler à la main (jeux, employés, déménagement, améliorations).
// Il lit et écrit src/content/prix.json par l'API de l'atelier (tools/atelier/plugin.ts). Comme tout l'atelier, il n'existe pas dans la version en ligne.
import { useEffect, useState } from 'preact/hooks';
import equipmentData from '../../src/content/equipment.json';
import staffData from '../../src/content/staff.json';
import venuesData from '../../src/content/venues.json';
import type { PrixData } from './prix.ts';

const API = '/api/atelier/prix';
/** Un enregistrement vient d'avoir lieu : le serveur recharge la page, on garde le message. */
const SAVED = 'atelier-prix/enregistre';

interface JeuDef {
  id: string;
  nom: string;
  nomCourt?: string;
  categorie: string;
  lieux: string[];
}
interface EmployeDef {
  id: string;
  nom: string;
  tache: string;
  lieuMin?: number;
}
interface LieuDef {
  id: string;
  numero: number;
  nom: string;
}

const jeux = equipmentData as unknown as JeuDef[];
const employes = staffData as unknown as EmployeDef[];
const lieux = [...(venuesData as unknown as LieuDef[])].sort((a, b) => a.numero - b.numero);
const CATEGORIE: Record<string, string> = { table: '🃏 Tables', machine: '🎰 Machines', deco: '🛋 Décoration' };
const CATEGORIES = ['table', 'machine', 'deco'];

const dollars = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} $`;
const fr = (n: number) => String(Math.round(n * 1e6) / 1e6).replace('.', ',');

/** Un nombre à saisir : accepte la virgule, garde ce qu'on tape tant que ce n'est pas un nombre, vide possible si `facultatif`. */
function Num({
  value,
  onChange,
  facteur = 1,
  facultatif = false,
  placeholder,
  etiquette,
  large = false,
}: {
  value: number | null | undefined;
  onChange: (v: number | undefined) => void;
  /** 100 : la valeur 0,5 s'écrit 50 (pour les pourcentages). */
  facteur?: number;
  facultatif?: boolean;
  placeholder?: string;
  etiquette: string;
  large?: boolean;
}) {
  const montre = (v: number | null | undefined) => (v === null || v === undefined ? '' : fr(v * facteur));
  const [txt, setTxt] = useState(montre(value));
  // la valeur change ailleurs (annuler, supprimer une ligne…) : on réécrit, sauf si ce qui est tapé la représente déjà
  useEffect(() => {
    const p = txt.trim() === '' ? undefined : Number(txt.replace(',', '.').replace(/\s/g, ''));
    const meme = p === undefined ? value === null || value === undefined : Number.isFinite(p) && Math.abs(p / facteur - (value ?? NaN)) < 1e-9;
    if (!meme) setTxt(montre(value));
  }, [value]);
  const saisie = (t: string) => {
    setTxt(t);
    if (t.trim() === '') {
      if (facultatif) onChange(undefined);
      return;
    }
    const n = Number(t.replace(',', '.').replace(/\s/g, ''));
    if (Number.isFinite(n) && n >= 0) onChange(n / facteur);
  };
  return (
    <input
      class={`prix-num ${large ? 'large' : ''}`}
      type="text"
      inputMode="decimal"
      value={txt}
      placeholder={placeholder}
      aria-label={etiquette}
      onInput={(e) => saisie((e.target as HTMLInputElement).value)}
      onBlur={() => setTxt(montre(value))}
    />
  );
}

type Sous = 'jeux' | 'employes' | 'demenagement' | 'ameliorations';

export function OngletPrix() {
  const [data, setData] = useState<PrixData | null>(null);
  const [initial, setInitial] = useState('');
  const [sous, setSous] = useState<Sous>('jeux');
  const [message, setMessage] = useState<{ ok: boolean; lignes: string[] } | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [lieuVu, setLieuVu] = useState(lieux[0]!.id);

  const charger = () =>
    fetch(API)
      .then((r) => r.json() as Promise<PrixData>)
      .then((d) => {
        setData(d);
        setInitial(JSON.stringify(d));
      })
      .catch(() => setMessage({ ok: false, lignes: ['Impossible de lire les prix : l’atelier doit tourner avec npm run npc (ou npm run dev).'] }));
  useEffect(() => {
    void charger();
    try {
      const t = Number(sessionStorage.getItem(SAVED));
      if (t && Date.now() - t < 15_000) setMessage({ ok: true, lignes: ['Prix enregistrés dans src/content/prix.json. Le jeu les utilise tout de suite (recharge la page du jeu).'] });
      sessionStorage.removeItem(SAVED);
    } catch {
      // pas de stockage : tant pis pour le message
    }
  }, []);

  const modifie = data !== null && JSON.stringify(data) !== initial;
  /** Change les prix (copie), sans toucher à l'état d'avant. */
  const maj = (f: (d: PrixData) => void) => {
    setData((d) => {
      if (!d) return d;
      const n = structuredClone(d);
      f(n);
      return n;
    });
    setMessage(null);
  };

  const enregistrer = async () => {
    if (!data) return;
    setEnCours(true);
    try {
      sessionStorage.setItem(SAVED, String(Date.now()));
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      const j = (await r.json()) as { ok: boolean; erreurs?: string[] };
      if (j.ok) {
        setInitial(JSON.stringify(data));
        setMessage({ ok: true, lignes: ['Prix enregistrés dans src/content/prix.json.'] });
      } else {
        sessionStorage.removeItem(SAVED);
        setMessage({ ok: false, lignes: j.erreurs ?? ['Enregistrement refusé.'] });
      }
    } catch {
      sessionStorage.removeItem(SAVED);
      setMessage({ ok: false, lignes: ['Enregistrement impossible : l’atelier ne répond pas.'] });
    }
    setEnCours(false);
  };

  if (!data) return <div class="prix-atelier">{message ? <p class={`msg ${message.ok ? 'ok' : 'bad'}`}>{message.lignes.join(' ')}</p> : <p>Chargement des prix…</p>}</div>;

  const multLieu = (id: string) => data.lieux[id]?.multPrix ?? 1;
  const lieuDe = (j: JeuDef) => lieux.find((l) => j.lieux.includes(l.id));
  const nomJeu = (j: JeuDef) => j.nomCourt ?? j.nom;

  // ---------- Jeux ----------
  const PageJeux = () => (
    <>
      <p class="note">
        Prix de base de chaque table, machine et décoration. Dans un lieu, le prix du jeu est multiplié par le « multiplicateur de prix » du lieu (onglet Déménagement) ; chaque exemplaire de plus coûte <b>croissance</b> fois plus cher que le
        précédent.
      </p>
      <div class="prix-ligne">
        <label>
          Croissance du prix par exemplaire posé (1,15 = +15 %) <Num value={data.croissance} onChange={(v) => v !== undefined && maj((d) => void (d.croissance = v))} etiquette="Croissance du prix" />
        </label>
      </div>
      {lieux.map((l) => {
        const dedans = jeux.filter((j) => lieuDe(j) === l);
        if (!dedans.length) return null;
        return (
          <section key={l.id}>
            <h2>
              Lieu {l.numero} · {l.nom} <small>(prix × {fr(multLieu(l.id))})</small>
            </h2>
            {CATEGORIES.map((cat) => {
              const liste = dedans.filter((j) => j.categorie === cat).sort((a, b) => (data.equipements[a.id] ?? 0) - (data.equipements[b.id] ?? 0));
              if (!liste.length) return null;
              return (
                <table class="prix-table" key={cat}>
                  <thead>
                    <tr>
                      <th>{CATEGORIE[cat] ?? cat}</th>
                      <th>Prix de base</th>
                      <th>Dans le jeu : 1er exemplaire</th>
                      <th>2e</th>
                      <th>3e</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liste.map((j) => {
                      const p = data.equipements[j.id] ?? 0;
                      const enJeu = (n: number) => dollars(p * multLieu(l.id) * data.croissance ** n);
                      return (
                        <tr key={j.id} data-testid={`prix-jeu-${j.id}`}>
                          <td>
                            <b>{nomJeu(j)}</b>
                            <small> {j.id}</small>
                          </td>
                          <td>
                            <Num value={p} onChange={(v) => v !== undefined && maj((d) => void (d.equipements[j.id] = v))} etiquette={`Prix de ${nomJeu(j)}`} large />
                          </td>
                          <td>{enJeu(0)}</td>
                          <td>{enJeu(1)}</td>
                          <td>{enJeu(2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              );
            })}
          </section>
        );
      })}
    </>
  );

  // ---------- Employés ----------
  const PageEmployes = () => {
    const lieu = lieux.find((l) => l.id === lieuVu) ?? lieux[0]!;
    return (
      <>
        <p class="note">
          Prix d'embauche de chaque employé. Chaque employé du même type coûte « × par embauche » fois plus cher que le précédent. Maximum vide = pas de limite (les dealers : un par table). Les employés ne s'améliorent plus, sauf les
          dealers (onglet Améliorations).
        </p>
        <div class="prix-ligne">
          <label>
            Voir les prix dans le lieu :{' '}
            <select value={lieuVu} onChange={(e) => setLieuVu((e.target as HTMLSelectElement).value)}>
              {lieux.map((l) => (
                <option key={l.id} value={l.id}>
                  Lieu {l.numero} · {l.nom} (× {fr(multLieu(l.id))})
                </option>
              ))}
            </select>
          </label>
        </div>
        <table class="prix-table">
          <thead>
            <tr>
              <th>Employé</th>
              <th>Prix de base</th>
              <th>× par embauche</th>
              <th>Maximum</th>
              <th>Prix dans ce lieu : 1er</th>
              <th>2e</th>
              <th>3e</th>
              <th>4e</th>
            </tr>
          </thead>
          <tbody>
            {employes.map((e) => {
              const v = data.employes[e.id] ?? { prix: 0, multPrixEmbauche: 1 };
              const n = (i: number) => (v.max !== undefined && i >= v.max ? '—' : dollars(v.prix * multLieu(lieu.id) * v.multPrixEmbauche ** i));
              return (
                <tr key={e.id} data-testid={`prix-employe-${e.id}`}>
                  <td>
                    <b>{e.nom}</b>
                    <small>
                      {' '}
                      {e.id}
                      {e.lieuMin ? ` · à partir du lieu ${e.lieuMin}` : ''}
                    </small>
                  </td>
                  <td>
                    <Num value={v.prix} onChange={(x) => x !== undefined && maj((d) => void (d.employes[e.id]!.prix = x))} etiquette={`Prix de ${e.nom}`} large />
                  </td>
                  <td>
                    <Num value={v.multPrixEmbauche} onChange={(x) => x !== undefined && maj((d) => void (d.employes[e.id]!.multPrixEmbauche = x))} etiquette={`Multiplicateur d'embauche de ${e.nom}`} />
                  </td>
                  <td>
                    <Num
                      value={v.max}
                      facultatif
                      placeholder={e.tache === 'distribuer' ? 'un par table' : 'aucune limite'}
                      onChange={(x) =>
                        maj((d) => {
                          if (x === undefined) delete d.employes[e.id]!.max;
                          else d.employes[e.id]!.max = Math.max(1, Math.floor(x));
                        })
                      }
                      etiquette={`Nombre maximum de ${e.nom}`}
                    />
                  </td>
                  <td>{n(0)}</td>
                  <td>{n(1)}</td>
                  <td>{n(2)}</td>
                  <td>{n(3)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </>
    );
  };

  // ---------- Déménagement ----------
  const PageDemenagement = () => (
    <>
      <p class="note">
        Pour déménager vers un lieu, il faut avoir au moins cet argent (le « bail »). Le multiplicateur de prix du lieu s'applique à tous les jeux et employés de ce lieu : plus il est grand, plus tout coûte cher.
      </p>
      <table class="prix-table">
        <thead>
          <tr>
            <th>Lieu</th>
            <th>Argent minimum pour y déménager</th>
            <th>Multiplicateur de prix du lieu</th>
          </tr>
        </thead>
        <tbody>
          {lieux.map((l) => {
            const v = data.lieux[l.id] ?? { bail: 0, multPrix: 1 };
            return (
              <tr key={l.id} data-testid={`prix-lieu-${l.id}`}>
                <td>
                  <b>
                    Lieu {l.numero} · {l.nom}
                  </b>
                </td>
                <td>
                  {l.numero === 1 ? (
                    <small>lieu de départ : pas de bail</small>
                  ) : (
                    <>
                      <Num value={v.bail} onChange={(x) => x !== undefined && maj((d) => void (d.lieux[l.id]!.bail = x))} etiquette={`Bail de ${l.nom}`} large /> $
                    </>
                  )}
                </td>
                <td>
                  <Num value={v.multPrix} onChange={(x) => x !== undefined && maj((d) => void (d.lieux[l.id]!.multPrix = x))} etiquette={`Multiplicateur de prix de ${l.nom}`} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );

  // ---------- Améliorations ----------
  const PageAmeliorations = () => {
    const lieu = lieux.find((l) => l.id === lieuVu) ?? lieux[0]!;
    const dedans = jeux.filter((j) => j.categorie !== 'deco' && j.lieux.includes(lieu.id));
    let cumul = 0;
    let cumulD = 0;
    return (
      <>
        <h2>🎰 Jeux (tables et machines) : un palier par niveau</h2>
        <p class="note">
          Améliorer un jeu fait monter tous ses exemplaires d'un niveau. Le premier palier fait passer du niveau 1 au niveau 2, etc. <b>Prix</b> : multiple du prix de base du jeu, pour chaque exemplaire posé (2,5 = 2,5 fois le prix du jeu).{' '}
          <b>Gains en plus</b> : ce que le niveau ajoute aux gains du jeu. Ajoute autant de paliers que tu veux.
        </p>
        <table class="prix-table">
          <thead>
            <tr>
              <th>Niveau</th>
              <th>Prix (× prix du jeu)</th>
              <th>Gains en plus</th>
              <th>Gains totaux</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.niveauxJeux.map((n, i) => {
              cumul += n.bonus;
              return (
                <tr key={i} data-testid={`palier-jeu-${i + 2}`}>
                  <td>
                    <b>Niveau {i + 2}</b>
                  </td>
                  <td>
                    <Num value={n.prix} onChange={(x) => x !== undefined && maj((d) => void (d.niveauxJeux[i]!.prix = x))} etiquette={`Prix du niveau ${i + 2}`} />
                  </td>
                  <td>
                    + <Num value={n.bonus} facteur={100} onChange={(x) => x !== undefined && maj((d) => void (d.niveauxJeux[i]!.bonus = x))} etiquette={`Gains du niveau ${i + 2}`} /> %
                  </td>
                  <td>+ {fr(cumul * 100)} %</td>
                  <td>
                    <button
                      class="btn"
                      onClick={() =>
                        maj((d) => {
                          d.niveauxJeux.splice(i, 1);
                          for (const l of Object.values(d.niveauxJeuxPerso)) l.splice(i, 1);
                        })
                      }
                      aria-label={`Supprimer le niveau ${i + 2}`}
                    >
                      🗑
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <button
          class="btn"
          data-testid="palier-jeu-ajouter"
          onClick={() =>
            maj((d) => {
              const dernier = d.niveauxJeux[d.niveauxJeux.length - 1];
              d.niveauxJeux.push(dernier ? { prix: Math.round(dernier.prix * 2.2 * 100) / 100, bonus: dernier.bonus } : { prix: 2.5, bonus: 0.5 });
            })
          }
        >
          ➕ Ajouter un niveau ({data.niveauxJeux.length + 2})
        </button>

        <h3>Prix particuliers d'un jeu (facultatif)</h3>
        <p class="note">
          Pour fixer à la main le prix d'un niveau pour un jeu précis : écris-le dans la case (en dollars, par exemplaire, avant le multiplicateur du lieu). Case vide = le calcul ci-dessus (le chiffre grisé).
        </p>
        <div class="prix-ligne">
          <label>
            Lieu :{' '}
            <select value={lieuVu} onChange={(e) => setLieuVu((e.target as HTMLSelectElement).value)}>
              {lieux.map((l) => (
                <option key={l.id} value={l.id}>
                  Lieu {l.numero} · {l.nom}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div class="prix-defile">
          <table class="prix-table">
            <thead>
              <tr>
                <th>Jeu</th>
                {data.niveauxJeux.map((_, i) => (
                  <th key={i}>Niveau {i + 2}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dedans.map((j) => (
                <tr key={j.id}>
                  <td>
                    <b>{nomJeu(j)}</b>
                  </td>
                  {data.niveauxJeux.map((n, i) => (
                    <td key={i}>
                      <Num
                        value={data.niveauxJeuxPerso[j.id]?.[i] ?? null}
                        facultatif
                        placeholder={String(Math.round((data.equipements[j.id] ?? 0) * n.prix))}
                        etiquette={`Prix du niveau ${i + 2} de ${nomJeu(j)}`}
                        onChange={(x) =>
                          maj((d) => {
                            const l = (d.niveauxJeuxPerso[j.id] ??= []);
                            while (l.length < d.niveauxJeux.length) l.push(null);
                            l[i] = x === undefined ? null : Math.round(x);
                          })
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2>🧑‍💼 Dealers : un palier par niveau</h2>
        <p class="note">
          Seuls les dealers s'améliorent, <b>un seul à la fois</b> : le joueur choisit sur quelle table il veut son meilleur dealer. <b>Prix</b> en dollars (avant le multiplicateur du lieu), <b>Revenu</b> : ce que ce niveau ajoute aux gains de sa table (la vitesse du dealer ne change pas).
        </p>
        <table class="prix-table">
          <thead>
            <tr>
              <th>Niveau</th>
              <th>Prix</th>
              <th>Revenu en plus</th>
              <th>Total</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.niveauxDealers.map((n, i) => {
              cumulD += n.revenu;
              return (
                <tr key={i} data-testid={`palier-dealer-${i + 2}`}>
                  <td>
                    <b>Niveau {i + 2}</b>
                  </td>
                  <td>
                    <Num value={n.prix} onChange={(x) => x !== undefined && maj((d) => void (d.niveauxDealers[i]!.prix = x))} etiquette={`Prix du niveau ${i + 2} des dealers`} large /> $
                  </td>
                  <td>
                    + <Num value={n.revenu} facteur={100} onChange={(x) => x !== undefined && maj((d) => void (d.niveauxDealers[i]!.revenu = x))} etiquette={`Revenu du niveau ${i + 2}`} /> %
                  </td>
                  <td>
                    revenu + {fr(cumulD * 100)} %
                  </td>
                  <td>
                    <button class="btn" onClick={() => maj((d) => void d.niveauxDealers.splice(i, 1))} aria-label={`Supprimer le niveau ${i + 2} des dealers`}>
                      🗑
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <button
          class="btn"
          data-testid="palier-dealer-ajouter"
          onClick={() =>
            maj((d) => {
              const dernier = d.niveauxDealers[d.niveauxDealers.length - 1];
              d.niveauxDealers.push(dernier ? { prix: Math.round(dernier.prix * 2.2), revenu: dernier.revenu } : { prix: 150, revenu: 0.25 });
            })
          }
        >
          ➕ Ajouter un niveau ({data.niveauxDealers.length + 2})
        </button>
      </>
    );
  };

  const ONGLETS: [Sous, string][] = [
    ['jeux', '🃏 Jeux'],
    ['employes', '👔 Employés'],
    ['demenagement', '🚚 Déménagement'],
    ['ameliorations', '⬆ Améliorations'],
  ];
  return (
    <div class="prix-atelier" data-testid="onglet-prix-contenu">
      <div class="sous-onglets" role="tablist">
        {ONGLETS.map(([id, nom]) => (
          <button role="tab" key={id} class={sous === id ? 'on' : ''} aria-selected={sous === id} onClick={() => setSous(id)} data-testid={`sous-prix-${id}`}>
            {nom}
          </button>
        ))}
        <span class="sub prix-barre">
          {modifie ? <b class="prix-modifie">Modifications pas encore enregistrées</b> : 'Tout est enregistré.'}
          <button class="btn primary" disabled={!modifie || enCours} onClick={() => void enregistrer()} data-testid="prix-enregistrer">
            💾 Enregistrer
          </button>
          <button class="btn" disabled={!modifie || enCours} onClick={() => void charger()} data-testid="prix-annuler">
            ↩ Annuler
          </button>
        </span>
      </div>
      {message && (
        <div class={`msg ${message.ok ? 'ok' : 'bad'}`} role="status" data-testid="prix-message">
          {message.lignes.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </div>
      )}
      <div class="prix-page">
        {/* appelées comme des fonctions (pas comme des composants) : sinon la page se reconstruit à chaque touche tapée */}
        {sous === 'jeux' && PageJeux()}
        {sous === 'employes' && PageEmployes()}
        {sous === 'demenagement' && PageDemenagement()}
        {sous === 'ameliorations' && PageAmeliorations()}
      </div>
    </div>
  );
}
