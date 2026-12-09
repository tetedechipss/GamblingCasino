// Mécaniques propres aux lieux (fête du village, faveurs du parrain) ; les spectacles sont dans scene.ts.
// effets temporaires et demandes à choix (faveurs du parrain). Jamais bloquant : sans réponse, le choix par défaut s'applique.
// Rien ne ruine la partie : les pertes sont limitées et l'argent ne descend jamais sous 0.
import { givePack } from './cards.ts';
import { modsOf } from './mods.ts';
import { comportementActif, spawnClient, venueOf } from './game.ts';
import { pick, random, randRange } from './rng.ts';
import type { Action, ChoixDef, Client, Content, DemandeDef, Effet, GameState, MecaState, NpcDef, SimEvent, VenueDef } from './types.ts';

export function newMecaState(v: VenueDef): MecaState {
  const m = v.mecanique;
  const timer = m?.type === 'parrain' ? m.premierApres : 0;
  return { jauge: 0, timer, enCours: 0, dernier: '', faveurs: 0 };
}

// ---------- Effets temporaires ----------

let effetCompteur = 0;

/** Ajoute un effet temporaire (un effet du même nom est remplacé : sa durée repart de zéro). */
export function addEffet(s: GameState, e: { base: string; nom: string; icone: string; effets: Effet[]; duree: number; bon: boolean }): void {
  s.effets = s.effets.filter((q) => !q.id.startsWith(`${e.base}#`));
  effetCompteur = (effetCompteur + 1) % 1e6;
  s.effets.push({ id: `${e.base}#${Math.floor(s.time * 20)}-${effetCompteur}`, nom: e.nom, icone: e.icone, effets: e.effets, reste: e.duree, duree: e.duree, bon: e.bon });
}

export function updateEffets(s: GameState, _c: Content, dt: number, _ev: SimEvent[]): void {
  if (!s.effets.length) return;
  for (const e of s.effets) e.reste -= dt;
  if (s.effets.some((e) => e.reste <= 0)) s.effets = s.effets.filter((e) => e.reste > 0);
}

/** Un effet est-il bon pour le joueur ? (multiplicateurs au-dessus de 1, pas de perte) */
export function estBon(effets: readonly Effet[] = [], actions: readonly Action[] = []): boolean {
  let score = 0;
  for (const e of effets) {
    if ('mult' in e) score += e.mult >= 1 ? 1 : -1;
    else if (e.code === 'sans-tricheur' || e.code === 'sans-panne') score += 1;
  }
  for (const a of actions) score += a.code === 'perte' || a.code === 'pannes' || a.code === 'tricheurs' ? -1 : 1;
  return score >= 0;
}

// ---------- Actions immédiates ----------

/** Revenu de référence ($/s) pour les gains et pertes « en secondes de revenu » : jamais ridicule en début de lieu. */
export function revenuRef(s: GameState, c: Content): number {
  return Math.max(s.stats.incomeRate, 2 * venueOf(s, c).multiplicateur);
}

export function applyActions(s: GameState, c: Content, actions: readonly Action[] | undefined, ev: SimEvent[], texte = ''): void {
  for (const a of actions ?? [])
    switch (a.code) {
      case 'argent': {
        const amount = Math.round(revenuRef(s, c) * a.secondes);
        s.money += amount;
        s.stats.totalEarned += amount;
        ev.push({ type: 'bonus', amount, texte: texte || 'Bonus' });
        break;
      }
      case 'perte': {
        // jamais plus qu'une part de l'argent, ni plus que tant de secondes de revenu : rien ne ruine la partie
        const amount = Math.floor(Math.min(s.money * a.part, revenuRef(s, c) * a.secondes));
        s.money = Math.max(0, s.money - amount);
        if (amount > 0) ev.push({ type: 'bonus', amount: -amount, texte: texte || 'Dépense' });
        break;
      }
      case 'clients':
        for (let i = 0; i < a.nombre; i++) s.fileArrivees.push(a.client ?? '*');
        break;
      case 'paquet':
        givePack(s, c, ev);
        break;
      case 'pannes': {
        const ok = s.equipment.filter((e) => !e.panne && c.equipment[e.defId]?.panneApres);
        for (let i = 0; i < a.nombre && ok.length; i++) {
          const e = ok.splice(Math.floor(random(s) * ok.length), 1)[0]!;
          e.panne = true;
          e.reparation = 0;
          ev.push({ type: 'panne', uid: e.uid });
        }
        break;
      }
      case 'reputation':
        s.meta.reputation += a.plus;
        s.meta.reputationTotale += a.plus;
        break;
      case 'tricheurs': {
        const t = Object.values(c.npcs).find((n) => n.comportement === 'tricheur');
        if (t && comportementActif(c, 'tricheur')) for (let i = 0; i < a.nombre; i++) s.fileArrivees.push(t.id);
        break;
      }
    }
}

// ---------- Demandes (faveurs du parrain) ----------

export function demandeDef(s: GameState, c: Content): DemandeDef | null {
  const d = s.demande;
  if (!d) return null;
  const m = venueOf(s, c).mecanique;
  return m?.type === 'parrain' ? (m.faveurs.find((f) => f.id === d.id) ?? null) : null;
}

function startDemande(s: GameState, c: Content, source: 'parrain', id: string, ev: SimEvent[]): void {
  const duree = c.regles.demandes.delaiReponse;
  s.demande = { source, id, reste: duree, duree };
  ev.push({ type: 'demande' });
}

