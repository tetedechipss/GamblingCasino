// Atelier, onglet « Patron » : les phrases du patron (le personnage du joueur). Écrit dans src/content/texts.json.
import { useEffect, useState } from 'preact/hooks';

const API = '/api/atelier/patron';
const CHAMPS: [string, string, string][] = [
  ['criPatron', 'Jackpot (cas général)', 'Ce qu’il hurle quand le casino paie un jackpot.'],
  ['criPatronMachine', 'Jackpot sur une machine à sous', 'Utilisé de temps en temps à la place des phrases ci-dessus.'],
  ['criPatronCroupier', 'Jackpot à une table', 'Quand le jackpot tombe sur une table tenue par un dealer.'],
  ['rirePatron', 'Gros gain (cas général)', 'Ce qu’il crie en courant de joie quand un client perd gros.'],
  ['rirePatronMachine', 'Gros gain sur une machine à sous', 'Utilisé de temps en temps à la place des phrases ci-dessus.'],
];

export function OngletPatron() {
  const [vals, setVals] = useState<Record<string, string> | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; lignes: string[] } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(API)
      .then((r) => r.json() as Promise<Record<string, string[]>>)
      .then((j) => setVals(Object.fromEntries(CHAMPS.map(([k]) => [k, (j[k] ?? []).join('\n')]))))
      .catch(() => setMsg({ ok: false, lignes: ['Impossible de lire les phrases du patron.'] }));
  }, []);

  async function save(): Promise<void> {
    if (!vals) return;
    setBusy(true);
    try {
      const body = Object.fromEntries(CHAMPS.map(([k]) => [k, vals[k]!.split('\n')]));
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const res = (await r.json()) as { ok: boolean; erreurs?: string[] };
      setMsg(res.ok ? { ok: true, lignes: ['Phrases du patron enregistrées.'] } : { ok: false, lignes: res.erreurs ?? ['Enregistrement impossible.'] });
    } catch {
      setMsg({ ok: false, lignes: ["Le serveur de l'atelier ne répond pas. Relance « npm run npc »."] });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style="max-width:900px;margin:0 auto;padding:16px">
      <h2>👔 Le patron (ton personnage)</h2>
      <p>Une phrase par ligne : le jeu en choisit une au hasard.</p>
      {!vals && !msg && <p>Chargement…</p>}
      {vals &&
        CHAMPS.map(([k, label, help]) => (
          <label style="display:block;margin:12px 0">
            <b>{label}</b>
            <br />
            <small>{help}</small>
            <textarea
              rows={4}
              style="width:100%"
              value={vals[k]}
              onInput={(e) => setVals({ ...vals, [k]: e.currentTarget.value })}
              data-testid={`patron-${k}`}
            />
          </label>
        ))}
      {vals && (
        <button class="btn primary big" disabled={busy} onClick={save} data-testid="patron-enregistrer">
          {busy ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      )}
      {msg && (
        <div class={`msg ${msg.ok ? 'ok' : 'bad'}`} data-testid="patron-message">
          {msg.lignes.map((l) => (
            <p>{l}</p>
          ))}
        </div>
      )}
    </main>
  );
}
