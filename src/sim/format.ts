// Nombres lisibles à la française : 2,5 · 340 · 1,2 k · 3,4 M · 5,6 Md.

const UNITS: [number, string][] = [
  [1e15, 'Bd'],
  [1e12, 'Bn'],
  [1e9, 'Md'],
  [1e6, 'M'],
  [1e3, 'k'],
];

function frDecimal(n: number, digits: number): string {
  return n.toFixed(digits).replace('.', ',').replace(/,0+$/, '');
}

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  for (const [v, u] of UNITS) {
    if (a >= v) {
      const x = a / v;
      return `${sign}${frDecimal(Math.floor(x * 10) / 10, x < 100 ? 1 : 0)} ${u}`;
    }
  }
  if (a < 10) return sign + frDecimal(Math.floor(a * 10) / 10, 1);
  return sign + String(Math.floor(a));
}

export function formatMoney(n: number): string {
  return `${formatNumber(n)} $`;
}
