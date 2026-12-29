// Находит перевод слова по любой его форме: went → go, cities → city.
export const WORD = /[A-Za-z]+(?:['’][A-Za-z]+)*(?:-[A-Za-z]+)*/g;
export const tokens = s => s.match(WORD) || [];

export function makeLookup({ words, verbs, gloss }) {
  const dict = new Map(Object.entries(gloss));
  words.forEach(w => { if (!dict.has(w.en)) dict.set(w.en, w.ru); });
  const irr = new Map();
  verbs.forEach(([a, b, c, ru]) => {
    if (!dict.has(a)) dict.set(a, ru);
    [b, c].forEach(f => f.split('/').forEach(x => { if (!irr.has(x)) irr.set(x, a); }));
  });
  const forms = w => {
    const r = [w];
    if (irr.has(w)) r.push(irr.get(w));
    const cut = (end, ...adds) => { if (w.endsWith(end) && w.length > end.length) { const b = w.slice(0, -end.length); adds.forEach(a => r.push(b + a)); if (/(.)\1$/.test(b)) r.push(b.slice(0, -1)); } };
    cut("'s", ''); cut("s'", 's', ''); cut('ies', 'y', 'ie'); cut('s', ''); cut('es', '', 'e');
    cut('ied', 'y'); cut('ed', 'e', ''); cut('ying', 'ie', 'y'); cut('ing', 'e', '');
    cut('iest', 'y'); cut('est', 'e', ''); cut('ier', 'y'); cut('er', 'e', ''); cut('ily', 'y'); cut('ly', '', 'le');
    return r;
  };
  return raw => {
    const w = raw.toLowerCase().replace(/[’‘]/g, "'");
    for (const f of forms(w)) if (dict.has(f)) return { head: f, ru: dict.get(f) };
    if (w.includes('-')) {
      const ps = w.split('-').map(x => forms(x).find(f => dict.has(f)));
      if (ps.every(Boolean)) return { head: w, ru: ps.map(p => dict.get(p)).join(' + ') };
    }
    return null;
  };
}
