import { order, readList, review } from './plan.js';

const $ = (id) => document.getElementById(id), KEY = 'pangat';
const COLOURS = ['#ffd166', '#8fd3f4', '#f7a8b8', '#b5e48c', '#cdb4f6', '#ffb38a', '#9be3cf', '#e2d3b5', '#aebff2', '#e8a0dc'];
const blank = () => ({ guests: [], tables: [], rules: [] });
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const uid = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);

let plan = load(), past = [], held = null, info, seed = 0, busy = false, spot = [];
function load() { try { const p = JSON.parse(localStorage.getItem(KEY)); return valid(p) ? p : blank(); } catch { return blank(); } }
function valid(p) { return !!p && ['guests', 'tables', 'rules'].every((k) => Array.isArray(p[k])) && p.guests.every((g) => g.id && typeof g.name === 'string' && g.party) && p.tables.every((t) => t.id && t.seats > 0 && Number.isFinite(t.x) && Number.isFinite(t.y)); }

/** Every change goes through here, so every change can be undone. */
function change(fn) {
  past.push(JSON.stringify(plan)); if (past.length > 60) past.shift();
  fn(); draw();
}
const table = (id) => plan.tables.find((t) => t.id === id), guest = (id) => plan.guests.find((g) => g.id === id);
const partyOf = (g) => plan.guests.filter((x) => x.party === g.party), at = (id) => order(plan.guests.filter((g) => g.table === id));
const circles = () => [...new Set(plan.guests.map((g) => g.circle))];
const colour = (c) => (c ? COLOURS[circles().filter(Boolean).indexOf(c) % COLOURS.length] : '#dfe6e1');
const called = (p) => (p.length === 1 ? p[0].name : p.length === 2 ? `${p[0].name} and ${p[1].name}` : `${p[0].name} and ${p.length - 1} others`);
function el(tag, props = {}, ...kids) { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids); return e; }

// ---------- drawing

function draw() {
  try { localStorage.setItem(KEY, JSON.stringify(plan)); } catch { toast('This browser is not saving your plan. Use Print or save to keep a copy.'); }
  info = review(plan);
  document.body.classList.toggle('empty', !plan.guests.length && !plan.tables.length); $('start').hidden = !document.body.classList.contains('empty');
  if (held && !guest(held)) held = null;
  $('undo').disabled = !past.length;
  $('arrange').disabled = busy || !plan.guests.length || !plan.tables.length; $('arrange').textContent = busy ? 'Arranging' : seed ? 'Try another way' : 'Arrange for me';
  const n = plan.guests.length, st = $('state');
  st.textContent = !n ? 'No guests yet' : !plan.tables.length ? 'Now add some tables' : info.waiting ? `${info.waiting} of ${n} still need a seat` : info.hard ? `Everyone is seated, ${count(info.hard, 'thing')} to fix` : `All ${count(n, 'guest')} seated`;
  st.append(el('small', { textContent: `${count(n, 'guest')}, ${count(info.seats, 'seat')} at ${count(plan.tables.length, 'table')}` }));
  $('problems').replaceChildren(...info.problems.filter((p) => plan.tables.length).map((p) => el('li', {}, el('button', { textContent: p.text, className: p.soft ? 'soft' : '', onclick: () => show(p) }))));
  list(); rules(); floor(); hold();
}

function list() {
  const q = $('find').value.trim().toLowerCase(), box = $('list'), out = [];
  for (const c of circles()) {
    const all = plan.guests.filter((g) => g.circle === c), some = all.filter((g) => !q || g.name.toLowerCase().includes(q)); if (!some.length) continue;
    const dot = el('i', { className: 'dot' }); dot.style.background = colour(c);
    out.push(el('h3', {}, dot, c || 'No circle', el('span', { textContent: all.length })));
    for (const p of new Set(some.map((g) => g.party))) out.push(el('div', { className: 'party' }, ...some.filter((g) => g.party === p).map((g) => {
      const b = el('button', { className: `g${g.table ? '' : ' wait'}${held && guest(held).party === g.party ? ' on' : ''}` }, el('span', { textContent: g.name }), el('em', { textContent: g.table ? table(g.table)?.name + (g.lock ? ', kept' : '') : 'No seat' }));
      b.dataset.g = g.id; return b;
    })));
  }
  if (!out.length) out.push(el('p', { className: 'none', textContent: plan.guests.length ? 'No guest has that name.' : 'Add your guests and they will be listed here by circle.' }));
  const y = $('guests').scrollTop; box.replaceChildren(...out); $('guests').scrollTop = y;
  $('names').replaceChildren(...plan.guests.map((g) => el('option', { value: g.name }))); $('circles').replaceChildren(...circles().filter(Boolean).map((c) => el('option', { value: c })));
}

