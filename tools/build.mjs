// Собирает content/*.txt в docs/data.js и проверяет контент.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeLookup, tokens } from '../docs/lemma.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(root, 'content', f), 'utf8').split('\n');
const errors = [];
const err = (f, n, m) => errors.push(`${f}:${n + 1} ${m}`);
const bars = s => s.split('||').map(x => x.trim());
const opts = s => s.split('|').map(x => x.trim());

function choice(body, f, n) {
  const p = bars(body);
  if (p.length !== 3) return err(f, n, `ожидал 3 части, получил ${p.length}`);
  const raw = opts(p[1]);
  const right = raw.findIndex(o => o.startsWith('*'));
  if (raw.filter(o => o.startsWith('*')).length !== 1) err(f, n, 'нужен ровно один верный вариант');
  if (new Set(raw.map(o => o.replace('*', ''))).size !== raw.length) err(f, n, 'повтор вариантов');
  return { q: p[0], o: raw.map(o => o.replace(/^\*/, '')), a: right, e: p[2] };
}
function item(line, ref, f, n) {
  const lvl = +line[0], body = line.slice(2);
  if (lvl === 1) { const c = choice(body, f, n); return c && { t: 'choice', ref, ...c }; }
  const p = bars(body);
  if (p.length !== 3) return err(f, n, `ожидал 3 части, получил ${p.length}`);
  const a = p[1].split(' / ').map(x => x.trim()).filter(Boolean);
  if (!a.length) err(f, n, 'нет ответа');
  if (lvl === 2) { if (!p[0].includes('___')) err(f, n, 'нет пропуска'); return { t: 'gap', ref, q: p[0], a, e: p[2] }; }
  if (lvl === 3) {
    const [src, dst] = p[0].split('=>').map(x => x.trim());
    if (!dst || !dst.includes('___')) err(f, n, 'нет второй строки с пропуском');
    return { t: 'transform', ref, src, q: dst, a, e: p[2] };
  }
  if (lvl === 4) return { t: 'translate', ref, q: p[0], a, e: p[2] };
  err(f, n, 'неизвестный уровень');
}
const pair = (s, f, n) => { const p = bars(s); if (p.length !== 2 || !p[0] || !p[1]) err(f, n, 'нужна пара EN || RU'); return p; };