/** Le joueur répond (ou le choix par défaut s'applique). */
export function answerDemande(s: GameState, c: Content, index: number, ev: SimEvent[] = []): { ok: boolean; reason?: string } {
  const def = demandeDef(s, c);
  const d = s.demande;
  if (!def || !d) {
    s.demande = null;
    return { ok: false, reason: 'Plus rien à répondre' };
  }
  const ch: ChoixDef | undefined = def.choix[index];
  if (!ch) return { ok: false, reason: 'Choix inconnu' };
  s.demande = null;
  const bon = estBon(ch.effets, ch.actions);
  if (ch.effets?.length && ch.duree) addEffet(s, { base: `${d.source}:${def.id}`, nom: def.titre, icone: def.icone ?? '❗', effets: ch.effets, duree: ch.duree, bon });
  applyActions(s, c, ch.actions, ev, def.titre);
  if (ch.faveur) {
    s.stats.faveurs++;
    s.meca.faveurs++;
    const m = venueOf(s, c).mecanique;
    if (m?.type === 'parrain' && s.meca.faveurs >= m.faveursPourCadeau) {
      s.meca.faveurs = 0;
      applyActions(s, c, m.cadeau.actions, ev, 'Cadeau de la famille');
      ev.push({ type: 'meca', quoi: 'cadeau', texte: m.cadeau.texte });
    }
  } else s.stats.refus++;
  s.reponse = { titre: def.titre, texte: ch.resultat, reste: c.regles.demandes.afficheResultat };
  ev.push({ type: 'reponse', titre: def.titre, texte: ch.resultat, bon });
  return { ok: true };
}

export function updateDemandes(s: GameState, c: Content, dt: number, ev: SimEvent[]): void {
  if (s.reponse) {
    s.reponse.reste -= dt;
    if (s.reponse.reste <= 0) s.reponse = null;
  }
  if (s.demande) {
    s.demande.reste -= dt;
    if (s.demande.reste <= 0) {
      const def = demandeDef(s, c);
      answerDemande(s, c, def?.defaut ?? 0, ev);
    }
  }
}

// ---------- Mécanique du lieu ----------

/** Un client part content (budget dépensé) : pourboire, et la fête du village se rapproche. */
export function onClientContent(s: GameState, c: Content, cl: Client, npc: NpcDef, ev: SimEvent[]): void {
  if (npc.comportement === 'pourboire' && comportementActif(c, 'pourboire')) {
    const def = c.comportements['pourboire']!;
    const amount = Math.round(npc.budget * venueOf(s, c).multiplicateur * (def.part ?? 0.3) * modsOf(s, c).pourboires);
    if (amount > 0) {
      s.money += amount;
      s.stats.totalEarned += amount;
      s.stats.pourboires += amount;
      ev.push({ type: 'pourboire', clientId: cl.id, amount });
      const line = pick(s, def.textes ?? []);
      if (line) ev.push({ type: 'say', clientId: cl.id, text: line, mood: 'normal' });
    }
  }
  const m = venueOf(s, c).mecanique;
  if (m?.type === 'fete' && s.meca.enCours <= 0) {
    s.meca.jauge++;
    if (s.meca.jauge >= m.clientsParFete) startFete(s, c, ev);
  }
}

function startFete(s: GameState, c: Content, ev: SimEvent[]): void {
  const m = venueOf(s, c).mecanique;
  if (m?.type !== 'fete') return;
  s.meca.jauge = 0;
  s.meca.enCours = m.duree;
  s.stats.fetes++;
  addEffet(s, { base: 'meca', nom: m.nom, icone: '🎉', effets: m.effets, duree: m.duree, bon: true });
  applyActions(s, c, m.actions, ev, m.nom);
  ev.push({ type: 'meca', quoi: 'debut', texte: pick(s, m.textesDebut) ?? m.nom });
}

/** Mécanique du lieu, pour le menu de test : déclenche la fête ou fait venir le parrain. */
export function triggerMecanique(s: GameState, c: Content, ev: SimEvent[]): boolean {
  const m = venueOf(s, c).mecanique;
  if (!m) return false;
  if (m.type === 'fete') startFete(s, c, ev);
  else s.meca.timer = Math.min(s.meca.timer, 0.01);
  return true;
}

export function updateMecanique(s: GameState, c: Content, dt: number, ev: SimEvent[]): void {
  const m = venueOf(s, c).mecanique;
  if (!m) return;
  const k = s.meca;
  if (k.enCours > 0) {
    k.enCours -= dt;
    if (k.enCours <= 0) {
      k.enCours = 0;
      const textes = m.type === 'fete' ? m.textesFin : [];
      ev.push({ type: 'meca', quoi: 'fin', texte: pick(s, textes) ?? `Fin : ${m.nom}` });
    }
  }
  switch (m.type) {
    case 'parrain': {
      if (s.demande) return;
      k.timer -= dt;
      if (k.timer > 0) return;
      k.timer = randRange(s, m.intervalle[0], m.intervalle[1]);
      const list = m.faveurs.filter((f) => f.id !== k.dernier);
      const f = pick(s, list.length ? list : m.faveurs);
      if (!f) return;
      k.dernier = f.id;
      // il vient en personne
      if (c.npcs[m.client]) spawnClient(s, c, ev, m.client);
      ev.push({ type: 'meca', quoi: 'parrain', texte: f.titre });
      startDemande(s, c, 'parrain', f.id, ev);
      return;
    }
    case 'fete':
      return;
  }
}