function rules() {
  const l = plan.rules.filter((r) => guest(r.a) && guest(r.b));
  $('rule-list').replaceChildren(...(l.length ? l.map((r) => el('li', {}, el('span', { textContent: `${guest(r.a).name} ${r.type === 'apart' ? 'apart from' : 'with'} ${guest(r.b).name}` }), el('button', { className: 'plain', textContent: 'Remove', onclick: () => change(() => (plan.rules = plan.rules.filter((x) => x !== r))) }))) : [el('li', { className: 'none', textContent: 'People on one line of your list already sit together. Add rules here for anyone else.' })]));
  $('tab-rules').textContent = l.length ? `Rules (${l.length})` : 'Rules';
}

const S = 'http://www.w3.org/2000/svg';
function sv(tag, a = {}, ...kids) { const e = document.createElementNS(S, tag); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; }
/** Chairs around a table, and the space the whole thing takes up. */
function shape(t, n = t.seats) {
  const k = Math.max(n, t.seats), chairs = [];
  if (t.shape === 'long') {
    const side = Math.ceil(k / 2), w = Math.max(110, side * 38 + 12), h = 62;
    for (let i = 0; i < k; i++) { const top = i < side, m = top ? side : k - side, j = top ? i : i - side; chairs.push([(top ? j - (m - 1) / 2 : (m - 1) / 2 - j) * 38, (top ? -1 : 1) * (h / 2 + 22)]); }
    return { w, h, chairs, rx: w / 2 + 10, ry: h / 2 + 44 };
  }
  const r = Math.max(44, (k * 38) / (2 * Math.PI) - 20);
  for (let i = 0; i < k; i++) { const a = (i / k) * 2 * Math.PI - Math.PI / 2; chairs.push([Math.cos(a) * (r + 22), Math.sin(a) * (r + 22)]); }
  return { r, chairs, rx: r + 42, ry: r + 42 };
}
const initials = (s) => { const w = s.replace(/['’]s guest\b.*/, ' +').split(/\s+/).filter(Boolean); return ((w[0]?.[0] ?? '') + (w.length > 1 ? w.at(-1)[0] : '')).toUpperCase(); };

function floor() {
  const svg = $('plan'), bad = new Set(info.problems.filter((p) => !p.soft).flatMap((p) => p.tables)), wrong = new Set(info.problems.filter((p) => !p.soft && p.kind !== 'big').flatMap((p) => p.guests)), focus = document.activeElement?.matches?.(':focus-visible') && document.activeElement.dataset.t;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const all = plan.tables.map((t) => {
    const people = at(t.id), s = shape(t, people.length), g = sv('g', { class: `t${bad.has(t.id) ? ' bad' : ''}`, transform: `translate(${t.x} ${t.y})`, 'data-t': t.id, tabindex: 0, role: 'button', 'aria-label': `${t.name}, ${people.length} of ${t.seats} seats taken. ${people.map((p) => p.name).join(', ')}` });
    x0 = Math.min(x0, t.x - s.rx); x1 = Math.max(x1, t.x + s.rx); y0 = Math.min(y0, t.y - s.ry); y1 = Math.max(y1, t.y + s.ry);
    g.append(sv('ellipse', { rx: s.rx, ry: s.ry, fill: 'transparent' }), t.shape === 'long' ? sv('rect', { class: 'top', x: -s.w / 2, y: -s.h / 2, width: s.w, height: s.h, rx: 14 }) : sv('circle', { class: 'top', r: s.r }));
    s.chairs.forEach(([x, y], i) => {
      const p = people[i]; if (!p) { g.append(sv('circle', { class: 'seat', cx: x, cy: y, r: 15 })); return; }
      const on = spot.includes(p.id) || (held && guest(held).party === p.party);
      const c = sv('g', { class: `who${on ? ' on' : ''}${wrong.has(p.id) ? ' wrong' : ''}`, 'data-g': p.id, transform: `translate(${x} ${y})` }, sv('title', {}, `${p.name}${p.circle ? `, ${p.circle}` : ''}${p.meal ? `, ${p.meal}` : ''}`), sv('circle', { r: 17, fill: colour(p.circle) }), sv('text', { y: 5, 'font-size': 14 }, initials(p.name)));
      g.append(c);
    });
    const room = (s.r ?? s.w / 2) * 2 - 22, size = Math.min(20, room / (t.name.length * 0.56));
    g.append(sv('text', { class: 'lab', y: 0, 'font-size': size }, t.name), sv('text', { class: 'lab n', y: 19, 'font-size': 15 }, `${people.length} of ${t.seats}`));
    return g;
  });
  if (all.length) svg.setAttribute('viewBox', `${x0 - 14} ${y0 - 14} ${Math.max(420, x1 - x0 + 28)} ${Math.max(320, y1 - y0 + 28)}`);
  svg.replaceChildren(...all);
  if (focus) svg.querySelector(`[data-t="${CSS.escape(focus)}"]`)?.focus();
}

/** Lines tables up in rows that suit the shape of the window. */
function tidy() {
  const list = plan.tables; if (!list.length) return;
  const box = $('floor').getBoundingClientRect(), aspect = Math.min(2.4, Math.max(0.7, (box.width || 1000) / (box.height || 700)));
  const w = Math.max(...list.map((t) => shape(t).rx)) * 2 + 18, h = Math.max(...list.map((t) => shape(t).ry)) * 2 + 18, cols = Math.max(1, Math.min(list.length, Math.round(Math.sqrt((list.length * aspect * h) / w))));
  list.forEach((t, i) => { t.x = (i % cols) * w; t.y = Math.floor(i / cols) * h; });
}

// ---------- moving people

function hold() {
  document.body.classList.toggle('holding', !!held); $('holding').hidden = !held;
  if (held) $('holding').firstElementChild.textContent = `Choose a table for ${called(partyOf(guest(held)))}`;
}
function seat(g, id) {
  const p = partyOf(g); if (p.every((x) => x.table === id)) return;
  change(() => { held = null; spot = []; for (const x of p) { x.table = id; if (!id) x.lock = false; } });
  const t = table(id); toast(t ? `${called(p)} moved to ${t.name}` : `${called(p)} ${p.length === 1 ? 'has' : 'have'} no seat now`);
}
function show(p) { spot = p.guests; held = null; draw(); if (p.kind === 'seats' || p.kind === 'big') openTables(); else if (p.kind === 'over') openTable(p.tables[0]); else if (p.kind === 'clash') tab('rules'); }

let drag = null;
document.addEventListener('pointerdown', (e) => {
  if (e.button || !e.target.closest) return;
  const who = e.target.closest('[data-g]'), t = e.target.closest('[data-t]');
  if (who || t) drag = { who: who?.dataset.g, t: t?.dataset.t, x: e.clientX, y: e.clientY, on: false, touch: e.pointerType === 'touch', id: e.pointerId };
});
document.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.on) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    if (drag.touch && (drag.who || innerWidth <= 820)) { drag = null; return; } // a finger scrolls; tapping moves people instead
    drag.on = true; document.body.style.cursor = 'grabbing'; getSelection()?.removeAllRanges();
    if (drag.who) document.body.append(el('div', { id: 'ghost', textContent: called(partyOf(guest(drag.who))) }));
    else { const t = table(drag.t), m = $('plan').getScreenCTM(); drag.k = m.a; drag.from = [t.x, t.y]; drag.g = $('plan').querySelector(`[data-t="${CSS.escape(drag.t)}"]`); }
  }
  e.preventDefault();
  if (drag.who) {
    $('ghost').style.left = e.clientX + 'px'; $('ghost').style.top = e.clientY + 'px';
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-t]'); document.querySelector('.aim')?.classList.remove('aim'); over?.classList.add('aim');
  } else { drag.to = [drag.from[0] + (e.clientX - drag.x) / drag.k, drag.from[1] + (e.clientY - drag.y) / drag.k]; drag.g.setAttribute('transform', `translate(${drag.to})`); }
});
function drop(e) {
  if (!drag) return; const d = drag; drag = null; document.body.style.cursor = ''; $('ghost')?.remove(); document.querySelector('.aim')?.classList.remove('aim');
  if (!d.on) return;
  const swallow = (c) => { c.stopPropagation(); c.preventDefault(); }; // the click that ends a drag is not a click
  addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => removeEventListener('click', swallow, { capture: true }), 0);
  if (e.type === 'pointercancel') return draw();
  if (d.who) { const under = document.elementFromPoint(e.clientX, e.clientY), t = under?.closest('[data-t]'); if (t) seat(guest(d.who), t.dataset.t); else if (under?.closest('#side') && guest(d.who).table) seat(guest(d.who), null); }
  else if (d.to) change(() => { [table(d.t).x, table(d.t).y] = d.to; });
}
document.addEventListener('pointerup', drop); document.addEventListener('pointercancel', drop);

