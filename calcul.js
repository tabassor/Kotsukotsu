// Calculs en centimes entiers, pour que les soldes tombent juste.
export const toCents = n => Math.round(n * 100 + 1e-7);
export const toEuros = c => (c / 100).toFixed(2).replace('.', ',');
export const balance = ops => ops.reduce((a, o) => a + (o.type === 'credit' ? o.centimes : -o.centimes), 0);
// « 1 500 », « 12,50 », « 1.500,20 », « 1,500 » en yens ne sont pas tous des décimales : trois chiffres après un seul séparateur = milliers.
export function parseAmount(s){
  s = String(s).replace(/[\s\u00a0\u202f€¥$£']/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return NaN;
  const i = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  if (i < 0) return Number(s);
  const head = s.slice(0, i).replace(/[.,]/g, ''), tail = s.slice(i + 1);
  return tail.length === 3 && head !== '0' ? Number(head + tail) : Number(head + '.' + tail);
}
