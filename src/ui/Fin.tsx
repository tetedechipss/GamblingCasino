// Écran de fin du voyage (Las Vegas) : textes drôles de fin.json + statistiques de toute la partie.
// Puis « Continuer à jouer » : le casino reste ouvert, la partie continue normalement.
import type { Session } from '../app/session.ts';
import { formatMoney, formatNumber } from '../sim/format.ts';
import { totauxVoyage } from '../sim/progression.ts';
import type { GameState } from '../sim/types.ts';
import { useStore } from './hooks.ts';

function duree(sec: number): string {
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/** Statistiques de tout le voyage, plus quelques-unes calculées (temps, collection…). */
export function statsFin(s: GameState): Record<string, number> {
  return {
    ...totauxVoyage(s),
    temps: s.meta.fin?.temps ?? s.time,
    collection: Object.keys(s.seen).length,
    cartes: s.cartes.length,
    traits: s.meta.traits.length,
    reputation: s.meta.reputationTotale,
  };
}

export function FinScreen({ session }: { session: Session }) {
  const open = useStore(session.fin);
  useStore(session.version);
  const s = session.state;
  if (!open && !(s.meta.fin && !s.meta.fin.vue)) return null;
  const f = session.content.fin;
  const st = statsFin(s);
  const val = (k: string, format?: string) => {
    const n = st[k] ?? 0;
    return format === 'argent' ? formatMoney(n) : format === 'duree' ? duree(n) : formatNumber(Math.round(n));
  };
  const titre = f.titres.find((t) => (st[t.si] ?? 0) >= t.min);
  const close = () => {
    if (s.meta.fin) s.meta.fin.vue = true;
    session.fin.set(false);
    session.saveNow();
    session.notify();
  };
  return (
    <div class="panel-backdrop center fin-backdrop">
      <section class="panel fin" role="dialog" aria-label={f.titre} data-testid="fin">
        <div class="fin-confettis" aria-hidden="true">
          {['🎉', '🎰', '✨', '🃏', '💰', '🎲', '⭐', '🎉'].map((ch, i) => (
            <span key={i} style={{ left: `${(i * 13 + 5) % 95}%`, animationDelay: `${(i % 5) * 0.4}s` }}>
              {ch}
            </span>
          ))}
        </div>
        <h2>{f.titre}</h2>
        <p class="fin-sous-titre">{f.sousTitre}</p>
        {titre && (
          <p class="fin-titre-honneur">
            Ton titre : <b>{titre.texte}</b>
          </p>
        )}
        <ul class="fin-stats">
          {f.lignes
            .filter((l) => (st[l.stat] ?? 0) > 0)
            .map((l) => (
              <li key={l.stat}>
                {l.texte.replace(/\{(\w+)\}/g, (_m, k: string) => (k === 'n' ? val(l.stat, l.format) : val(k)))}
              </li>
            ))}
        </ul>
        {f.conclusion.map((t, i) => (
          <p key={i} class="hint">
            {t}
          </p>
        ))}
        <button class="big-action primary" onClick={close} data-testid="fin-continuer">
          Continuer à jouer
        </button>
      </section>
    </div>
  );
}