document.addEventListener('click', (e) => {
  const who = e.target.closest?.('[data-g]'), t = e.target.closest?.('[data-t]');
  if (held && t) return seat(guest(held), t.dataset.t);
  if (who) return openGuest(who.dataset.g);
  if (t) openTable(t.dataset.t);
});
document.addEventListener('keydown', (e) => {
  const typing = e.target.matches?.('input, textarea, select');
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !typing && !document.querySelector('dialog[open]')) { e.preventDefault(); undo(); }
  if (e.key === 'Escape' && held) { held = null; draw(); }
  const t = e.target.dataset?.t; if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); held ? seat(guest(held), t) : openTable(t); }
});
function undo() { if (!past.length || busy) return; plan = JSON.parse(past.pop()); spot = []; held = null; draw(); }

// ---------- arranging

function arrange() {
  busy = true; seed++; held = null; spot = []; draw();
  const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }), asked = JSON.stringify(plan);
  const done = () => { busy = false; w.terminate(); };
  w.onmessage = ({ data }) => { done(); if (JSON.stringify(plan) !== asked) { draw(); return toast('The plan changed while it was being arranged. Please try again.'); } const m = new Map(data); change(() => { for (const g of plan.guests) g.table = m.get(g.id); }); if (innerWidth <= 820) scrollTo({ top: 0 }); };
  w.onerror = (e) => { console.error(e.message); done(); draw(); toast('Arranging did not work in this browser.'); };
  w.postMessage({ plan, seed });
}

