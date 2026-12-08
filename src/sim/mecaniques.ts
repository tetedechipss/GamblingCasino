// Mécaniques propres aux lieux (fête du village, faveurs du parrain, heure de pointe, spectacles),
// effets temporaires et demandes à choix (événements, faveurs). Jamais bloquant : sans réponse, le choix par défaut s'applique.
// Rien ne ruine la partie : les pertes sont limitées et l'argent ne descend jamais sous 0.
import { givePack } from './cards.ts';
import { modsOf } from './mods.ts';
import { comportementActif, spawnClient, venueOf } from './game.ts';
import { pick, random, randRange } from './rng.ts';
import type { Action, ChoixDef, Client, Content, DemandeDef, Effet, GameState, MecaState, NpcDef, SimEvent, SpectacleDef, VenueDef } from './types.ts';

export function newMecaState(v: VenueDef): MecaState {
  const m = v.mecanique;
  const timer = !m ? 0 : m.type === 'parrain' ? m.premierApres : m.type === 'pointe' ? m.periode : 0;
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

// ---------- Demandes (événements, faveurs du parrain) ----------

export function demandeDef(s: GameState, c: Content): DemandeDef | null {
  const d = s.demande;
  if (!d) return null;
  if (d.source === 'evenement') return c.evenements[d.id] ?? null;
  const m = venueOf(s, c).mecanique;
  return m?.type === 'parrain' ? (m.faveurs.find((f) => f.id === d.id) ?? null) : null;
}

function startDemande(s: GameState, c: Content, source: 'evenement' | 'parrain', id: string, ev: SimEvent[]): void {
  const duree = c.regles.evenements.delaiReponse;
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
  if (d.source === 'evenement') s.stats.evenements++;
  else if (ch.faveur) {
    s.stats.faveurs++;
    s.meca.faveurs++;
    const m = venueOf(s, c).mecanique;
    if (m?.type === 'parrain' && s.meca.faveurs >= m.faveursPourCadeau) {
      s.meca.faveurs = 0;
      applyActions(s, c, m.cadeau.actions, ev, 'Cadeau de la famille');
      ev.push({ type: 'meca', quoi: 'cadeau', texte: m.cadeau.texte });
    }
  } else s.stats.refus++;
  s.reponse = { titre: def.titre, texte: ch.resultat, reste: c.regles.evenements.afficheResultat };
  ev.push({ type: 'reponse', titre: def.titre, texte: ch.resultat, bon });
  return { ok: true };
}

/** Événements possibles ici (pas les derniers tirés). */
export function evenementsPossibles(s: GameState, c: Content): DemandeDef[] {
  const n = venueOf(s, c).numero;
  return Object.values(c.evenements).filter((e) => (!e.lieux || e.lieux.includes(n)) && !s.derniersEvenements.includes(e.id));
}

/** Déclenche un événement (au hasard, ou celui-ci). */
export function triggerEvenement(s: GameState, c: Content, ev: SimEvent[], id?: string): boolean {
  if (s.demande) return false;
  const list = evenementsPossibles(s, c);
  let e: DemandeDef | undefined = id ? c.evenements[id] : undefined;
  if (!e) {
    const total = list.reduce((a, q) => a + (q.poids ?? 1), 0);
    let r = random(s) * total;
    for (const q of list) {
      r -= q.poids ?? 1;
      if (r <= 0) {
        e = q;
        break;
      }
    }
    e ??= list[list.length - 1];
  }
  if (!e) return false;
  s.derniersEvenements = [...s.derniersEvenements, e.id].slice(-Math.max(1, Math.floor(Object.keys(c.evenements).length / 2)));
  startDemande(s, c, 'evenement', e.id, ev);
  return true;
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
    return;
  }
  if (!Object.keys(c.evenements).length) return;
  s.prochainEvenement -= dt;
  if (s.prochainEvenement > 0) return;
  const [a, b] = c.regles.evenements.intervalle;
  s.prochainEvenement = randRange(s, a, b);
  triggerEvenement(s, c, ev);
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

/** Mécanique du lieu, pour le menu de test : déclenche la fête, le parrain, l'heure de pointe. */
export function triggerMecanique(s: GameState, c: Content, ev: SimEvent[]): boolean {
  const m = venueOf(s, c).mecanique;
  if (!m) return false;
  if (m.type === 'fete') startFete(s, c, ev);
  else if (m.type === 'spectacle') {
    s.meca.timer = 0;
    s.meca.enCours = 0;
  } else s.meca.timer = Math.min(s.meca.timer, 0.01);
  return true;
}

export function updateMecanique(s: GameState, c: Content, dt: number, ev: SimEvent[]): void {
  const m = venueOf(s, c).mecanique;
  if (!m) return;
  const k = s.meca;
  if (k.enCours > 0) {
    k.enCours -= dt;
    if (m.type === 'spectacle') {
      // le patron fait l'animateur
      const sp = m.spectacles.find((q) => q.id === k.dernier);
      if (sp && Math.floor((k.enCours + dt) / 4) !== Math.floor(k.enCours / 4) && k.enCours > 1) {
        const text = pick(s, sp.textes);
        if (text && !s.patronJackpot && !s.patronCourse) ev.push({ type: 'patron-dit', text, mood: 'normal' });
      }
    }
    if (k.enCours <= 0) {
      k.enCours = 0;
      const textes = m.type === 'fete' || m.type === 'pointe' ? m.textesFin : [];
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
    case 'pointe': {
      if (k.enCours > 0) return;
      k.timer -= dt;
      if (k.timer > 0) return;
      k.timer = m.periode;
      k.enCours = m.duree;
      s.stats.pointes++;
      addEffet(s, { base: 'meca', nom: m.nom, icone: '🚇', effets: m.effets, duree: m.duree, bon: true });
      applyActions(s, c, m.actions, ev, m.nom);
      ev.push({ type: 'meca', quoi: 'debut', texte: pick(s, m.textesDebut) ?? m.nom });
      return;
    }
    case 'spectacle':
      if (k.enCours <= 0 && k.timer > 0) k.timer = Math.max(0, k.timer - dt);
      return;
    case 'fete':
      return;
  }
}

// ---------- Spectacles (Las Vegas) ----------

export function spectaclePrice(s: GameState, c: Content, sp: SpectacleDef): number {
  return Math.round(Math.max(sp.prixMin * venueOf(s, c).multiplicateur, s.stats.incomeRate * sp.prixSecondes));
}

/** Peut-on lancer un spectacle maintenant ? (null = oui, sinon la raison) */
export function spectacleBlocked(s: GameState, c: Content): string | null {
  const m = venueOf(s, c).mecanique;
  if (m?.type !== 'spectacle') return 'Pas de scène ici';
  if (s.meca.enCours > 0) return 'Un spectacle est déjà en cours';
  if (s.meca.timer > 0) return `La troupe se repose encore ${Math.ceil(s.meca.timer)} s`;
  return null;
}

export function launchSpectacle(s: GameState, c: Content, id: string, ev: SimEvent[] = []): { ok: boolean; reason?: string } {
  const m = venueOf(s, c).mecanique;
  if (m?.type !== 'spectacle') return { ok: false, reason: 'Pas de scène ici' };
  const sp = m.spectacles.find((q) => q.id === id);
  if (!sp) return { ok: false, reason: 'Spectacle inconnu' };
  const blocked = spectacleBlocked(s, c);
  if (blocked) return { ok: false, reason: blocked };
  const price = spectaclePrice(s, c, sp);
  if (s.money < price) return { ok: false, reason: 'Pas assez d’argent' };
  s.money -= price;
  s.meca.enCours = sp.duree;
  s.meca.timer = m.recharge;
  s.meca.dernier = sp.id;
  s.stats.spectacles++;
  addEffet(s, { base: 'meca', nom: sp.nom, icone: sp.icone, effets: sp.effets, duree: sp.duree, bon: true });
  applyActions(s, c, sp.actions, ev, sp.nom);
  ev.push({ type: 'meca', quoi: 'debut', texte: `${sp.icone} ${sp.nom} : que le spectacle commence !` });
  return { ok: true };
}
