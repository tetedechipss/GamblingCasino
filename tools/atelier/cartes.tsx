// Onglet « Cartes » de l'atelier : lecture seule. Il lit directement les fichiers de données du jeu
// (src/content : cards.json, traits.json, reputation.json) par le même chargement que le jeu,
// donc il est toujours à jour. Les cartes ont exactement le même dessin que dans le jeu (src/ui/Carte.tsx).
// Comme tout l'atelier, il n'existe pas dans la version en ligne.
import { useMemo, useState } from 'preact/hooks';
import { loadContent } from '../../src/content/index.ts';
import { CarteVisuelle, FAMILLE_CARTE, FAMILLES_ORDRE, RARETE_CARTE, TraitTile, trierCartes } from '../../src/ui/Carte.tsx';
import type { FamilleCarte, NoeudDef, RareteCarte } from '../../src/sim/types.ts';

type SousOnglet = 'cartes' | 'traits' | 'reputation';

const RARETES: RareteCarte[] = ['commun', 'rare', 'epique', 'legendaire'];

/** Regroupe une liste déjà triée par catégorie. */
function parFamille<T extends { famille?: FamilleCarte }>(liste: T[]): [FamilleCarte, T[]][] {
  return FAMILLES_ORDRE.map((f) => [f, liste.filter((x) => (x.famille ?? 'patron') === f)] as [FamilleCarte, T[]]).filter(([, l]) => l.length > 0);
}

export function OngletCartes() {
  const content = useMemo(() => loadContent(), []);
  const [sous, setSous] = useState<SousOnglet>('cartes');
  const cartes = useMemo(() => trierCartes(Object.values(content.cartes)), [content]);
  const traits = useMemo(() => trierCartes(Object.values(content.traits).map((t) => ({ ...t, famille: t.famille ?? ('patron' as FamilleCarte) }))), [content]);
  const noeuds = useMemo(() => Object.values(content.arbre), [content]);

  const nbSeries = new Set(cartes.map((c) => c.serie)).size;
  return (
    <div class="cartes-atelier" data-testid="onglet-cartes-contenu">
      <div class="sous-onglets" role="tablist">
        <button role="tab" class={sous === 'cartes' ? 'on' : ''} aria-selected={sous === 'cartes'} onClick={() => setSous('cartes')} data-testid="sous-cartes">
          Cartes ({cartes.length})
        </button>
        <button role="tab" class={sous === 'traits' ? 'on' : ''} aria-selected={sous === 'traits'} onClick={() => setSous('traits')} data-testid="sous-traits">
          Traits de patron ({traits.length})
        </button>
        <button role="tab" class={sous === 'reputation' ? 'on' : ''} aria-selected={sous === 'reputation'} onClick={() => setSous('reputation')} data-testid="sous-reputation">
          Réputation ({noeuds.length})
        </button>
        <span class="sub">Lecture seule : pour changer une carte, on modifie le fichier de données du jeu. Cette page se met à jour toute seule.</span>
      </div>

      {sous === 'cartes' && (
        <div class="cartes-page">
          <p class="note">
            {nbSeries} cartes, {cartes.length} versions en tout. Triées par catégorie, puis par rareté ({RARETES.map((r) => RARETE_CARTE[r]).join(', ')}).
          </p>
          {parFamille(cartes).map(([f, liste]) => (
            <section key={f}>
              <h2>
                {FAMILLE_CARTE[f].icone} {FAMILLE_CARTE[f].nom} <small>({liste.length})</small>
              </h2>
              <div class="cartes-grille">
                {liste.map((c) => (
                  <figure key={c.id}>
                    <CarteVisuelle card={c} content={content} petite />
                    <figcaption>{c.id}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {sous === 'traits' && (
        <div class="cartes-page">
          <p class="note">Les cartes d'héritage : le joueur en choisit une à chaque déménagement. Triées par catégorie, puis par rareté.</p>
          {parFamille(traits).map(([f, liste]) => (
            <section key={f}>
              <h2>
                {FAMILLE_CARTE[f].icone} {FAMILLE_CARTE[f].nom} <small>({liste.length})</small>
              </h2>
              <div class="cartes-grille">
                {liste.map((t) => (
                  <figure key={t.id}>
                    <TraitTile content={content} trait={t} />
                    <figcaption>{t.id}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {sous === 'reputation' && <Reputation noeuds={noeuds} />}
    </div>
  );
}

function Reputation({ noeuds }: { noeuds: NoeudDef[] }) {
  // les branches dans l'ordre du fichier ; dans une branche, les moins chères d'abord
  const branches = [...new Set(noeuds.map((n) => n.branche))];
  const nom = (id?: string) => noeuds.find((n) => n.id === id)?.nom ?? id;
  return (
    <div class="cartes-page">
      <p class="note">L'arbre de Réputation (acheté avec les points gagnés à chaque déménagement). Rangé par branche, puis par prix.</p>
      {branches.map((b) => {
        const liste = noeuds.filter((n) => n.branche === b).sort((x, y) => x.cout - y.cout);
        return (
          <section key={b}>
            <h2>
              {b} <small>({liste.length})</small>
            </h2>
            <div class="reputation-grille">
              {liste.map((n) => (
                <div class="noeud" key={n.id} data-testid={`noeud-${n.id}`}>
                  <b>{n.nom}</b>
                  <span class="effet">{n.effet}</span>
                  <span class="desc">{n.description}</span>
                  <span class="prix">
                    ⭐ {n.cout} par niveau · {n.niveaux} niveau{n.niveaux > 1 ? 'x' : ''}
                    {n.requis ? ` · demande « ${nom(n.requis)} »` : ''}
                  </span>
                  <small class="id">{n.id}</small>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