// ---------- dialogs

const openAdd = () => { $('paste').value = ''; $('reading').textContent = ''; $('d-add').returnValue = ''; $('d-add').showModal(); };
function openTables() {
  const need = Math.max(0, plan.guests.length - info.seats); $('t-n').value = need ? Math.ceil(need / 10) : 1; hint(); $('d-tables').returnValue = ''; $('d-tables').showModal();
}
function hint() { const all = info.seats + (+$('t-n').value || 0) * (+$('t-s').value || 0), n = plan.guests.length, spare = all - n; $('t-hint').textContent = !n ? '' : spare < 0 ? `That makes ${all} seats for ${n} guests, ${-spare} too few.` : `That makes ${all} seats for ${n} guests. ${spare ? `${spare} spare.` : 'No spare seats.'}`; }
let editing = null;
function openGuest(id) {
  const g = guest(id), p = partyOf(g); editing = id;
  $('g-title').textContent = g.name; $('g-name').value = g.name; $('g-circle').value = g.circle; $('g-meal').value = g.meal; $('g-lock').checked = g.lock;
  $('g-table').replaceChildren(new Option('No seat yet', ''), ...plan.tables.map((t) => new Option(`${t.name} (${at(t.id).length} of ${t.seats})`, t.id))); $('g-table').value = g.table ?? ''; $('g-lock').disabled = !g.table;
  $('g-party').textContent = p.length > 1 ? `Sits with ${p.filter((x) => x !== g).map((x) => x.name).join(', ')}. They move together.` : ''; $('g-split').hidden = p.length < 2;
  $('d-guest').returnValue = ''; $('d-guest').showModal();
}
function openTable(id) {
  const t = table(id); if (!t) return; editing = id; $('e-name').value = t.name; $('e-seats').value = t.seats; document.querySelector(`[name=eshape][value=${t.shape}]`).checked = true;
  $('e-list').replaceChildren(...at(id).map((g) => el('li', {}, el('span', {}, g.name, el('small', { textContent: g.meal ? `  ${g.meal}` : '' })), el('button', { type: 'button', className: 'plain', textContent: 'Move', onclick: () => { $('d-table').close('no'); held = g.id; spot = []; draw(); } }))));
  $('d-table').returnValue = ''; $('d-table').showModal();
}
const on = (id, fn) => $(id).addEventListener('close', () => $(id).returnValue === 'yes' && fn());
on('d-add', () => { const l = readList($('paste').value, uid); if (l.length) { change(() => plan.guests.push(...l)); toast(`Added ${count(l.length, 'guest')}`); if (!plan.tables.length) openTables(); } });
on('d-tables', () => change(() => {
  const n = Math.min(100, +$('t-n').value), seats = Math.min(60, +$('t-s').value), shape = document.querySelector('[name=shape]:checked').value; let k = plan.tables.length;
  for (let i = 0; i < n; i++) { do k++; while (plan.tables.some((t) => t.name === `Table ${k}`)); plan.tables.push({ id: uid(), name: `Table ${k}`, shape, seats, x: 0, y: 0 }); }
  tidy();
}));
on('d-guest', () => { const g = guest(editing), to = $('g-table').value || null; change(() => { g.name = $('g-name').value.trim() || g.name; g.circle = $('g-circle').value.trim(); g.meal = $('g-meal').value.trim(); const moved = g.table !== to; if (moved) for (const x of partyOf(g)) x.table = to; for (const x of partyOf(g)) x.lock = !!to && $('g-lock').checked; }); });
on('d-table', () => { const t = table(editing); change(() => { t.name = $('e-name').value.trim() || t.name; t.seats = Math.max(1, Math.min(60, Math.round(+$('e-seats').value))); t.shape = document.querySelector('[name=eshape]:checked').value; }); });
$('g-table').onchange = () => { $('g-lock').disabled = !$('g-table').value; };
$('g-del').onclick = () => { $('d-guest').close('no'); const g = guest(editing); change(() => (plan.guests = plan.guests.filter((x) => x !== g))); toast(`Removed ${g.name}`); };
$('g-split').onclick = () => { $('d-guest').close('no'); change(() => (guest(editing).party = uid())); toast(`${guest(editing).name} can now be seated separately`); };
$('e-del').onclick = () => { $('d-table').close('no'); const t = table(editing); change(() => { plan.tables = plan.tables.filter((x) => x !== t); for (const g of plan.guests) if (g.table === t.id) { g.table = null; g.lock = false; } tidy(); }); toast(`Removed ${t.name}`); };
$('paste').oninput = () => { const l = readList($('paste').value, uid); $('reading').textContent = l.length ? `${count(l.length, 'guest')} in ${count(new Set(l.map((g) => g.party)).size, 'party', 'parties')}` : ''; };
$('t-n').oninput = $('t-s').oninput = hint;
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close('no');

