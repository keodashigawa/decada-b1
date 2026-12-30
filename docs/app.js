import D from './data.js';
import BASE from './words.js';
import { makeLookup, WORD } from './lemma.js';

/* ---------- данные ---------- */
const DAYS = [[1], [2], [3, 4], [5], [6, 'mid'], [7], [8, 9], [10], [11, 12], ['essay', 'final']];
const STEPS = [
  ['words', 'Слова', 'вспомни перевод сам, потом проверь'],
  ['rules', 'Правила', 'коротко: суть, формула, примеры'],
  ['practice', 'Практика', 'от выбора ответа до перевода'],
  ['reading', 'Чтение', 'текст и вопросы'],
  ['listening', 'Аудирование', 'диалог и вопросы'],
  ['story', 'Глава эссе', 'все слова модуля в одной истории'],
  ['writing', 'Письмо', 'план, фразы и образец'],
];
const M = new Map(D.modules.map(m => [m.id, m]));
const WORDS = D.modules.flatMap(m => m.words);
const RULES = new Map(D.modules.flatMap(m => m.rules.map(r => [r.id, { ...r, m: m.id }])));
const ITEMS = new Map();
const reg = (i, id) => { i.id = id; ITEMS.set(id, i); };
D.modules.forEach(m => {
  m.rules.forEach(r => r.q.forEach((q, i) => reg(q, `${r.id}q${i}`)));
  m.tasks.forEach((t, i) => reg(t, `m${m.id}t${i}`));
  ['reading', 'listening'].forEach(k => m[k].q.forEach((q, i) => reg(q, `m${m.id}${k[0]}${i}`)));
});
const BY = new Map(WORDS.map(w => [w.en, w]));

/* ---------- главные слова: встроенный список, вместо него можно загрузить свой ---------- */
const PKEY = 'decada-pack', PDAYS = 9;
// все допустимые записи ответа: «take care of sb/sth» → «take care of», «a/the» → «a» или «the»
function variants(en) {
  let list = [en.replace(/\([^)]*\)/g, ' '), en.replace(/[()]/g, ' ')];
  list = list.flatMap(x => { const t = x.replace(/\b(sb\/sth|sth\/sb|sb's|sb|sth)(?![a-z])/g, ' '); return /one's/.test(t) ? ['my', 'your', "one's"].map(p => t.replace("one's", p)) : [t]; });
  list = list.flatMap(x => { let out = ['']; x.split(/\s+/).filter(Boolean).forEach(w => { out = out.flatMap(o => (w.includes('/') ? w.split('/') : [w]).map(v => (o + ' ' + v).trim())); }); return out; });
  return [...new Set(list.map(x => x.replace(/[.,…]+$/, '').trim()).filter(Boolean))];
}
let PACK = null, PV = new Map(), look;
function usePack(p) {
  PACK = p; PV = new Map();
  if (p) { const per = Math.ceil(p.words.length / PDAYS); p.words.forEach((w, i) => { w.m = Math.floor(i / per) + 1; variants(w.en).forEach(v => { const k = v.toLowerCase(); if (!PV.has(k)) PV.set(k, w); }); }); }
  look = makeLookup({ words: [...[...PV].map(([k, w]) => ({ en: k, ru: w.ru })), ...WORDS], verbs: D.verbs, gloss: { ...(p?.gloss || {}), ...D.gloss } });
}
const packOk = p => p && Array.isArray(p.words) && p.words.length && p.words.every(w => typeof w.en === 'string' && typeof w.ru === 'string');
try { const p = JSON.parse(localStorage.getItem(PKEY)); if (p && p.name === BASE.name) localStorage.removeItem(PKEY); usePack(packOk(p) && p.name !== BASE.name ? p : BASE); } catch { usePack(BASE); }
const packWord = en => PACK?.words.find(w => w.en === en);
const mainWords = () => PACK ? PACK.words : WORDS;
const extraWords = () => PACK ? WORDS.filter(w => !PV.has(w.en)) : [];

/* ---------- состояние ---------- */
const KEY = 'decada-v1';
const blank = () => ({ done: {}, score: {}, srs: {}, exams: {}, my: [], draft: {}, plan: {}, prog: {}, tracks: [], theme: '', rate: 0.9 });
let S = blank();
try { S = { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* чистый старт */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* хранилище недоступно */ } };
const today = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); };

// Интервальное повторение: 1 → 3 → 7 дней, ошибка возвращает к началу
const GAP = [1, 3, 7];
const srsAdd = (k, soon) => { if (!S.srs[k]) S.srs[k] = { b: 0, due: today() + (soon ? 0 : 1) }; };
const srsMark = (k, ok) => {
  const c = S.srs[k] || (S.srs[k] = { b: 0, due: 0 });
  if (!ok) { c.b = 0; c.due = today() + GAP[0]; c.done = false; } else if (c.b >= 2) { c.done = true; c.due = null; } else { c.b++; c.due = today() + GAP[c.b]; }
};
const dueKeys = () => Object.keys(S.srs).filter(k => !S.srs[k].done && S.srs[k].due <= today() && resolve(k));
const resolve = k => k.startsWith('q:') ? ITEMS.get(k.slice(2)) : packWord(k.slice(2)) || BY.get(k.slice(2)) || S.my.find(w => w.en === k.slice(2));
const allWords = () => F.src === 'extra' && PACK ? extraWords() : [...mainWords(), ...S.my.map(w => ({ ...w, cat: 'Мои слова', m: 0 }))];

/* ---------- помощники ---------- */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const main = $('#main'), pop = $('#pop');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const plural = (n, a, b, c) => { const x = n % 100, y = n % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c; };
const I = {
  ok: '<svg viewBox="0 0 24 24"><path d="M5 12.500l5 5L20 7"/></svg>',
  say: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h4l5 4v-13l-5 4zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/></svg>',
  add: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
// английский текст, где каждое слово можно нажать
const en = s => {
  let out = '', i = 0; s = String(s);
  for (const m of s.matchAll(WORD)) { out += esc(s.slice(i, m.index)); out += look(m[0]) && !/^[b-hj-z]$/i.test(m[0]) ? `<span class="w">${m[0]}</span>` : m[0]; i = m.index + m[0].length; }
  return (out + esc(s.slice(i))).replace(/_{3,}/g, '<span class="blank"></span>');
};
const plain = s => s.replace(/\{([^}=]+)(=[^}]*)?\}/g, '$1');
const story = (s, ask) => s.split(/(\{[^}]+\})/).map(p => {
  if (p[0] !== '{') return en(p);
  const [t, h0] = p.slice(1, -1).split('='); const h = BY.has(h0 || t) ? h0 || t : t.toLowerCase();
  return `<button class="v${ask ? ' ask' : ''}" data-h="${esc(h)}" data-t="${esc(t)}">${esc(ask ? BY.get(h).ru : t)}</button>`;
}).join('');
const sent = ([e, r], fn = en) => `<span class="s">${fn(e)}<button class="tr" aria-expanded="false" aria-label="Перевод предложения">RU</button><span class="ru" hidden>${esc(r)}</span></span> `;
const paras = (p, fn) => `<div class="text">${p.map(x => `<p>${x.map(s => sent(s, fn)).join('')}</p>`).join('')}</div>`;
const dialog = p => `<div class="text">${p[0].map(l => `<div class="line"><b>${esc(l[2])}</b><div>${sent(l)}</div></div>`).join('')}</div>`;
const trAll = '<button class="btn sm" data-act="tr-all" aria-pressed="false">Перевести страницу</button>';
const head = (back, href, title, sub = '') => `<div><a class="back" href="${href}">← ${back}</a><h1>${title}</h1>${sub ? `<p class="muted" style="margin-top:8px">${sub}</p>` : ''}</div>`;
const bar = p => `<div class="bar" role="progressbar" aria-valuenow="${Math.round(p)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p}%"></i></div>`;

/* ---------- озвучка ---------- */
const synth = window.speechSynthesis;
const voices = () => synth ? synth.getVoices().filter(v => /^en/i.test(v.lang)) : [];
synth?.getVoices();
function say(text, i = 0, end) {
  if (!synth) return false;
  const u = new SpeechSynthesisUtterance(text), vs = voices(), good = vs.filter(v => /en[-_](GB|US)/i.test(v.lang) && v.localService), list = good.length ? good : vs;
  u.lang = 'en-GB'; u.rate = S.rate; if (list.length) u.voice = list[i % list.length]; u.pitch = i % 2 ? 0.85 : 1.1; if (end) { u.onend = end; u.onerror = end; }
  synth.speak(u); return true;
}
let playing = 0;
const hush = () => { playing++; synth?.cancel(); };
function play(lines, btn) {
  const was = btn.dataset.on; hush();
  const label = btn.dataset.label || (btn.dataset.label = btn.textContent);
  if (was) { delete btn.dataset.on; btn.textContent = label; return; }
  if (!synth) { btn.textContent = 'Озвучка недоступна в этом браузере'; return; }
  btn.dataset.on = 1; btn.textContent = 'Остановить';
  const id = playing, who = [...new Set(lines.map(l => l[2]))];
  const go = n => { if (id !== playing) return; if (n >= lines.length) { delete btn.dataset.on; btn.textContent = label; return; } say(plain(lines[n][0]), who.indexOf(lines[n][2]), () => go(n + 1)); };
  go(0);
}

