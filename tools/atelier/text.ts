// Atelier PNJ : petits outils de texte (code pur, testé).

/** « Gégé le Pigeon » → « gege-le-pigeon » (nom du dossier et identifiant du client). */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 60)
    .replace(/-+$/, '');
}