$('rule').onsubmit = (e) => {
  e.preventDefault(); const pick = (id) => { const v = $(id).value.trim().toLowerCase(), l = plan.guests.filter((g) => g.name.toLowerCase() === v); return l; };
  const a = pick('r-a'), b = pick('r-b'), type = document.querySelector('[name=type]:checked').value, err = (t) => { $('r-err').textContent = t; };
  for (const [l, id] of [[a, 'r-a'], [b, 'r-b']]) { if (!l.length) return err(`There is no guest called “${$(id).value.trim()}”.`); if (l.length > 1) return err(`There are ${l.length} guests called “${l[0].name}”. Rename one so they can be told apart.`); }
  if (a[0] === b[0]) return err('Choose two different guests.');
  if (plan.rules.some((r) => r.type === type && [r.a, r.b].includes(a[0].id) && [r.a, r.b].includes(b[0].id))) return err('You already have that rule.');
  err(''); change(() => plan.rules.push({ id: uid(), type, a: a[0].id, b: b[0].id })); $('r-a').value = $('r-b').value = ''; $('r-a').focus();
};
function tab(name) { for (const n of ['guests', 'rules']) { $(n).hidden = n !== name; $('tab-' + n).setAttribute('aria-selected', n === name); } }
$('tab-guests').onclick = () => tab('guests'); $('tab-rules').onclick = () => tab('rules');
$('find').oninput = () => { const q = $('find').value.trim().toLowerCase(); spot = q ? plan.guests.filter((g) => g.name.toLowerCase().includes(q)).map((g) => g.id) : []; list(); floor(); };
$('add').onclick = $('s-add').onclick = openAdd; $('add-table').onclick = openTables; $('arrange').onclick = arrange; $('undo').onclick = undo;
$('drop-hold').onclick = () => { held = null; draw(); };