/* ---------- проверка ответа ---------- */
const norm = s => String(s).toLowerCase().replace(/[’‘`]/g, "'").replace(/won't/g, 'will not').replace(/can't/g, 'can not').replace(/cannot/g, 'can not').replace(/n't\b/g, ' not')
  .replace(/'ll\b/g, ' will').replace(/'ve\b/g, ' have').replace(/'re\b/g, ' are').replace(/\bi'm\b/g, 'i am').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const fill = (q, a) => q.includes('___') ? q.replace(/\([^)]*\)/g, '').replace('___', a) : a;
const good = (i, v) => { const n = norm(v); return !!n && i.a.some(a => norm(a) === n || (i.q && norm(fill(i.q, a)) === n)); };
function dist(a, b) { const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] !== b[j - 1])); p = t; } } return d[b.length]; }
const near = (i, v) => { const n = norm(v); return n.length > 5 && i.a.some(a => { const x = norm(a); return x.length > 5 && dist(n, x) === 1; }); };
const optRu = o => BY.get(o.toLowerCase())?.ru || D.gloss[o.toLowerCase()] || '';
const answerText = i => i.t === 'choice' ? i.o[i.a] : i.a[0];

/* ---------- прохождение заданий по одному ---------- */
const TYPE = { choice: 'Выбери ответ', gap: 'Впиши пропущенное', transform: 'Закончи второе предложение с тем же смыслом', translate: 'Переведи на английский', word: 'Напиши по-английски' };
let keyHandler = null;
function quiz(el, items, done, opt = {}) {
  const queue = items.map(i => ({ i, again: false })); let pos = 0, right = 0;
  const next = () => {
    if (pos >= queue.length) { keyHandler = null; return done(right, items.length); }
    const { i, again } = queue[pos]; let state = { sel: null, hints: 0, help: false, over: false, warned: false };
    const rule = RULES.get(i.ref);
    el.innerHTML = `<div class="stack"><div class="row between small muted"><span>${again ? 'Ещё раз: ' : ''}${TYPE[i.t]}</span><span>${pos + 1} из ${queue.length}</span></div>${bar(pos / queue.length * 100)}
      <div class="card stack"><div class="q">${i.src ? `<span class="src">${en(i.src)}</span>` : ''}${i.t === 'translate' || i.t === 'word' ? esc(i.q) : en(i.q)}</div>
      ${i.t === 'choice' ? `<div class="opts">${i.o.map((o, n) => `<button class="opt" data-n="${n}"><kbd>${n + 1}</kbd><span>${esc(o)}</span></button>`).join('')}</div>`
      : `<input class="inp" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Твой ответ" placeholder="Твой ответ">`}
      <div class="fb" aria-live="polite"></div>
      <div class="row between"><div class="row"><button class="btn sm quiet hint">Подсказка</button><button class="btn sm quiet show">Показать ответ</button></div><button class="btn main go" ${i.t === 'choice' ? 'disabled' : ''}>Проверить</button></div></div></div>`;
    const fb = $('.fb', el), go = $('.go', el), inp = $('.inp', el);
    const finish = (ok, shown) => {
      state.over = true;
      if (i.t === 'choice') $$('.opt', el).forEach((b, n) => { b.disabled = true; b.classList.remove('out', 'sel'); if (n === i.a) b.classList.add('ok'); else if (n === state.sel) b.classList.add('bad'); const r = optRu(i.o[n]); if (r) b.insertAdjacentHTML('beforeend', `<small>${esc(r)}</small>`); });
      else { inp.readOnly = true; inp.classList.add(ok ? 'ok' : 'bad'); }
      const clean = ok && !state.help && !again; if (clean) right++;
      fb.innerHTML = `<div class="note ${ok ? 'ok' : 'bad'}"><b>${ok ? 'Верно' : shown ? 'Ответ' : 'Неверно'}</b>${ok && i.t === 'choice' ? '' : `<p>${en(ok ? answerText(i) : answerText(i))}${!ok && i.a.length > 1 && i.t !== 'choice' ? ` <span class="muted small">или: ${esc(i.a[1])}</span>` : ''}</p>`}${i.e ? `<p>${esc(i.e)}</p>` : ''}${!ok && rule ? `<p><a href="#/rules/${rule.id}">Открыть правило: ${esc(rule.title)}</a></p>` : ''}</div>`;
      opt.mark?.(i, ok && !state.help, again);
      if (!ok && !again) queue.push({ i, again: true });
      $('.hint', el).hidden = $('.show', el).hidden = true; go.disabled = false; go.textContent = pos + 1 < queue.length ? 'Дальше' : 'Готово'; go.focus({ preventScroll: true });
    };
    const check = () => {
      if (state.over) { pos++; return next(); }
      if (i.t === 'choice') { if (state.sel != null) finish(state.sel === i.a); return; }
      if (!inp.value.trim()) return inp.focus();
      if (good(i, inp.value)) return finish(true);
      if (near(i, inp.value) && !state.warned) { state.warned = true; fb.innerHTML = '<div class="note"><b>Почти.</b> Похоже на опечатку, проверь написание.</div>'; return inp.focus(); }
      if (synonym(i, inp.value) && !state.syn) { state.syn = true; fb.innerHTML = `<div class="note"><b>По смыслу близко,</b> но здесь нужно другое слово. Оно начинается на <b>${esc(answerText(i)[0])}</b>.</div>`; inp.select(); return; }
      finish(false);
    };
    $$('.opt', el).forEach(b => b.onclick = () => { if (state.over) return; state.sel = +b.dataset.n; $$('.opt', el).forEach(x => x.classList.toggle('sel', x === b)); go.disabled = false; });
    $('.hint', el).onclick = () => {
      state.hints++; const parts = [];
      if (rule) parts.push(rule.f.map(f => `<p><b>${esc(f[0])}:</b> ${en(f[1])}</p>`).join(''));
      if (state.hints > 1 || !rule) {
        state.help = true;
        if (i.t === 'choice') { const w = i.o.findIndex((_, n) => n !== i.a); $$('.opt', el)[w].classList.add('out'); parts.push('<p>Один неверный вариант зачёркнут.</p>'); }
        else parts.push(`<p>Первые буквы: <b>${esc(answerText(i).split(' ').map(w => w[0] + '·'.repeat(Math.max(0, w.length - 1))).join(' '))}</b></p>`);
        $('.hint', el).disabled = true;
      } else $('.hint', el).textContent = 'Ещё подсказка';
      fb.innerHTML = `<div class="note stack">${parts.join('')}</div>`; inp?.focus();
    };
    $('.show', el).onclick = () => { state.help = true; finish(false, true); };
    go.onclick = check;
    keyHandler = e => {
      if (e.key === 'Enter' && !e.target.closest?.('a,.hint,.show,.opt,.tr,.v')) { e.preventDefault(); check(); }
      else if (i.t === 'choice' && !state.over && /^[1-4]$/.test(e.key) && !e.target.matches?.('input,textarea')) $$('.opt', el)[e.key - 1]?.click();
    };
    if (opt.focus !== false && inp) inp.focus({ preventScroll: true });
  };
  next();
}
const markItem = (i, ok, again) => { if (!i.id || again) return; const k = 'q:' + i.id; if (!ok) srsMark(k, false); else if (S.srs[k]) srsMark(k, true); save(); };
const result = (r, t, next, label, extra = '') => `<div class="card stack"><p class="score">${r} / ${t}</p><p>${r === t ? 'Всё верно с первой попытки.' : r / t >= .7 ? 'Хороший результат. Ошибки вернутся в повторении завтра.' : 'Тема пока сырая. Открой правило ещё раз и повтори задания.'}</p>${extra}<div class="row"><a class="btn main" href="${next}">${label}</a><button class="btn" data-act="again">Пройти ещё раз</button></div></div>`;

/* ---------- карточки слов ---------- */
const wordItem = w => ({ t: 'word', q: w.ru, a: variants(w.en), e: '', w });
const clean = w => (w.ex || '').replace(/\*/g, '');
// пропуск в примере, готовая фраза или ввод слова: что подходит этому слову
function testItem(w, pool) {
  if (w.ex) { const a = [...w.ex.matchAll(/\*([^*]+)\*/g)].map(m => m[1]).join(' '); return { t: 'gap', q: `${w.ex.replace(/\*[^*]+\*/g, '___')} (${w.ru})`, a: [a], e: `${w.en} = ${w.ru}`, w }; }
  return /[?!…]|\.\.\.|\.$/.test(w.en) || w.en.split(' ').length > 4 ? wordChoice(w, pool) : wordItem(w);
}
// близкие по переводу слова: не ставим их рядом в вариантах и не считаем грубой ошибкой при вводе
const senses = r => r.toLowerCase().replace(/\([^)]*\)/g, '').split(/[;,.!?…]/).map(x => x.trim()).filter(Boolean);
const kin = (a, b) => { const B = senses(b.ru); return senses(a.ru).some(x => B.some(y => x === y || (Math.min(x.length, y.length) > 6 && (x.startsWith(y) || y.startsWith(x))))); };
const synonym = (i, v) => { const w = i.w && PV.get(String(v).trim().toLowerCase()); return !!w && w.en !== i.w.en && kin(w, i.w); };
function wordChoice(w, pool) {
  const others = shuffle(pool.filter(x => x.en !== w.en && x.ru !== w.ru && !kin(x, w))).slice(0, 3), all = shuffle([w, ...others]);
  return { t: 'choice', q: w.en, o: all.map(x => x.ru), a: all.indexOf(w), e: '', w };
}
function example(h) { for (const c of D.essay.ch) for (const s of c.s) if (new RegExp(`\\{(?:[^}=]+=)?${h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\}`, 'i').test(s[0])) return [plain(s[0]), s[1]]; return null; }
function cards(el, list, done) {
  let q = [...list], ok = 0; const total = list.length, seen = new Set();
  const next = () => {
    if (!q.length) { keyHandler = null; return done(ok, total); }
    const w = q[0], ex = w.ex ? [clean(w), ''] : example(w.en); let open = false;
    el.innerHTML = `<div class="stack"><div class="row between small muted"><span>${esc(w.cat || '')}</span><span>осталось ${q.length}</span></div>${bar((total - q.length) / total * 100)}
      <button class="card flash"><span class="big">${esc(w.en)}</span><span class="muted ans">Вспомни перевод, потом нажми</span></button><div class="after row" style="min-height:50px"></div></div>`;
    const flip = () => {
      if (open) return; open = true;
      $('.ans', el).outerHTML = `<span class="ans" style="font-size:1.250rem">${esc(w.ru)}</span>${ex ? `<span class="muted">${esc(ex[0])}${ex[1] ? `<br><span class="small">${esc(ex[1])}</span>` : ''}</span>` : ''}`;
      $('.after', el).innerHTML = `<button class="btn no">Не помню</button><button class="btn main yes">Помню</button><button class="btn quiet snd">${I.say} Послушать</button>`;
      $('.no', el).onclick = () => mark(false); $('.yes', el).onclick = () => mark(true); $('.snd', el).onclick = () => { hush(); say(w.en); };
    };
    const mark = r => {
      const k = 'w:' + w.en; if (!seen.has(w.en)) { seen.add(w.en); if (r) { ok++; srsAdd(k); } else srsMark(k, false); save(); }
      q.shift(); if (!r) q.splice(Math.min(4, q.length), 0, w); next();
    };
    $('.flash', el).onclick = flip;
    keyHandler = e => { if (e.target.closest?.('a')) return; if (!open && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); flip(); } else if (open && e.key === '1') mark(false); else if (open && (e.key === '2' || e.key === 'Enter')) { e.preventDefault(); mark(true); } };
  };
  next();
}

/* ---------- прогресс ---------- */
const sid = (m, s) => `m${m}:${s}`;
const isDone = id => !!S.done[id];
// записи к учебнику играют прямо с сайта издательства, копий у нас нет; своя запись того же модуля важнее
const AUDIO = 'https://mmpublications-hu.s3.eu-central-1.amazonaws.com/SCD/KLB1/', LIVE = BASE.tracks.map(t => ({ ...t, n: t.f, url: `${AUDIO}Audio/${t.f}.mp3` }));
const TOPIC = new Map(LIVE.map(t => [t.b, t.m])); // модуль учебника → модуль курса
const track = m => S.tracks.find(t => t.m === m) || LIVE.find(t => t.m === m);
// с личным набором слова модуля уходят в дополнительный тренажёр, а аудио встаёт после диалога
const stepsOf = m => STEPS.filter(s => !(PACK && s[0] === 'words')).flatMap(s => s[0] === 'listening' && track(m) ? [s, ['audio', 'Аудио из учебника', 'слова на слух, диктант, повтор вслух']] : [s]);
const dayIds = d => { const n = DAYS.indexOf(d) + 1; return [...(PACK && PACK.words.some(w => w.m === n) ? ['p' + n] : []), ...d.flatMap(x => typeof x === 'number' ? stepsOf(x).map(s => sid(x, s[0])) : [x])]; };
const pct = ids => ids.filter(isDone).length / ids.length * 100;
const finishStep = (id, r, t) => { S.done[id] = today(); if (t) S.score[id] = [r, t]; save(); };
const allIds = () => DAYS.flatMap(dayIds);
const nextStep = () => allIds().find(i => !isDone(i));
const stepHref = id => id === 'mid' || id === 'final' ? '#/exams/' + id : id === 'essay' ? '#/essay/all' : id[0] === 'p' ? '#/pack/' + id.slice(1) : `#/m/${id.slice(1).replace(':', '/')}`;
const stepName = id => { if (id === 'mid') return 'Мидтерм'; if (id === 'final') return 'Финальный экзамен'; if (id === 'essay') return 'Всё эссе целиком'; if (id[0] === 'p') return `Слова учебника, часть ${id.slice(1)}`; const [m, s] = id.slice(1).split(':'); return `Модуль ${m}: ${stepsOf(+m).find(x => x[0] === s)[1].toLowerCase()}`; };

/* ---------- экраны ---------- */
const view = {};
view.home = () => {
  const nx = nextStep(), di = nx ? DAYS.findIndex(d => dayIds(d).includes(nx)) : 9, due = dueKeys().length, known = mainWords().filter(w => S.srs['w:' + w.en]).length, total = pct(allIds());
  const left = nx ? dayIds(DAYS[di]).filter(i => !isDone(i)).length : 0;
  main.innerHTML = `<div class="hero"><section class="card coal"><div class="stack"><h1>${!nx ? 'Курс пройден' : total ? `День ${di + 1} из 10` : 'Английский B1 за 10 дней'}</h1>
    <p class="muted">${!nx ? 'Повторяй слова и пробуй случайные варианты экзамена.' : total ? `Дальше: ${stepName(nx)}. На этот день осталось ${left} ${plural(left, 'шаг', 'шага', 'шагов')}.` : 'Двенадцать модулей, мидтерм и финал. Каждую тему объясняем один раз, а возвращаем только то, где ты ошибся.'}</p></div>
    <a class="btn light" href="${nx ? stepHref(nx) : '#/exams'}">${!nx ? 'К экзаменам' : total ? 'Продолжить' : 'Начать день 1'}</a><div class="stack">${bar(total)}<p class="small muted">Пройдено ${Math.round(total)}% курса</p></div></section>
    <nav class="card stairs" aria-label="Дни курса">${DAYS.map((d, i) => { const p = pct(dayIds(d)); return `<a href="#/day/${i + 1}" class="${i === di && nx ? 'now' : ''} ${p === 100 ? 'done' : ''}" style="--h:${28 + i * 8}%;--p:${p}%" aria-label="День ${i + 1}, пройдено ${Math.round(p)}%"><span>${i + 1}</span></a>`; }).join('')}</nav></div>
    <div class="facts"><a class="card fact" href="#/review"><b>${due}</b>повторить сегодня</a><a class="card fact" href="#/words"><b>${known} / ${mainWords().length}</b>слов в работе</a><a class="card fact" href="#/mistakes"><b>${mistakes().length}</b>${plural(mistakes().length, 'ошибка', 'ошибки', 'ошибок')} разобрать</a></div>
    <a class="card row between pk" href="#/pack"><span><b>Слова и аудио из учебника</b><br><span class="muted small">${PACK.words.length} ${plural(PACK.words.length, 'слово', 'слова', 'слов')} и ${LIVE.length + S.tracks.length} ${plural(LIVE.length + S.tracks.length, 'аудиозапись', 'аудиозаписи', 'аудиозаписей')}</span></span><span class="btn">Открыть</span></a><h2 style="margin:34px 0 14px">План по дням</h2><div class="days">${DAYS.map((d, i) => `<section class="card day" id="d${i + 1}"><span class="n">${i + 1}</span><div>${PACK && PACK.words.some(w => w.m === i + 1) ? `<a href="#/pack/${i + 1}">Слова учебника, часть ${i + 1}<small>${PACK.words.filter(w => w.m === i + 1).length} слов: ${[...new Set(PACK.words.filter(w => w.m === i + 1).map(w => w.cat))].join(', ').toLowerCase()}</small></a>` : ''}${d.map(x => typeof x === 'number' ? `<a href="#/m/${x}">${M.get(x).title}<small>${M.get(x).topics}</small></a>` : `<a href="${stepHref(x)}">${stepName(x)}<small>${x === 'mid' ? 'модули 1–6' : x === 'final' ? 'модули 1–12' : 'вспомни все слова в истории'}</small></a>`).join('')}<div style="margin-top:10px">${bar(pct(dayIds(d)))}</div></div></section>`).join('')}</div>`;
};
view.day = n => { const d = DAYS[n - 1]; if (!d) return view.home(); if (d.length === 1 && !PACK) { location.replace('#/m/' + d[0]); return; } view.home(); $('#d' + n).scrollIntoView({ block: 'center' }); };

view.m = (id, step) => {
  const m = M.get(+id); if (!m) return view.home();
  if (step) return stepView(m, step);
  main.innerHTML = `<div class="narrow stack-l">${head('План', '#/', `${m.id}. ${m.title}`, m.topics)}<ol class="steps">${stepsOf(m.id).map(([k, t, d]) => { const i = sid(m.id, k), s = S.score[i]; return `<li class="${isDone(i) ? 'done' : ''}"><a href="#/m/${m.id}/${k}"><span class="dot">${isDone(i) ? I.ok : ''}</span><span class="t"><b>${t}</b><span class="muted small">${d}</span></span>${s ? `<span class="muted small">${s[0]} / ${s[1]}</span>` : ''}</a></li>`; }).join('')}</ol></div>`;
};
const after = (m, k) => { const L = stepsOf(m.id), n = L.findIndex(s => s[0] === k) + 1; if (n && n < L.length) return [`#/m/${m.id}/${L[n][0]}`, `Дальше: ${L[n][1].toLowerCase()}`]; const x = nextStep(); return x ? [stepHref(x), `Дальше: ${stepName(x)}`] : ['#/', 'К плану']; };
function stepView(m, k) {
  const st = [...stepsOf(m.id), STEPS[0]].find(s => s[0] === k); if (!st) return view.m(m.id);
  const id = sid(m.id, k), top = head(`${m.id}. ${m.title}`, `#/m/${m.id}`, st[1]);
  const shell = (extra = '') => { main.innerHTML = `<div class="narrow stack">${top}${extra}<div id="run"></div></div>`; return $('#run'); };
  const end = el => (r, t) => { finishStep(id, r, t); el.innerHTML = result(r, t, ...after(m, k)); $('[data-act=again]', el).onclick = () => stepView(m, k); };
  if (k === 'words') {
    const cats = [...new Set(m.words.map(w => w.cat))]; let c = 0, R = 0, T = 0; const el = shell();
    const round = () => {
      if (c >= cats.length) return end(el)(R, T);
      const ws = m.words.filter(w => w.cat === cats[c]);
      cards(el, ws, () => quiz(el, [...shuffle(ws).slice(0, 4).map(w => wordChoice(w, m.words)), ...shuffle(ws).slice(0, 4).map(wordItem)], (r, t) => { R += r; T += t; c++; round(); }, { mark: (i, ok, again) => { if (!again && !ok) { srsMark('w:' + i.w.en, false); save(); } } }));
    };
    return round();
  }
  if (k === 'audio') { const el = shell(); return audioLesson(el, track(m.id), () => { finishStep(id); location.hash = after(m, k)[0]; }, m.id); }
  if (k === 'rules') {
    let n = 0, R = 0, T = 0; const el = shell();
    const page = () => {
      if (n >= m.rules.length) return end(el)(R, T);
      el.innerHTML = `<div class="stack"><p class="small muted">Правило ${n + 1} из ${m.rules.length}</p><div class="card stack"><h2>${esc(m.rules[n].title)}</h2>${ruleBody(m.rules[n])}</div><h3>Проверь себя</h3><div class="rq"></div></div>`;
      quiz($('.rq', el), m.rules[n].q, (r, t) => { R += r; T += t; n++; page(); scrollTo(0, 0); }, { mark: markItem, focus: false });
    };
    return page();
  }
  if (k === 'practice') { const ord = { choice: 0, gap: 1, transform: 2, translate: 3 }, el = shell(); return quiz(el, [...m.tasks].sort((a, b) => ord[a.t] - ord[b.t]), end(el), { mark: markItem }); }
  if (k === 'reading' || k === 'listening') {
    const x = m[k], el = shell(k === 'reading' ? `<div class="card stack"><div class="row between"><h2>${en(x.title)}</h2>${trAll}</div>${paras(x.p)}</div><h3>Вопросы</h3>`
      : `<div class="card stack"><h2>${en(x.title)}</h2><p class="muted">Послушай два раза и отвечай по памяти. Текст открой, если совсем трудно.</p><div class="row"><button class="btn main" id="pl">Слушать диалог</button>${rateBtn()}<button class="btn quiet" id="sc" aria-expanded="false">Показать текст</button></div>${voiceNote()}<div id="tx" class="stack" hidden>${trAll}${dialog(x.p)}</div></div><h3>Вопросы</h3>`);
    if (k === 'listening') { $('#pl').onclick = e => play(x.p[0], e.currentTarget); toggle($('#sc'), $('#tx'), 'Показать текст', 'Скрыть текст'); }
    return quiz(el, x.q, end(el), { mark: markItem });
  }
  if (k === 'story') { const el = shell(); return chapter(el, D.essay.ch[m.id - 1], `<button class="btn main" id="fin">Прочитал, дальше</button>`, () => { finishStep(id); location.hash = after(m, k)[0]; }); }
  if (k === 'writing') { const el = shell(); writing(el, m.writing, 'm' + m.id); el.insertAdjacentHTML('beforeend', '<div class="row" style="margin-top:18px"><button class="btn main" id="fin">Готово</button></div>'); $('#fin').onclick = () => { finishStep(id); location.hash = after(m, k)[0]; }; }
}
const toggle = (b, t, a, z) => { b.onclick = () => { t.hidden = !t.hidden; b.textContent = t.hidden ? a : z; b.setAttribute('aria-expanded', !t.hidden); }; };
const rateBtn = () => `<button class="btn" data-act="rate">Скорость ${S.rate}×</button>`;
const voiceNote = () => synth ? '' : '<p class="note">В этом браузере нет озвучки. Открой текст и прочитай диалог.</p>';
const ruleBody = r => `<p>${esc(r.s)}</p><div class="formula">${r.f.map(f => `<div><b>${esc(f[0])}</b><span>${en(f[1])}</span></div>`).join('')}</div><ul class="ex">${r.ex.map(e => `<li>${en(e[0])}<br><span class="ru">${esc(e[1])}</span></li>`).join('')}</ul>${r.x.map(x => `<div class="note"><b>Частая ошибка</b><p><span class="wrong">${esc(x[0])}</span></p><p>${en(x[1])}</p><p class="small muted">${esc(x[2])}</p></div>`).join('')}`;

function writing(el, w, key) {
  const plan = S.plan[key] || [];
  el.innerHTML = `<div class="stack"><div class="card stack"><p>${esc(w.task)}</p><div>${w.plan.map((p, i) => `<label class="check"><input type="checkbox" data-i="${i}" ${plan.includes(i) ? 'checked' : ''}><span>${esc(p)}</span></label>`).join('')}</div></div>
    ${w.phrases.length ? `<div class="card stack"><h3>Полезные фразы</h3><ul class="ex">${w.phrases.map(p => `<li>${en(p[0])}<br><span class="ru">${esc(p[1])}</span></li>`).join('')}</ul></div>` : ''}
    <label class="stack"><span class="row between"><b>Твой текст</b><span class="muted small cnt"></span></span><textarea lang="en" spellcheck="true"></textarea></label>
    <details class="card"><summary>Образец ответа</summary><div class="stack">${trAll}<div class="text">${w.model.map(s => `<p style="margin:0">${sent(s)}</p>`).join('')}</div></div></details></div>`;
  const ta = $('textarea', el), cnt = $('.cnt', el); ta.value = S.draft[key] || '';
  const c = () => { const n = (ta.value.match(/[A-Za-z'’-]+/g) || []).length; cnt.textContent = `${n} ${plural(n, 'слово', 'слова', 'слов')}`; }; c();
  ta.oninput = () => { S.draft[key] = ta.value; save(); c(); };
  $$('.check input', el).forEach(b => b.onchange = () => { S.plan[key] = $$('.check input', el).flatMap((x, i) => x.checked ? [i] : []); save(); });
}

/* правила */
view.rules = id => {
  const tab = id === 'verbs';
  main.innerHTML = `<div class="stack"><h1>Правила</h1><div class="chips"><a class="chip" href="#/rules" ${tab ? '' : 'aria-current="page"'}>Грамматика</a><a class="chip" href="#/rules/verbs" ${tab ? 'aria-current="page"' : ''}>Неправильные глаголы</a></div>
    <input class="inp" id="s" type="search" placeholder="${tab ? 'Найти глагол' : 'Найти правило: used to, пассив, if'}" aria-label="Поиск"><div id="list" class="stack"></div></div>`;
  const list = $('#list'), s = $('#s'); let hide = false;
  const draw = () => {
    const q = s.value.trim().toLowerCase();
    if (tab) {
      const v = D.verbs.filter(r => r.join(' ').toLowerCase().includes(q));
      list.innerHTML = `<button class="btn sm" id="hd" aria-pressed="${hide}">${hide ? 'Показать формы' : 'Скрыть формы и вспомнить'}</button><div class="card scroll"><table><thead><tr><th>Начальная</th><th>Past Simple</th><th>V3</th><th>Перевод</th></tr></thead><tbody>${v.map(r => `<tr><td><b>${r[0]}</b></td>${[1, 2].map(i => `<td>${hide ? `<button class="chip" data-f="${r[i]}">?</button>` : r[i].replace('/', ' / ')}</td>`).join('')}<td class="muted">${r[3]}</td></tr>`).join('')}</tbody></table></div>`;
      $('#hd').onclick = () => { hide = !hide; draw(); }; $$('[data-f]', list).forEach(b => b.onclick = () => { b.outerHTML = b.dataset.f.replace('/', ' / '); });
    } else {
      const hit = r => !q || [r.title, r.s, ...r.f.flat(), ...r.ex.flat()].join(' ').toLowerCase().includes(q);
      list.innerHTML = D.modules.map(m => { const rs = m.rules.filter(hit); return rs.length ? `<h2 style="margin-top:26px">${m.id}. ${m.title}</h2>${rs.map(r => `<details class="card" id="${r.id}" ${id === r.id ? 'open' : ''}><summary>${esc(r.title)}</summary><div class="stack">${ruleBody(r)}<button class="btn" data-train="${r.id}">Потренировать</button><div class="tq"></div></div></details>`).join('')}` : ''; }).join('') || '<p class="muted">Ничего не нашлось. Попробуй другое слово.</p>';
      $$('[data-train]', list).forEach(b => b.onclick = () => { const r = b.dataset.train, items = [...RULES.get(r).q, ...[...ITEMS.values()].filter(i => i.ref === r && /t\d+$/.test(i.id))], box = b.nextElementSibling; b.hidden = true; quiz(box, shuffle(items), (a, t) => { box.innerHTML = `<div class="note"><b>${a} из ${t}</b> с первой попытки.</div>`; b.hidden = false; }, { mark: markItem }); });
    }
  };
  s.oninput = draw; draw(); if (id && !tab) $('#' + id)?.scrollIntoView();
};

/* слова */
const F = { src: 'main', m: 'all', cat: '', st: 'all', q: '', hide: false };
view.words = sub => {
  if (sub === 'my') return myWords();
  main.innerHTML = `<div class="stack"><div class="row between"><h1>Слова</h1><div class="row"><a class="btn" href="#/words/my">Добавить слова</a><a class="btn" href="#/pack">Аудио учебника</a></div></div>${PACK ? `<div class="chips">${[['main', `Главные, ${PACK.words.length}`], ['extra', `Дополнительные, ${extraWords().length}`]].map(([k, t]) => `<button class="chip" data-src="${k}" aria-pressed="${F.src === k}">${t}</button>`).join('')}</div>` : ''}
    <div class="row"><select id="fm" style="width:auto;flex:1 1 220px" aria-label="Модуль"><option value="all">${PACK && F.src === 'main' ? 'Все части' : 'Все модули'}</option>${PACK && F.src === 'main' ? Array.from({ length: Math.max(...PACK.words.map(w => w.m)) }, (_, i) => `<option value="${i + 1}">Часть ${i + 1}</option>`).join('') : D.modules.map(m => `<option value="${m.id}">${m.id}. ${m.title}</option>`).join('')}${S.my.length && F.src === 'main' ? '<option value="0">Мои слова</option>' : ''}</select>
    <select id="fs" style="width:auto;flex:1 1 180px" aria-label="Статус"><option value="all">Любой статус</option><option value="new">Ещё не начаты</option><option value="learn">Учу</option><option value="done">Выучены</option></select><input class="inp" id="q" type="search" style="flex:2 1 220px;width:auto" placeholder="Найти слово или перевод" aria-label="Поиск"></div>
    <div id="cats" class="chips"></div><div class="row" id="acts"><button class="btn main" data-tr="cards">Карточки</button><button class="btn" data-tr="choice">Выбор</button><button class="btn" data-tr="type">Ввод</button><button class="btn quiet" id="hd"></button><span class="muted small" id="n"></span></div><div id="list"></div></div>`;
  const status = w => { const c = S.srs['w:' + w.en]; return !c ? 'new' : c.done ? 'done' : 'learn'; };
  const get = () => allWords().filter(w => (F.m === 'all' || w.m === +F.m) && (!F.cat || w.cat === F.cat) && (F.st === 'all' || status(w) === F.st) && (!F.q || (w.en + ' ' + w.ru).toLowerCase().includes(F.q)));
  const draw = () => {
    const cats = F.m === 'all' ? (PACK && F.src === 'main' ? [...new Set(allWords().map(w => w.cat))] : []) : [...new Set(allWords().filter(w => w.m === +F.m).map(w => w.cat))]; if (!cats.includes(F.cat)) F.cat = '';
    $('#cats').innerHTML = cats.length > 1 ? cats.map(c => `<button class="chip" aria-pressed="${F.cat === c}">${esc(c)}</button>`).join('') : '';
    $$('#cats .chip').forEach(b => b.onclick = () => { F.cat = F.cat === b.textContent ? '' : b.textContent; draw(); });
    const ws = get(), g = Map.groupBy ? Map.groupBy(ws, w => w.cat) : ws.reduce((a, w) => a.set(w.cat, [...(a.get(w.cat) || []), w]), new Map());
    $('#n').textContent = `${ws.length} ${plural(ws.length, 'слово', 'слова', 'слов')}`; $('#hd').textContent = F.hide ? 'Показать перевод' : 'Скрыть перевод';
    $('#list').innerHTML = [...g].map(([c, l]) => `<section class="card" style="margin-top:14px"><h3 style="margin-bottom:12px">${esc(c)}</h3><div class="words">${l.map(w => `<div class="word"><div><b>${esc(w.en)}</b><span class="muted ${F.hide ? 'hid' : ''}">${esc(w.ru)}</span></div><button class="ic" data-say="${esc(w.en)}" aria-label="Послушать ${esc(w.en)}">${I.say}</button><button class="ic ${status(w) !== 'new' ? 'on' : ''}" data-add="${esc(w.en)}" aria-label="${status(w) === 'new' ? 'Добавить в повторение' : 'Уже в повторении'}">${status(w) === 'new' ? I.add : I.ok}</button></div>`).join('')}</div></section>`).join('') || '<p class="muted">Под эти фильтры слов нет. Сними один из них.</p>';
  };
  $$('[data-src]').forEach(b => b.onclick = () => { F.src = b.dataset.src; F.m = 'all'; F.cat = ''; render(); });
  $('#fm').value = F.m; if (!$('#fm').value) $('#fm').value = F.m = 'all'; $('#fs').value = F.st; $('#q').value = F.q;
  $('#fm').onchange = e => { F.m = e.target.value; draw(); }; $('#fs').onchange = e => { F.st = e.target.value; draw(); }; $('#q').oninput = e => { F.q = e.target.value.trim().toLowerCase(); draw(); };
  $('#hd').onclick = () => { F.hide = !F.hide; draw(); };
  $$('[data-tr]').forEach(b => b.onclick = () => {
    const ws = shuffle(get()).slice(0, 20); if (!ws.length) return;
    main.innerHTML = `<div class="narrow stack">${head('Слова', '#/words', 'Тренировка слов')}<div id="run"></div></div>`; $('.back').onclick = e => { e.preventDefault(); render(); };
    const el = $('#run'), end = (r, t) => { el.innerHTML = `<div class="card stack"><p class="score">${r} / ${t}</p><p>Слова с ошибками вернутся в повторении завтра.</p><button class="btn main" id="ok">К словам</button></div>`; $('#ok').onclick = render; };
    const mk = { mark: (i, ok, again) => { if (again) return; const k = 'w:' + i.w.en; if (ok) srsAdd(k); else srsMark(k, false); save(); } };
    b.dataset.tr === 'cards' ? cards(el, ws, end) : quiz(el, ws.map(w => b.dataset.tr === 'choice' ? wordChoice(w, allWords()) : testItem(w, allWords())), end, mk);
  });
  draw();
};
function myWords() {
  main.innerHTML = `<div class="narrow stack">${head('Слова', '#/words', 'Мои слова', 'Добавь слова из своего учебника. Они попадут в карточки и повторение.')}<div class="card stack"><label class="stack"><b>По одному на строку: слово, тире, перевод</b><textarea id="t" style="min-height:130px" placeholder="challenge - сложная задача"></textarea></label><div class="row"><button class="btn main" id="add">Добавить</button><span class="muted" id="msg" aria-live="polite"></span></div></div><div id="l"></div></div>`;
  const draw = () => { $('#l').innerHTML = S.my.length ? `<div class="card">${S.my.map((w, i) => `<div class="word"><div><b>${esc(w.en)}</b><span class="muted">${esc(w.ru)}</span></div><button class="ic" data-d="${i}" aria-label="Удалить ${esc(w.en)}">${I.del}</button></div>`).join('')}</div>` : ''; $$('[data-d]').forEach(b => b.onclick = () => { const [w] = S.my.splice(+b.dataset.d, 1); if (!BY.has(w.en)) delete S.srs['w:' + w.en]; save(); draw(); }); };
  $('#add').onclick = () => {
    let n = 0; const bad = [];
    $('#t').value.split('\n').filter(l => l.trim()).forEach(l => { const m = l.match(/^\s*(.+?)\s*(?:\s[-–—]\s|[=:\t])\s*(.+?)\s*$/); if (!m) return bad.push(l); const e = m[1].toLowerCase(); if (!BY.has(e) && !packWord(e) && !S.my.some(w => w.en === e)) { S.my.push({ en: e, ru: m[2] }); srsAdd('w:' + e, true); n++; } });
    save(); $('#t').value = bad.join('\n'); $('#msg').textContent = `Добавлено: ${n}.${bad.length ? ' В оставшихся строках нет тире с пробелами.' : ''}`; draw();
  };
  draw();
}

/* эссе */
let essayMode = 'read';
function chapter(el, c, foot = '', fin) {
  const draw = () => {
    const ask = essayMode === 'ask';
    el.innerHTML = `<div class="stack"><div class="row"><div class="chips">${[['read', 'Читать'], ['ask', 'Вспоминать слова']].map(([k, t]) => `<button class="chip" data-md="${k}" aria-pressed="${essayMode === k}">${t}</button>`).join('')}</div>${ask ? '' : trAll}<button class="btn sm" id="ls">Слушать</button></div>
      <article class="card stack"><h2>${en(c.en)}</h2><p class="muted">${ask ? 'Вспомни английское слово, потом нажми на перевод.' : esc(c.ru)}</p><div class="text"><p>${c.s.map(s => sent(s, x => story(x, ask))).join('')}</p></div></article><div class="row">${foot}</div></div>`;
    $$('[data-md]', el).forEach(b => b.onclick = () => { essayMode = b.dataset.md; draw(); });
    $('#ls', el).onclick = e => play(c.s, e.currentTarget); const f = $('#fin', el); if (f) f.onclick = fin;
  };
  draw();
}
view.essay = n => {
  const all = n === 'all', i = all ? 1 : Math.min(12, Math.max(1, +n || 1)), e = D.essay;
  main.innerHTML = `<div class="narrow stack"><h1>${esc(e.en)}</h1><p class="muted">${esc(e.ru)}. В этой истории встречаются все ${WORDS.length} слов курса.</p><div class="chips">${e.ch.map(c => `<a class="chip" href="#/essay/${c.id}" ${!all && c.id === i ? 'aria-current="page"' : ''} aria-label="Глава ${c.id}">${c.id}</a>`).join('')}<a class="chip" href="#/essay/all" ${all ? 'aria-current="page"' : ''}>Всё сразу</a></div><div id="run" class="stack-l"></div></div>`;
  if (all) {
    const run = $('#run'); run.innerHTML = `<div class="row">${trAll}</div>${e.ch.map(c => `<article class="card stack"><h2>${c.id}. ${en(c.en)}</h2><div class="text"><p>${c.s.map(s => sent(s, story)).join('')}</p></div></article>`).join('')}<button class="btn main" id="fin">Прочитал всё эссе</button>`;
    $('#fin').onclick = () => { finishStep('essay'); location.hash = '#/exams/final'; };
  } else chapter($('#run'), e.ch[i - 1], i < 12 ? `<a class="btn main" href="#/essay/${i + 1}">Глава ${i + 1}</a>` : '<a class="btn main" href="#/exams">К экзаменам</a>');
};

/* повторение и ошибки */
const mistakes = () => Object.keys(S.srs).filter(k => k.startsWith('q:') && !S.srs[k].done && ITEMS.has(k.slice(2)));
const session = (title, sub, keys, empty) => {
  main.innerHTML = `<div class="narrow stack">${head('План', '#/', title, sub)}<div id="run"></div></div>`; const el = $('#run');
  if (!keys.length) { el.innerHTML = `<div class="card stack"><p>${empty}</p><a class="btn main" href="#/">К плану</a></div>`; return; }
  const items = shuffle(keys).slice(0, 30).map(k => { const x = resolve(k); return k.startsWith('q:') ? { ...x, k } : { ...testItem(x, mainWords()), k }; });
  quiz(el, items, (r, t) => { el.innerHTML = `<div class="card stack"><p class="score">${r} / ${t}</p><p>Верные ответы вернутся позже, ошибки — завтра.</p><a class="btn main" href="#/">К плану</a></div>`; }, { mark: (i, ok, again) => { if (!again) { srsMark(i.k, ok); save(); } } });
};
view.review = () => session('Повторение', 'Слова и задания возвращаются через 1, 3 и 7 дней.', dueKeys(), 'На сегодня всё. Пройди следующий шаг плана, и новые карточки появятся здесь завтра.');
view.mistakes = () => session('Мои ошибки', 'Задания, где ты ошибся или открыл ответ.', mistakes(), 'Ошибок пока нет. Они появятся здесь после практики.');

/* экзамены */
let tick = null;
view.exams = id => {
  if (id) return exam(id);
  const row = (e, d) => { const h = S.exams[e.id] || [], b = h.length ? Math.max(...h.map(x => x.p)) : null; return `<section class="card stack"><h2>${e.title}</h2><p class="muted">${d}</p>${b != null ? `<p>Лучший результат: <b>${b}%</b>, попыток: ${h.length}</p>` : ''}<a class="btn main" href="#/exams/${e.id}">${h.length ? 'Пройти ещё раз' : 'Начать'}</a></section>`; };
  main.innerHTML = `<div class="stack"><h1>Экзамены</h1><p class="muted">Вопросы в мидтерме и финале новые, в уроках их не было. Подсказок нет, разбор откроется после сдачи.</p><div class="days">${D.exams.map(e => row(e, `${e.range} · ${e.min} минут · ${e.parts.reduce((s, p) => s + p.items.length, 0)} вопросов и письмо`)).join('')}${row({ id: 'random', title: 'Случайный вариант' }, 'Все модули · 30 минут · 30 вопросов, каждый раз разные')}</div></div>`;
};
function randomExam() {
  const pick = (f, n) => shuffle([...ITEMS.values()].filter(f)).slice(0, n), t = k => i => i.t === k && /t\d+$/.test(i.id);
  return { id: 'random', title: 'Случайный вариант', min: 30, parts: [
    { id: 'vocab', title: 'Лексика', items: shuffle(mainWords()).slice(0, 10).map(w => ({ ...testItem(w, mainWords()), ref: (PACK ? 'pd' : 'v') + w.m })) },
    { id: 'grammar', title: 'Грамматика', items: [...pick(t('choice'), 7), ...pick(t('gap'), 5)] },
    { id: 'transform', title: 'Переделай предложение', items: pick(t('transform'), 5) }, { id: 'translate', title: 'Переведи', items: pick(t('translate'), 3) }] };
}
function exam(id) {
  const e = id === 'random' ? randomExam() : D.exams.find(x => x.id === id); if (!e) return view.exams();
  let n = 0; const flat = []; const num = i => { i._n = n; flat.push(i); return n++; };
  const one = i => { const k = num(i); return `<div class="exam-q stack" data-k="${k}"><div class="q">${k + 1}. ${i.src ? `<span class="src">${en(i.src)}</span>` : ''}${i.t === 'word' || i.t === 'translate' ? esc(i.q) : en(i.q)}</div>${i.t === 'choice' ? `<div class="opts">${i.o.map((o, x) => `<button class="opt" data-n="${x}" aria-pressed="false"><span>${esc(o)}</span></button>`).join('')}</div>` : `<input class="inp" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Ответ ${k + 1}">`}<div class="fb"></div></div>`; };
  const part = p => {
    if (p.w) return `<section class="card stack"><h2>${p.title}</h2><p class="muted small">Эту часть проверь сам по плану и образцу после сдачи, в процент она не входит.</p><div class="wr"></div></section>`;
    let body = '';
    if (p.id === 'cloze') { const s = p.p.map(x => `<p>${x.map(([t, r]) => { const parts = t.split(/\{(\d+)\}/); return `<span class="s">${parts.map((y, j) => j % 2 ? (() => { const it = p.items[+y - 1], k = num(it); return `<input class="cz" data-k="${k}" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Пропуск ${y}" placeholder="${y}">`; })() : en(y)).join('')}<button class="tr" hidden aria-expanded="false" aria-label="Перевод предложения">RU</button><span class="ru" hidden>${esc(r)}</span></span> `; }).join('')}</p>`).join(''); return `<section class="card stack"><h2>${p.title}</h2><h3>${en(p.title2)}</h3><p class="muted">Впиши в каждый пропуск одно слово. В одном месте нужны два.</p><div class="text">${s}</div><div class="fb-cz stack"></div></section>`; }
    if (p.id === 'reading') body = `<h3>${en(p.title2)}</h3>${paras(p.p)}`;
    if (p.id === 'listening') body = `<h3>${en(p.title2)}</h3><div class="row"><button class="btn main pl">Слушать диалог</button>${rateBtn()}</div>${voiceNote()}<div class="tx" ${synth ? 'hidden' : ''}>${dialog(p.p)}</div>`;
    return `<section class="card stack"><h2>${p.title}</h2>${body}<div>${p.items.map(one).join('')}</div></section>`;
  };
  main.innerHTML = `<div class="narrow stack exam">${head('Экзамены', '#/exams', e.title)}<div class="timer coal"><b id="tm"></b><button class="btn sm light" id="sub">Сдать</button></div><div id="res"></div>${e.parts.map(part).join('')}<button class="btn main" id="sub2">Сдать работу</button></div>`;
  main.dataset.exam = 1; const W = e.parts.find(p => p.w); if (W) { writing($('.wr'), W.w, 'x' + id); $('.wr details').hidden = true; }
  const L = e.parts.find(p => p.id === 'listening'); if (L) $('.pl').onclick = ev => play(L.p[0], ev.currentTarget);
  const ans = {}; $$('.exam-q').forEach(b => $$('.opt', b).forEach(o => o.onclick = () => { ans[b.dataset.k] = +o.dataset.n; $$('.opt', b).forEach(x => { x.classList.toggle('sel', x === o); x.setAttribute('aria-pressed', x === o); }); }));
  const stop = Date.now() + e.min * 6e4; const t = () => { const s = Math.round((stop - Date.now()) / 1000), a = Math.abs(s), el = $('#tm'); if (!el) return clearInterval(tick); el.textContent = `${s < 0 ? '+' : ''}${a / 60 | 0}:${String(a % 60).padStart(2, '0')}`; }; t(); tick = setInterval(t, 1000);
  let sure = false;
  const submit = () => {
    const val = i => i.t === 'choice' ? ans[i._n] : ($(`.exam-q[data-k="${i._n}"] .inp`) || $(`.cz[data-k="${i._n}"]`)).value.trim();
    const empty = flat.filter(i => val(i) == null || val(i) === '').length;
    if (empty && !sure) { sure = true; $('#res').innerHTML = `<div class="note bad"><b>Без ответа: ${empty}.</b> Нажми «Сдать» ещё раз, если хочешь закончить сейчас.</div>`; $('#res').scrollIntoView({ block: 'center' }); return; }
    clearInterval(tick); hush(); delete main.dataset.exam; const weak = {}, by = []; let R = 0;
    e.parts.filter(p => p.items.length).forEach(p => {
      let r = 0; p.items.forEach(i => {
        const v = val(i), ok = i.t === 'choice' ? v === i.a : good(i, v); if (ok) { r++; if (i.w) srsAdd('w:' + i.w.en); } else { if (i.ref) weak[i.ref] = (weak[i.ref] || 0) + 1; if (i.w) srsMark('w:' + i.w.en, false); else if (i.id) srsMark('q:' + i.id, false); }
        const note = `<div class="note ${ok ? 'ok' : 'bad'}"><b>${ok ? 'Верно' : 'Неверно'}</b>${ok ? '' : `<p>${i.t === 'cloze' ? i.n + '. ' : ''}${en(answerText(i))}</p>`}${i.e ? `<p>${esc(i.e)}</p>` : ''}</div>`;
        if (i.t === 'cloze') { const c = $(`.cz[data-k="${i._n}"]`); c.readOnly = true; c.classList.add(ok ? 'ok' : 'bad'); if (!ok) $('.fb-cz').insertAdjacentHTML('beforeend', note); return; }
        const b = $(`.exam-q[data-k="${i._n}"]`); $('.fb', b).innerHTML = note; const inp = $('.inp', b); if (inp) { inp.readOnly = true; inp.classList.add(ok ? 'ok' : 'bad'); }
        $$('.opt', b).forEach((o, x) => { o.disabled = true; o.classList.remove('sel'); if (x === i.a) o.classList.add('ok'); else if (x === v) o.classList.add('bad'); });
      }); R += r; by.push([p.title, r, p.items.length]);
    });
    const P = Math.round(R / flat.length * 100); (S.exams[id] ||= []).push({ d: today(), p: P }); if (id !== 'random') S.done[id] = today(); save();
    const link = k => RULES.has(k) ? `<a href="#/rules/${k}">${esc(RULES.get(k).title)}</a>` : /^v\d+$/.test(k) ? `<a href="#/m/${k.slice(1)}/words">Слова: ${esc(M.get(+k.slice(1)).title)}</a>` : /^pd\d+$/.test(k) ? `<a href="#/pack/${k.slice(2)}">Слова учебника, часть ${k.slice(2)}</a>` : k === 'reading' ? 'Чтение' : 'Аудирование';
    const ws = Object.entries(weak).sort((a, b) => b[1] - a[1]).slice(0, 8);
    $('#res').innerHTML = `<div class="card stack"><p class="score">${P}%</p><p>${R} из ${flat.length}. ${P >= 85 ? 'Отличный уровень для этого экзамена.' : P >= 60 ? 'Проходной уровень. Закрой слабые темы, и будет выше.' : 'Пока рано. Начни со слабых тем ниже и попробуй ещё раз.'}</p><div class="scroll"><table><tbody>${by.map(b => `<tr><td>${b[0]}</td><td>${b[1]} / ${b[2]}</td></tr>`).join('')}</tbody></table></div>${ws.length ? `<div><h3 style="margin-bottom:8px">Повтори в первую очередь</h3><ul>${ws.map(([k, c]) => `<li>${link(k)} <span class="muted small">${c} ${plural(c, 'ошибка', 'ошибки', 'ошибок')}</span></li>`).join('')}</ul></div>` : ''}<div class="row"><a class="btn main" href="#/">К плану</a><button class="btn" id="re">Пройти ещё раз</button></div></div>`;
    $('#re').onclick = render; $('.timer').hidden = $('#sub2').hidden = true; $$('.exam .tr').forEach(b => b.hidden = false); $$('.tx,.wr details').forEach(x => x.hidden = false); scrollTo(0, 0);
  };
  $$('.exam .tr').forEach(b => b.hidden = true);
  $('#sub').onclick = $('#sub2').onclick = submit;
}

/* слова и аудио из учебника, рядом свои файлы ученика */
const idb = (mode, f) => new Promise((ok, no) => {
  const r = indexedDB.open('decada', 1); r.onupgradeneeded = () => r.result.createObjectStore('audio'); r.onerror = () => no(r.error);
  r.onsuccess = () => { const db = r.result, t = db.transaction('audio', mode), q = f(t.objectStore('audio')); t.oncomplete = () => { db.close(); ok(q?.result); }; t.onerror = () => { db.close(); no(t.error); }; };
});
const trackInfo = name => { const m = name.match(/(?:^|_)M(\d{1,2})(?:_|\D)/i), n = m ? +m[1] : 0; return { n: name, m: TOPIC.get(n) || 0, t: TOPIC.has(n) ? `Модуль ${n} учебника, своя запись` : name.replace(/\.\w+$/, '').replace(/^\d+_/, '').replace(/_/g, ' ').toLowerCase() }; };
S.tracks.forEach(t => Object.assign(t, trackInfo(t.n)));
view.pack = n => {
  if (n) return packDay(+n);
  main.innerHTML = `<div class="narrow stack">${head('План', '#/', 'Слова и аудио из учебника')}
    <div class="card stack"><h2>Слова</h2><p>${PACK.words.length} ${plural(PACK.words.length, 'слово', 'слова', 'слов')} по категориям, разделены на ${Math.max(...PACK.words.map(w => w.m))} частей. Остальные слова курса лежат в дополнительных.</p>
      <div class="row"><a class="btn main" href="#/words">Все слова</a><label class="btn quiet">Загрузить другой список<input type="file" id="pw" accept=".json,application/json" class="fi"></label>${PACK !== BASE ? '<button class="btn quiet" id="pd">Вернуть исходный список</button>' : ''}</div><p id="m1" aria-live="polite"></p></div>
    <div class="card stack"><h2>Аудио</h2><p>Записи играют с сайта издательства, нужен интернет.</p>
      <div>${LIVE.map(t => `<div class="word"><div><a href="#/audio/b${t.b}"><b>${t.t}</b></a><span class="muted small">модуль ${t.b} учебника · ${Math.floor(t.d / 60)}:${String(Math.round(t.d % 60)).padStart(2, '0')}</span></div></div>`).join('')}</div>
      <p class="muted small">Можно добавить свои записи. Они останутся только в этом браузере.</p><div class="row"><label class="btn quiet">Добавить аудио<input type="file" id="pa" accept="audio/*" multiple class="fi"></label></div><p id="m2" aria-live="polite"></p>
      ${S.tracks.length ? `<div>${S.tracks.map((t, i) => `<div class="word"><div><a href="#/audio/${i}"><b>${esc(t.t)}</b></a><span class="muted small">${esc(t.n)}</span></div><button class="ic" data-rm="${i}" aria-label="Удалить запись ${esc(t.t)}">${I.del}</button></div>`).join('')}</div>` : ''}</div></div>`;
  $('#pw').onchange = async e => { try { const p = JSON.parse(await e.target.files[0].text()); if (!packOk(p)) throw 0; localStorage.setItem(PKEY, JSON.stringify(p)); usePack(p); S.prog = {}; F.src = 'main'; F.m = 'all'; F.cat = ''; for (let i = 1; i <= PDAYS; i++) delete S.done['p' + i]; save(); render(); $('#m1').textContent = 'Список загружен.'; } catch { $('#m1').textContent = 'Это не файл набора. Нужен файл .json со словами.'; } };
  const pd = $('#pd'); let sure = false; if (pd) pd.onclick = () => { if (!sure) { sure = true; pd.textContent = 'Точно вернуть?'; return; } localStorage.removeItem(PKEY); usePack(BASE); F.src = 'main'; F.m = 'all'; F.cat = ''; render(); };
  $('#pa').onchange = async e => {
    const fs = [...e.target.files]; $('#m2').textContent = 'Сохраняю…';
    try { for (const f of fs) { const b = await f.arrayBuffer(); await idb('readwrite', s => s.put({ b, type: f.type || 'audio/mpeg' }, f.name)); if (!S.tracks.some(t => t.n === f.name)) S.tracks.push(trackInfo(f.name)); } S.tracks.sort((a, b) => (a.m || 99) - (b.m || 99) || a.n.localeCompare(b.n)); save(); render(); $('#m2').textContent = `Добавлено: ${fs.length}.`; }
    catch { $('#m2').textContent = 'Браузер не дал сохранить файлы. Проверь, что это не приватное окно и на диске есть место.'; }
  };
  $$('[data-rm]').forEach(b => b.onclick = async () => { const [t] = S.tracks.splice(+b.dataset.rm, 1); save(); await idb('readwrite', s => s.delete(t.n)).catch(() => {}); render(); });
};
function packDay(n) {
  const ws = PACK ? PACK.words.filter(w => w.m === n) : []; if (!ws.length) return view.pack();
  const id = 'p' + n, size = 10, rounds = Math.ceil(ws.length / size); let c = isDone(id) ? 0 : Math.min(S.prog[id] || 0, rounds - 1), R = 0, T = 0;
  main.innerHTML = `<div class="narrow stack">${head('План', '#/', `Слова учебника, часть ${n}`)}<p class="muted small" id="rn"></p><div id="run"></div></div>`; const el = $('#run');
  const round = () => {
    if (c >= rounds) { delete S.prog[id]; finishStep(id, R, T); const x = nextStep(); $('#rn').textContent = ''; el.innerHTML = result(R, T, x ? stepHref(x) : '#/', x ? `Дальше: ${stepName(x)}` : 'К плану'); $('[data-act=again]', el).onclick = () => packDay(n); return; }
    S.prog[id] = c; save(); $('#rn').textContent = `Подход ${c + 1} из ${rounds}. Можно остановиться, место запомнится.`;
    const part = ws.slice(c * size, c * size + size), mix = shuffle(part);
    cards(el, part, () => quiz(el, [...mix.slice(0, 3).map(w => wordChoice(w, ws)), ...mix.slice(3).map(w => testItem(w, ws))], (r, t) => { R += r; T += t; c++; round(); }, { mark: (i, ok, again) => { if (!again && !ok) { srsMark('w:' + i.w.en, false); save(); } } }));
  };
  round();
}

/* занятие по своей записи */
let audio = null, audioUrl = '';
function stopAudio() { if (audio) { audio.pause(); audio.src = ''; audio = null; } if (audioUrl) { URL.revokeObjectURL(audioUrl); audioUrl = ''; } }
// режем запись на фразы по паузам
async function phrases(buf) {
  const C = window.OfflineAudioContext || window.webkitOfflineAudioContext, a = await new C(1, 1, 22050).decodeAudioData(buf.slice(0)), d = a.getChannelData(0), hop = Math.floor(a.sampleRate * 0.02), v = [];
  for (let i = 0; i + hop <= d.length; i += hop) { let s = 0; for (let j = i; j < i + hop; j++) s += d[j] * d[j]; v.push(Math.sqrt(s / hop)); }
  const loud = [...v].sort((x, y) => x - y)[Math.floor(v.length * 0.8)] || 0, th = Math.max(0.002, loud * 0.12), out = []; let from = -1, quiet = 0;
  v.forEach((x, i) => { if (x > th) { if (from < 0) from = i; quiet = 0; } else if (from >= 0 && ++quiet >= 18) { out.push([from, i - quiet + 1]); from = -1; } }); if (from >= 0) out.push([from, v.length]);
  const seg = []; out.forEach(([x, y]) => { const p = seg.at(-1); if (p && (p[1] - p[0] < 60 || (y - x < 30 && x - p[1] < 50))) p[1] = y; else seg.push([x, y]); });
  return seg.map(([x, y]) => [Math.max(0, x * 0.02 - 0.12), Math.min(a.duration, y * 0.02 + 0.15)]);
}
view.audio = i => { const t = i?.[0] === 'b' ? LIVE.find(x => x.b === +i.slice(1)) : S.tracks[+i]; if (!t) return view.pack(); main.innerHTML = `<div class="narrow stack">${head('Слова и аудио из учебника', '#/pack', esc(t.t))}<div id="run"></div></div>`; audioLesson($('#run'), t, t.m ? () => { finishStep(sid(t.m, 'audio')); location.hash = '#/pack'; } : null, t.m); };
async function audioLesson(el, t, fin, m) {
  const rec = t?.url ? t : t && await idb('readonly', s => s.get(t.n)).catch(() => null); if (!el.isConnected) return;
  if (!rec) { el.innerHTML = '<div class="card stack"><p>Записи нет в этом браузере. Добавь файл ещё раз.</p><a class="btn main" href="#/pack">К аудио</a></div>'; return; }
  const key = 'a:' + t.n, d = S.draft[key] && typeof S.draft[key] === 'object' ? S.draft[key] : (S.draft[key] = { n: ['', '', ''], w: [], p: {}, s: [] }), QS = ['Кто говорит или пишет и кому?', 'О чём текст? Одно предложение.', 'Какие две-три детали ты запомнил?'];
  stopAudio(); if (!t.url) audioUrl = URL.createObjectURL(new Blob([rec.b], { type: rec.type })); audio = new Audio(t.url || audioUrl); audio.preload = 'auto'; const A = audio; A.playbackRate = S.rate; let stopAt = null, seg = [], cur = 0;
  el.innerHTML = `<div class="stack"><div class="card coal stack player"><div class="row between"><button class="btn light" id="ap">Слушать</button><div class="row"><button class="btn sm" id="ab">−5 с</button><button class="btn sm" id="af">+5 с</button><button class="btn sm" id="ar">${S.rate}×</button></div></div><input type="range" id="as" min="0" max="1000" value="0" aria-label="Позиция записи"><p class="small muted" id="at">0:00</p></div>
    <section class="card stack"><h2>1. Пойми главное</h2><p class="muted">Послушай целиком, не останавливая. Потом ответь на английском, коротко.</p>${QS.map((q, i) => `<label class="stack"><span>${q}</span><input class="inp" data-n="${i}" lang="en" value="${esc(d.n[i] || '')}"></label>`).join('')}</section>
    <section class="card stack"><h2>2. Поймай слова</h2><p class="muted">Послушай ещё раз и впиши слова, которые услышал. Покажу перевод и отмечу слова из учебника.</p><form class="row" id="wf"><input class="inp" id="wi" style="flex:1;width:auto" lang="en" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Услышанное слово" placeholder="Слово на английском"><button class="btn main">Добавить</button></form><div id="wl"></div></section>
    <section class="card stack"><h2>3. Диктант по фразам</h2><p class="muted">Запись разрезана по паузам. Слушай фразу сколько нужно, пиши, а потом сверь с текстом в учебнике.${t.url ? ` Он есть и на <a href="${AUDIO}MainMenu.html" target="_blank" rel="noopener">сайте издательства</a>: Student’s Book, Module ${t.b}, ${t.b}b, Writing.` : ''}</p><div id="dc"><p class="muted">Делю запись на фразы…</p></div></section>
    <section class="card stack"><h2>4. Повтори вслух</h2><p class="muted">Послушай фразу и сразу повтори за диктором с той же скоростью и интонацией.</p><div id="sh"></div></section>
    ${m ? `<section class="card stack"><h2>5. Напиши своё</h2><p class="muted">Возьми из записи две-три фразы и используй их в письме этого модуля.</p><a class="btn" href="#/m/${m}/writing">Открыть письмо</a></section>` : ''}${fin ? '<div class="row"><button class="btn main" id="fin">Занятие закончено</button></div>' : ''}</div>`;
  const f = x => `${x / 60 | 0}:${String(Math.floor(x % 60)).padStart(2, '0')}`, ui = () => { const D2 = A.duration || 0; $('#as').value = D2 ? A.currentTime / D2 * 1000 : 0; $('#at').textContent = `${f(A.currentTime)} из ${f(D2)}`; $('#ap').textContent = A.paused ? 'Слушать' : 'Пауза'; };
  A.ontimeupdate = () => { if (stopAt != null && A.currentTime >= stopAt) { A.pause(); stopAt = null; } if (el.isConnected) ui(); }; A.onplay = A.onpause = A.onloadedmetadata = () => el.isConnected && ui();
  A.onerror = () => { if (el.isConnected && audio === A) $('#at').textContent = t.url ? 'Запись не загрузилась. Проверь интернет и открой занятие ещё раз.' : 'Браузер не смог открыть этот файл. Нужен MP3 или M4A.'; };
  const playSeg = n => { hush(); A.currentTime = seg[n][0]; stopAt = seg[n][1]; A.play().catch(() => {}); };
  $('#ap').onclick = () => { stopAt = null; A.paused ? A.play().catch(() => {}) : A.pause(); }; $('#ab').onclick = () => { A.currentTime = Math.max(0, A.currentTime - 5); }; $('#af').onclick = () => { A.currentTime = Math.min(A.duration || 0, A.currentTime + 5); };
  $('#ar').onclick = () => { const r = [0.7, 0.8, 0.9, 1]; S.rate = r[(r.indexOf(S.rate) + 1) % r.length]; A.playbackRate = S.rate; $('#ar').textContent = S.rate + '×'; save(); }; $('#as').oninput = e => { stopAt = null; A.currentTime = e.target.value / 1000 * (A.duration || 0); };
  $$('[data-n]', el).forEach(i => i.oninput = () => { d.n[+i.dataset.n] = i.value; save(); });
  const wl = () => { $('#wl').innerHTML = d.w.map((w, i) => { const g = look(w), p = PV.get(w) || (g && PV.get(g.head)); return `<div class="word"><div><b>${esc(w)}</b><span class="muted">${g ? esc(g.ru) : 'нет в словаре, проверь написание'}${p ? ' · есть в списке учебника' : ''}</span></div>${p || (g && BY.has(g.head)) ? `<button class="ic ${S.srs['w:' + (p ? p.en : g.head)] ? 'on' : ''}" data-add="${esc(p ? p.en : g.head)}" aria-label="Добавить в повторение">${S.srs['w:' + (p ? p.en : g.head)] ? I.ok : I.add}</button>` : ''}<button class="ic" data-dw="${i}" aria-label="Убрать ${esc(w)}">${I.del}</button></div>`; }).join(''); $$('[data-dw]', el).forEach(b => b.onclick = () => { d.w.splice(+b.dataset.dw, 1); save(); wl(); }); }; wl();
  $('#wf').onsubmit = e => { e.preventDefault(); const w = $('#wi').value.trim().toLowerCase(); if (w && !d.w.includes(w)) { d.w.push(w); save(); wl(); } $('#wi').value = ''; $('#wi').focus(); };
  const fb = $('#fin'); if (fb) fb.onclick = fin;
  if (t.seg) seg = t.seg; else try { seg = await phrases(rec.b); } catch { seg = []; } if (!el.isConnected) return;
  if (!seg.length) { $('#dc').innerHTML = $('#sh').innerHTML = '<p>Не получилось разделить запись. Используй кнопки «−5 с» и «+5 с» вверху.</p>'; return; }
  const dc = () => { $('#dc').innerHTML = `<div class="stack"><div class="row between small muted"><span>Фраза ${cur + 1} из ${seg.length}</span><span>${(seg[cur][1] - seg[cur][0]).toFixed(1)} с</span></div>${bar(Object.values(d.p).filter(Boolean).length / seg.length * 100)}<button class="btn main" id="dp">Слушать фразу</button><input class="inp" id="di" lang="en" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Диктант, фраза ${cur + 1}" placeholder="Что ты услышал?" value="${esc(d.p[cur] || '')}"><div class="row between"><button class="btn" id="dl" ${cur ? '' : 'disabled'}>Назад</button><button class="btn" id="dn" ${cur < seg.length - 1 ? '' : 'disabled'}>Следующая фраза</button></div>${Object.values(d.p).some(Boolean) ? `<details class="card"><summary>Весь мой диктант</summary><div><p>${seg.map((_, i) => esc(d.p[i] || '…')).join(' ')}</p></div></details>` : ''}</div>`;
    $('#dp').onclick = () => playSeg(cur); $('#di').oninput = e => { d.p[cur] = e.target.value; save(); }; const go = n => { cur = n; dc(); playSeg(cur); $('#di').focus({ preventScroll: true }); }; $('#dl').onclick = () => go(cur - 1); $('#dn').onclick = () => go(cur + 1); $('#di').onkeydown = e => { if (e.key === 'Enter') cur < seg.length - 1 ? go(cur + 1) : dc(); }; };
  const sh = () => { $('#sh').innerHTML = `<div class="chips">${seg.map((_, i) => `<button class="chip ${d.s.includes(i) ? 'done' : ''}" data-s="${i}" aria-label="Фраза ${i + 1}">${i + 1}</button>`).join('')}</div>`; $$('[data-s]', el).forEach(b => b.onclick = () => { const i = +b.dataset.s; playSeg(i); if (!d.s.includes(i)) { d.s.push(i); save(); } b.classList.add('done'); }); };
  dc(); sh();
}

/* настройки */
view.settings = () => {
  main.innerHTML = `<div class="narrow stack"><h1>Настройки</h1><div class="card stack"><h2>Тема</h2><div class="chips">${[['', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']].map(([k, t]) => `<button class="chip" data-th="${k}" aria-pressed="${(S.theme || '') === k}">${t}</button>`).join('')}</div></div>
    <div class="card stack"><h2>Прогресс</h2><p class="muted">Прогресс хранится только в этом браузере. Чтобы перенести его на другое устройство, сохрани файл и загрузи его там.</p><div class="row"><button class="btn" id="ex">Сохранить файл</button><label class="btn">Загрузить файл<input type="file" id="im" accept="application/json" style="position:absolute;opacity:0;width:1px;height:1px"></label><button class="btn quiet" id="rs">Сбросить прогресс</button></div><p id="msg" aria-live="polite"></p></div>
    <div class="card stack"><h2>О тренажёре</h2><p>Порядок тем совпадает с открытой программой курса Key Links B1 издательства MM Publications. Тексты, задания, эссе и экзамены написаны специально для Decada: страниц, упражнений и тестов учебника здесь нет. Главный список слов составлен по словарю учебника, переводы, примеры и категории к нему свои. Аудиозаписи играют с сайта издательства, копий у Decada нет. С издательством проект не связан.</p></div></div>`;
  $$('[data-th]').forEach(b => b.onclick = () => { S.theme = b.dataset.th; S.theme ? document.documentElement.dataset.theme = S.theme : delete document.documentElement.dataset.theme; save(); render(); });
  $('#ex').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = 'decada-progress.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  $('#im').onchange = async e => { try { const d = JSON.parse(await e.target.files[0].text()); if (!d || typeof d.done !== 'object' || typeof d.srs !== 'object' || !Array.isArray(d.my)) throw 0; S = { ...blank(), ...d }; save(); $('#msg').textContent = 'Прогресс загружен.'; } catch { $('#msg').textContent = 'Это не файл прогресса Decada. Выбери decada-progress.json.'; } };
  let sure = false; $('#rs').onclick = e => { if (!sure) { sure = true; e.target.textContent = 'Точно сбросить? Вернуть нельзя'; return; } const th = S.theme, tr = S.tracks; S = blank(); S.theme = th; S.tracks = tr; save(); $('#msg').textContent = 'Прогресс сброшен.'; e.target.textContent = 'Сбросить прогресс'; sure = false; };
};

/* ---------- перевод по клику и общие кнопки ---------- */
function showPop(at, text, h) {
  const g = h ? { head: h, ru: BY.get(h).ru } : look(text); if (!g) return;
  const mine = PV.get(g.head), key = 'w:' + (mine ? mine.en : g.head), can = BY.has(g.head) || !!mine, t = h ? at.dataset.t : text;
  pop.innerHTML = `<b>${esc(g.head)}</b>${t.toLowerCase() !== g.head ? ` <span style="opacity:.7">${esc(t)}</span>` : ''}<p>${esc(g.ru)}</p><div class="row"><button class="btn sm" id="ps">${I.say} Послушать</button>${can ? `<button class="btn sm" id="pa" ${S.srs[key] ? 'disabled' : ''}>${S.srs[key] ? 'В повторении' : 'В повторение'}</button>` : ''}</div>`;
  pop.hidden = false; const r = at.getClientRects()[0] || at.getBoundingClientRect(), w = pop.offsetWidth, hh = pop.offsetHeight;
  pop.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + scrollX + 'px';
  pop.style.top = (r.bottom + hh + 90 > innerHeight && r.top > hh + 12 ? r.top - hh - 8 : r.bottom + 8) + scrollY + 'px';
  $('#ps').onclick = () => { hush(); say(t); }; if (can) $('#pa').onclick = e => { srsAdd(key, true); save(); e.target.disabled = true; e.target.textContent = 'В повторении'; };
}
document.addEventListener('click', e => {
  const T = e.target; if (T.closest('#pop')) return; pop.hidden = true;
  const v = T.closest('.v'); if (v) { if (v.classList.contains('ask')) { v.classList.remove('ask'); v.textContent = v.dataset.t; } else showPop(v, v.dataset.t, v.dataset.h); return; }
  if (T.classList.contains('w') && !main.dataset.exam) return showPop(T, T.textContent);
  const tr = T.closest('.tr'); if (tr) { const ru = tr.nextElementSibling; ru.hidden = !ru.hidden; tr.setAttribute('aria-expanded', !ru.hidden); return; }
  const a = T.closest('[data-act]');
  if (a?.dataset.act === 'tr-all') { const on = a.getAttribute('aria-pressed') !== 'true', box = a.closest('details,article,#tx') || a.closest('.card') || main; a.setAttribute('aria-pressed', on); a.textContent = on ? 'Скрыть перевод' : 'Перевести страницу'; $$('.ru[hidden],.tr+.ru', box).forEach(x => { x.hidden = !on; x.previousElementSibling?.setAttribute('aria-expanded', on); }); }
  if (a?.dataset.act === 'rate') { const r = [0.7, 0.8, 0.9, 1]; S.rate = r[(r.indexOf(S.rate) + 1) % r.length]; save(); $$('[data-act=rate]').forEach(b => b.textContent = `Скорость ${S.rate}×`); }
  const s = T.closest('[data-say]'); if (s) { hush(); say(s.dataset.say); }
  const ad = T.closest('[data-add]'); if (ad && !ad.classList.contains('on')) { srsAdd('w:' + ad.dataset.add, true); save(); ad.classList.add('on'); ad.innerHTML = I.ok; ad.setAttribute('aria-label', 'Уже в повторении'); }
  if (T.classList.contains('hid')) T.classList.remove('hid');
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') pop.hidden = true; else keyHandler?.(e); });

/* ---------- маршруты ---------- */
function render() {
  hush(); stopAudio(); clearInterval(tick); keyHandler = null; pop.hidden = true; delete main.dataset.exam;
  const [name = 'home', ...args] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const v = Object.hasOwn(view, name) ? name : 'home'; scrollTo(0, 0); view[v](...args);
  const nav = { m: 'home', day: 'home', pack: 'home', audio: 'home', review: 'home', mistakes: 'home' }[v] || v;
  $$('[data-nav]').forEach(a => a.dataset.nav === nav ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const h = $('h1', main); document.title = (h && v !== 'home' ? h.textContent + ' · ' : '') + 'Decada'; if (v === 'home') document.title = 'Decada · английский B1 за 10 дней';
}
addEventListener('hashchange', () => { render(); main.focus({ preventScroll: true }); });
render();
