// Phrases du patron (le personnage du joueur) : les 5 listes de src/content/texts.json. Les autres lignes du fichier ne sont pas touchées.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const CLES_PATRON = ['criPatron', 'criPatronMachine', 'criPatronCroupier', 'rirePatron', 'rirePatronMachine'] as const;
const FICHIER = join('src', 'content', 'texts.json');

export function lirePatron(root: string): Record<string, string[]> {
  const j = JSON.parse(readFileSync(join(root, FICHIER), 'utf-8').replace(/^﻿/, '')) as Record<string, unknown>;
  const out: Record<string, string[]> = {};
  for (const k of CLES_PATRON) out[k] = Array.isArray(j[k]) ? (j[k] as unknown[]).filter((x): x is string => typeof x === 'string') : [];
  return out;
}

export function ecrirePatron(root: string, payload: unknown): { ok: true } | { ok: false; erreurs: string[] } {
  if (typeof payload !== 'object' || payload === null) return { ok: false, erreurs: ['Données illisibles.'] };
  const p = payload as Record<string, unknown>;
  const erreurs: string[] = [];
  const nouveau: Record<string, string[]> = {};
  for (const k of CLES_PATRON) {
    const v = p[k];
    if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) {
      erreurs.push(`« ${k} » doit être une liste de phrases.`);
      continue;
    }
    const l = (v as string[]).map((x) => x.trim()).filter(Boolean);
    if (!l.length) erreurs.push(`Il faut au moins une phrase pour « ${k} ».`);
    nouveau[k] = l;
  }
  if (erreurs.length) return { ok: false, erreurs };
  const chemin = join(root, FICHIER);
  let texte = readFileSync(chemin, 'utf-8');
  for (const k of CLES_PATRON) {
    const re = new RegExp(`^(\\s*)"${k}": \\[.*\\](,?)\\s*$`, 'm');
    if (!re.test(texte)) return { ok: false, erreurs: [`La ligne « ${k} » est introuvable dans texts.json.`] };
    texte = texte.replace(re, (_m, sp: string, virg: string) => `${sp}"${k}": ${JSON.stringify(nouveau[k])}${virg}`);
  }
  JSON.parse(texte.replace(/^﻿/, ''));
  const tmp = chemin + '.tmp';
  writeFileSync(tmp, texte);
  renameSync(tmp, chemin);
  return { ok: true };
}