// ---------- out

function save(text, name, type) { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast(`Saved ${name}`); }
const az = (a, b) => a.name.localeCompare(b.name);
function page(kind) {
  const line = (l, r) => el('li', {}, el('span', { textContent: l }), el('span', { textContent: r })), seated = plan.guests.filter((g) => g.table);
  const lists = [...plan.tables.map((t) => [t.name, at(t.id)]), ['No seat yet', plan.guests.filter((g) => !g.table)]].filter(([, l]) => l.length);
  if (kind === 'tables') return [el('h2', { textContent: 'Seating by table' }), el('div', { className: 'lists' }, ...lists.map(([n, l]) => el('section', {}, el('h3', { textContent: `${n} (${l.length})` }), el('ul', {}, ...l.map((g) => line(g.name, g.meal))))))];
  if (kind === 'names') return [el('h2', { textContent: 'Find your seat' }), el('ul', { className: 'az' }, ...[...seated].sort(az).map((g) => line(g.name, table(g.table).name)))];
  return [el('div', { className: 'cards' }, ...plan.tables.flatMap((t) => at(t.id)).map((g) => el('div', { className: 'card' }, el('div', {}, el('b', { textContent: g.name }), el('span', { textContent: [table(g.table).name, g.meal].filter(Boolean).join(', ') })))))];
}
function csv() { const q = (s) => { s = String(s ?? ''); if (/^[=+\-@\t]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }; return '\ufeff' + [['Table', 'Guest', 'Circle', 'Meal or note'], ...plan.tables.flatMap((t) => at(t.id).map((g) => [t.name, g.name, g.circle, g.meal])), ...plan.guests.filter((g) => !g.table).map((g) => ['No seat yet', g.name, g.circle, g.meal])].map((r) => r.map(q).join(',')).join('\r\n') + '\r\n'; }
$('out').onclick = () => { for (const b of document.querySelectorAll('[data-out]')) b.disabled = b.dataset.out === 'open' ? false : ['names', 'cards'].includes(b.dataset.out) ? !plan.guests.some((g) => g.table) : !plan.guests.length && !plan.tables.length; $('d-out').showModal(); };
for (const b of document.querySelectorAll('[data-out]')) b.onclick = () => {
  const k = b.dataset.out; $('d-out').close();
  if (k === 'csv') save(csv(), 'seating.csv', 'text/csv'); else if (k === 'file') save(JSON.stringify(plan), 'seating plan.json', 'application/json');
  else if (k === 'open') $('file').click(); else if (k === 'clear') { change(() => { plan = blank(); }); seed = 0; draw(); toast('Cleared. Undo brings it back.'); }
  else { $('print').replaceChildren(...page(k)); print(); }
};
$('file').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const p = JSON.parse(await f.text()); if (!valid(p)) throw 0; change(() => { plan = p; }); toast('Opened'); } catch { toast('That file is not a Pangat plan.'); } };
let timer; function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(timer); timer = setTimeout(() => $('toast').classList.remove('on'), 3500); }

$('s-demo').onclick = async () => {
  const g = readList(await (await fetch('example.txt')).text(), uid), id = (n) => g.find((x) => x.name === n).id;
  change(() => {
    plan = { guests: g, tables: [], rules: [['apart', 'Uncle Mohan', 'Uncle Suresh'], ['apart', 'Neil', 'Farah'], ['apart', 'Aunt Pushpa', 'Dadi'], ['together', 'Dadi', 'Nani'], ['together', 'Mr Fernandes', 'Mrs Rao']].map(([type, a, b]) => ({ id: uid(), type, a: id(a), b: id(b) })) };
    for (let i = 0; i < 7; i++) plan.tables.push({ id: uid(), name: i ? `Table ${i}` : 'Long table', shape: i ? 'round' : 'long', seats: i ? 8 : 12, x: 0, y: 0 });
  });
  change(tidy); arrange();
};
draw();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
