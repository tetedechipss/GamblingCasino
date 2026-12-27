// L'onglet « Magasin » de la Boutique : gemmes, pub, articles et quêtes.
import { useEffect, useState } from 'preact/hooks';
import type { Session } from '../app/session.ts';
import { formatMoney } from '../sim/format.ts';
import { boostsActifs, sommeArticle } from '../sim/magasin.ts';
import { avancement } from '../sim/quetes.ts';
import type { ArticleMagasin, QueteDef } from '../sim/types.ts';

/** 299 → « 4min59s » */
const minSec = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}min${String(s % 60).padStart(2, '0')}s` : `${s}s`);
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Nombre avec une décimale seulement s'il en faut (étoiles), sans zéros inutiles. */
function nb(n: number): string {
  if (n >= 1_000_000) return formatMoney(n).replace(' $', '');
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');
}

function Gemmes({ n }: { n: number }) {
  return (
    <span class="gemmes" data-testid="gemmes">
      💎 <b>{n}</b>
    </span>
  );
}

export function Magasin({ session }: { session: Session }) {
  const s = session.state;
  const c = session.content;
  // le décompte de la pub et les bonus en cours bougent chaque seconde
  const [, tic] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tic((v) => v + 1), 500);
    return () => clearInterval(t);
  }, []);
  const gemmes = s.meta.gemmes;
  const attente = session.attentePub();
  const b = s.boosts;

  const articleCard = (a: ArticleMagasin) => {
    const e = a.effet;
    const peut = gemmes >= a.prix;
    const detail =
      e.type === 'argent' ? `≈ ${formatMoney(sommeArticle(s, c, e.secondes, e.minimumBail))}` : e.type === 'accelerateur' ? `×${e.vitesse} · ${mmss(e.secondes)}` : e.type === 'buff-employes' || e.type === 'buff-equipements' ? `+1 niveau · ${mmss(e.secondes)}` : '';
    return (
      <article class="card article" key={a.id} data-testid={`article-${a.id}`}>
        <div class="article-emoji" aria-hidden="true">
          {a.emoji}
        </div>
        <div class="card-main">
          <h3>{a.nom}</h3>
          <p class="desc">{a.description}</p>
          {detail && <p class="stats dim">{detail}</p>}
        </div>
        <button class={`buy ${peut ? '' : 'poor'}`} disabled={!peut} onClick={() => session.acheterArticle(a.id)} data-testid={`acheter-${a.id}`}>
          💎 {a.prix}
        </button>
      </article>
    );
  };

  const etat = (q: QueteDef) => s.meta.quetes[q.id];
  const quetes = [...c.quetes].sort((x, y) => {
    const rang = (q: QueteDef) => (etat(q) === 'finie' ? 0 : etat(q) === 'prise' ? 2 : 1);
    if (rang(x) !== rang(y)) return rang(x) - rang(y);
    if (rang(x) === 1) {
      const p = (q: QueteDef) => {
        const a = avancement(s, c, q);
        return Math.min(1, a.actuel / Math.max(1e-9, a.cible));
      };
      return p(y) - p(x);
    }
    return 0;
  });

  return (
    <>
      <div class="magasin-tete">
        <Gemmes n={gemmes} />
        <button class="pub-btn" disabled={attente > 0} onClick={() => void session.regarderPubGemmes()} data-testid="regarder-pub">
          📺 Regarder une pub : +{c.magasin.pub.gemmes} 💎{attente > 0 ? ` (dans ${minSec(attente)})` : ''}
        </button>
      </div>
      {boostsActifs(s) && (
        <div class="boosts-actifs" data-testid="boosts-actifs">
          {b.temps > 0 && <span class="chip">⏩ ×{b.vitesse} : {mmss(b.temps)}</span>}
          {b.employes > 0 && <span class="chip">👔 +1 niveau : {mmss(b.employes)}</span>}
          {b.equipements > 0 && <span class="chip">🎰 +1 niveau : {mmss(b.equipements)}</span>}
        </div>
      )}
      {c.magasin.articles.map(articleCard)}
      <h3 class="quetes-titre">Quêtes</h3>
      <p class="hint">Finis des défis pour gagner des gemmes. Ça prend du temps : c'est fait pour !</p>
      {quetes.map((q) => {
        const a = avancement(s, c, q);
        const fin = etat(q) !== undefined;
        const ratio = fin ? 1 : Math.min(1, a.actuel / Math.max(1e-9, a.cible));
        return (
          <div class={`quete ${etat(q) ?? ''}`} key={q.id} data-testid={`quete-${q.id}`}>
            <div class="quete-texte">
              <b>{q.nom}</b>
              <span class="dim">{q.description}</span>
              <span class="quete-barre" aria-hidden="true">
                <span style={{ width: `${Math.round(ratio * 100)}%` }} />
              </span>
              <span class="quete-chiffres">{fin ? '✓' : `${nb(Math.min(a.actuel, a.cible))} / ${nb(a.cible)}`}</span>
            </div>
            {etat(q) === 'finie' ? (
              <button class="buy" onClick={() => session.prendreQuete(q.id)} data-testid={`prendre-${q.id}`}>
                Prendre +{q.gemmes} 💎
              </button>
            ) : etat(q) === 'prise' ? (
              <span class="quete-prise">Prise ✓</span>
            ) : (
              <span class="quete-gain">+{q.gemmes} 💎</span>
            )}
          </div>
        );
      })}
    </>
  );
}
