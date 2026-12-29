// Taux de référence de la BCE, servis par frankfurter.dev (gratuit, sans clé). Un taux par jour, gardé sur le téléphone.
export const FALLBACK = { date: '2026-12-28', rates: { JPY: 173.58, USD: 1.0677, GBP: 0.83538, CHF: 0.9237, KRW: 1430.08, THB: 36.345, CAD: 1.5321, AUD: 1.6424, SGD: 1.3892, CNY: 7.1355, DKK: 7.4747, SEK: 11.2335, NOK: 10.6288, CZK: 24.518, PLN: 4.443 } };
const KEY = 'kotsukotsu-taux';
let cache = {}; try { cache = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
export async function rateFor(day, cur){
  const hit = cache[day];
  // Week-end, férié ou jour en cours : l'API rend le dernier taux publié. On redemande au bout de 3 h tant que ce n'est pas le taux du jour même.
  const settled = hit && (hit.date === day || Date.now() - hit.at < 3 * 3600e3 || hit.at - Date.parse(day) > 3 * 86400e3);
  if (!settled) try {
    const r = await fetch(`https://api.frankfurter.dev/v1/${day}?base=EUR`, { signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined });
    if (r.ok){ const j = await r.json(); if (j.rates && j.rates.JPY > 0){
      cache[day] = { date: j.date, rates: j.rates, at: Date.now() };
      const keep = Object.keys(cache).sort().slice(-40); cache = Object.fromEntries(keep.map(k => [k, cache[k]]).concat([[day, cache[day]]]));
      try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch {}
      return out(cache[day], cur, false);
    } }
  } catch {}
  if (cache[day]) return out(cache[day], cur, !settled);
  const near = Object.keys(cache).sort((a, b) => Math.abs(Date.parse(a) - Date.parse(day)) - Math.abs(Date.parse(b) - Date.parse(day)))[0];
  return out(near ? cache[near] : FALLBACK, cur, true);
}
const out = (t, cur, old) => ({ rate: t.rates[cur] || FALLBACK.rates[cur], date: t.date, old, table: t });