function parseModule(f) {
  const m = { words: [], rules: [], tasks: [] };
  let sec = '', cat = '', rule = null, ref = '';
  read(f).forEach((line, n) => {
    if (line.startsWith('#')) {
      const [, key, rest = ''] = line.match(/^#(\S+)\s*(.*)$/); sec = key;
      if (key === 'module') { const [id, title, topics, day] = opts(rest); Object.assign(m, { id: +id, title, topics, day: +day }); }
      if (key === 'rule') { const [id, title] = opts(rest); rule = { id, title, f: [], ex: [], x: [], q: [] }; m.rules.push(rule); }
      if (key === 'reading' || key === 'listening') m[key] = { title: rest, p: [[]], q: [] };
      if (key === 'writing') m.writing = { type: rest, plan: [], phrases: [], model: [] };
      return;
    }
    if (!line.trim()) { if (sec === 'reading' && m.reading.p.at(-1).length) m.reading.p.push([]); return; }
    if (sec === 'words') {
      if (line[0] === '@') { cat = line.slice(1); return; }
      const [en, ru] = opts(line); if (!ru) err(f, n, 'слово без перевода');
      m.words.push({ en, ru, cat, m: m.id }); return;
    }
    const k = line[0], body = line.slice(2);
    if (sec === 'rule') {
      if (k === 'S') rule.s = body;
      else if (k === 'F') rule.f.push(body.split('::').map(x => x.trim()));
      else if (k === 'E') rule.ex.push(pair(body, f, n));
      else if (k === 'X') { const [a, why] = pair(body, f, n); const [w, r] = a.split('→').map(x => x.trim()); if (!r) err(f, n, 'нет исправления'); rule.x.push([w, r, why]); }
      else if (k === 'Q') rule.q.push({ t: 'choice', ref: rule.id, ...choice(body, f, n) });
      else err(f, n, 'непонятная строка правила');
    } else if (sec === 'tasks') { if (k === '>') ref = body.trim(); else m.tasks.push(item(line, ref, f, n)); }
    else if (sec === 'reading') { if (line.startsWith('Q ')) m.reading.q.push({ t: 'choice', ...choice(body, f, n) }); else m.reading.p.at(-1).push(pair(line, f, n)); }
    else if (sec === 'listening') {
      if (line.startsWith('Q ')) return m.listening.q.push({ t: 'choice', ...choice(body, f, n) });
      const [, who, rest] = line.match(/^([^:]+):\s*(.*)$/) || err(f, n, 'нет имени') || [];
      m.listening.p[0].push([...pair(rest, f, n), who]);
    } else if (sec === 'writing') writing(m.writing, k, body, f, n);
  });
  return m;
}
function writing(w, k, body, f, n) {
  if (k === 'T') w.task = body; else if (k === 'P') w.plan.push(body);
  else if (k === 'U') w.phrases.push(pair(body, f, n)); else if (k === 'M') w.model.push(pair(body, f, n));
  else err(f, n, 'непонятная строка письма');
}
function parseEssay() {
  const e = { ch: [] };
  read('essay.txt').forEach((line, n) => {
    if (line.startsWith('#title')) [e.en, e.ru] = opts(line.slice(7));
    else if (line.startsWith('#ch')) { const [id, en, ru] = opts(line.slice(4)); e.ch.push({ id: +id, en, ru, s: [] }); }
    else if (line.trim()) { const p = pair(line, 'essay.txt', n); if (/[{}]/.test(p[1])) err('essay.txt', n, 'скобки в переводе'); e.ch.at(-1).s.push(p); }
  });
  return e;
}
function parseExams() {
  const f = 'exams.txt', list = []; let ex, part, ref = '';
  read(f).forEach((line, n) => {
    if (line.startsWith('#exam')) { const [a, title, range, min] = opts(line.slice(6)); ex = { id: a, title, range, min: +min, parts: [] }; list.push(ex); return; }
    if (line.startsWith('#part')) { const [id, title] = opts(line.slice(6)); part = { id, title, items: [] }; ex.parts.push(part); if (id === 'writing') part.w = { plan: [], phrases: [], model: [] }; return; }
    if (/^#(text|audio|cloze)/.test(line)) { part.title2 = opts(line.replace(/^#\S+\s/, ''))[0]; part.p = [[]]; return; }
    if (!line.trim()) { if (part?.p?.at(-1).length) part.p.push([]); return; }
    if (part.id === 'writing') return writing(part.w, line[0], line.slice(2), f, n);
    if (line.startsWith('> ')) { ref = line.slice(2).trim(); return; }
    if (part.id === 'cloze') {
      if (line.startsWith('A ')) { const [i, a, r, e] = opts(line.slice(2)); part.items.push({ t: 'cloze', n: +i, ref: r, a: a.split(' / '), e }); }
      else part.p[0].push(pair(line, f, n));
      return;
    }
    if (line.startsWith('Q ')) { part.items.push({ t: 'choice', ref: part.id, ...choice(line.slice(2), f, n) }); return; }
    if (part.id === 'listening') { const [, who, rest] = line.match(/^([^:]+):\s*(.*)$/); part.p[0].push([...pair(rest, f, n), who]); return; }
    if (part.id === 'reading') { part.p.at(-1).push(pair(line, f, n)); return; }
    part.items.push(item(line, ref, f, n));
  });
  return list;
}

const modules = fs.readdirSync(path.join(root, 'content')).filter(f => /^m\d+\.txt$/.test(f)).sort().map(parseModule);
const essay = parseEssay(), exams = parseExams();
const verbs = read('irregular.txt').filter(Boolean).map(l => { const [a, b, c, ...r] = l.split(' '); return [a, b, c, r.join(' ')]; });

// каждое слово курса есть в эссе, и в эссе нет неизвестных меток
const words = modules.flatMap(m => m.words), heads = new Set(words.map(w => w.en)), used = new Set();
if (heads.size !== words.length) errors.push('повтор слов: ' + words.map(w => w.en).filter((w, i, a) => a.indexOf(w) !== i));
essay.ch.forEach(c => c.s.forEach(([en]) => {
  for (const [, a] of en.matchAll(/\{([^}]+)\}/g)) {
    const h = a.includes('=') ? a.split('=')[1] : a;
    const k = heads.has(h) ? h : h.toLowerCase();
    if (heads.has(k)) used.add(k);
    else errors.push(`эссе, глава ${c.id}: нет в словаре «${a}»`);
  }
}));
words.filter(w => !used.has(w.en)).forEach(w => errors.push(`нет в эссе: ${w.en} (модуль ${w.m})`));

// ссылки на правила
const ids = new Set(modules.flatMap(m => m.rules.map(r => r.id)));
const maps = [];
const chk = (i, w) => { if (i?.ref && /^m\d+r/.test(i.ref) && !ids.has(i.ref)) errors.push(`${w}: нет правила ${i.ref}`); };
modules.forEach(m => m.tasks.forEach(t => chk(t, 'М' + m.id)));
exams.forEach(e => e.parts.forEach(p => p.items.forEach(t => chk(t, e.id))));

// перевод каждого английского слова
const gloss = {};
const gp = path.join(root, 'content', 'glossary.txt');
if (fs.existsSync(gp)) fs.readFileSync(gp, 'utf8').split(/[\n;]/).forEach((l, n) => { if (!l.trim()) return; const i = l.indexOf('='); if (i < 1) return err('glossary.txt', n, 'нет ='); gloss[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); });
const look = makeLookup({ words, verbs, gloss });
const missing = new Map();
const scan = s => { for (const t of tokens(String(s).replace(/\{([^}=]+)(=[^}]*)?\}/g, '$1').replace(/\{\d+\}/g, ' '))) { if (t.length === 1 && !/^[ai]$/i.test(t)) continue; const g = look(t); if (g && g.head !== t.toLowerCase()) maps.push(t.toLowerCase() + '>' + g.head); if (!g) missing.set(t.toLowerCase(), (missing.get(t.toLowerCase()) || 0) + 1); } };
const scanItem = i => { if (!i) return; if (i.t !== 'translate') scan(i.q || ''); scan(i.src || ''); (i.o || []).forEach(scan); if (i.a?.forEach) i.a.forEach(scan); };
const scanPairs = p => p.forEach(x => scan(x[0]));
modules.forEach(m => {
  m.words.forEach(w => scan(w.en));
  m.rules.forEach(r => { scanPairs(r.ex); r.x.forEach(x => scan(x[1])); r.q.forEach(scanItem); });
  m.tasks.forEach(scanItem);
  for (const k of ['reading', 'listening']) { scan(m[k].title); m[k].p.forEach(scanPairs); m[k].q.forEach(scanItem); }
  scanPairs(m.writing.phrases); scanPairs(m.writing.model);
});
essay.ch.forEach(c => { scan(c.en); scanPairs(c.s); });
exams.forEach(e => e.parts.forEach(p => { p.items.forEach(scanItem); (p.p || []).forEach(scanPairs); if (p.w) scanPairs(p.w.model); }));

// главный список слов: переводы, примеры и категории свои
const main = { name: 'Key Links B1: слова с моих скриншотов', words: [], gloss: {}, tracks: JSON.parse(fs.readFileSync(path.join(root, 'content/main/tracks.json'), 'utf8')) };
{
  let cat = ''; const seen = new Set();
  for (const f of ['words1.txt', 'words2.txt', 'words3.txt']) fs.readFileSync(path.join(root, 'content/main', f), 'utf8').split('\n').forEach((l, n) => {
    if (!l.trim()) return; if (l[0] === '@') { cat = l.slice(1).trim(); return; }
    const [en, ru, ex] = l.split(' | '); if (!en || !ru || (ex && ex.split('*').length < 3)) return err('main/' + f, n, 'строка не по формату'); if (seen.has(en.toLowerCase())) err('main/' + f, n, 'повтор: ' + en); seen.add(en.toLowerCase());
    main.words.push({ en, ru, cat, ...(ex ? { ex } : {}) });
  });
  fs.readFileSync(path.join(root, 'content/main/gloss.txt'), 'utf8').split(/[;\n]/).forEach(p => { const [a, b] = p.split('='); if (b) main.gloss[a.trim()] = b.trim(); });
  const lk = makeLookup({ words: [...main.words.map(w => ({ en: w.en.toLowerCase().replace(/\s*\(.*?\)/g, ''), ru: w.ru })), ...words], verbs, gloss: { ...gloss, ...main.gloss } });
  main.words.forEach(w => tokens((w.ex || '').replace(/\*/g, '') + ' ' + w.en).forEach(t => { if (t.length > 1 && !lk(t)) missing.set(t.toLowerCase(), 1); }));
}
const count = { 'главные слова': main.words.length, записи: main.tracks.length, слова: words.length, правила: ids.size, задания: modules.reduce((s, m) => s + m.tasks.length + m.rules.reduce((a, r) => a + r.q.length, 0) + m.reading.q.length + m.listening.q.length, 0), экзамены: exams.map(e => `${e.id}: ${e.parts.reduce((s, p) => s + p.items.length, 0)}`).join(', '), 'слов в эссе': essay.ch.reduce((s, c) => s + c.s.reduce((a, [t]) => a + t.split(/\s+/).length, 0), 0), словарик: Object.keys(gloss).length };
console.log(count);
if (process.env.MAPS) fs.writeFileSync(process.env.MAPS, [...new Set(maps)].sort().join(' '));
if (missing.size) { fs.writeFileSync(process.env.MISSING || '/dev/null', [...missing.keys()].sort().join('\n')); console.log('без перевода:', missing.size); }
if (errors.length) { console.log('ОШИБКИ:\n' + errors.join('\n')); process.exitCode = 1; }
if (process.argv.includes('--strict') && missing.size) { console.log([...missing.keys()].join(' ')); process.exitCode = 1; }
fs.writeFileSync(path.join(root, 'docs', 'words.js'), 'export default ' + JSON.stringify(main) + ';\n');
fs.writeFileSync(path.join(root, 'docs', 'data.js'), 'export default ' + JSON.stringify({ modules, essay, exams, verbs, gloss }) + ';\n');
