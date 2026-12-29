/**
 * The seating itself: reading a guest list, arranging it, and saying what is wrong with it.
 *
 * guest: { id, name, party, circle, meal, table, lock }   party: people who always sit together
 * table: { id, name, shape: 'round' | 'long', seats, x, y }
 * rule:  { id, type: 'together' | 'apart', a, b }          a and b are guest ids
 */

const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

// ---------- reading a list

/**
 * One line is one party. "Ravi, Meera & Kabir" are three people who sit together, "+2" adds two
 * unnamed guests, and a line ending in a colon names the circle for the lines after it. Rows pasted
 * from a spreadsheet (with tabs) are read as columns.
 */
export function readList(text, newId = () => crypto.randomUUID()) {
  const guests = [], lines = text.split(/\r?\n/).map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim());
  let circle = '', cols = null;
  const table = lines.some((l) => l.includes('\t'));
  for (const [i, line] of lines.entries()) {
    let names = line, meal = '', group = circle, key = '';
    if (table) {
      const cells = line.split('\t').map((c) => c.trim());
      if (i === 0 && cells.some((c) => /^(full )?names?$|^guests?$|^guest name$/i.test(c))) {
        const at = (re) => cells.findIndex((c) => re.test(c));
        cols = { name: at(/^(full )?names?$|^guests?$|^guest name$/i), circle: at(/circle|group|side|category|relation/i), meal: at(/meal|food|diet|menu/i), party: at(/party|household|family|invitation/i) };
        continue;
      }
      const c = cols ?? { name: 0, circle: 1, meal: 2, party: 3 }, get = (k) => (c[k] >= 0 ? cells[c[k]] ?? '' : '');
      names = get('name'); group = get('circle'); meal = get('meal'); key = get('party');
      if (!names) continue;
    } else if (/:\s*$/.test(line)) { circle = line.replace(/:\s*$/, '').trim(); continue; }
    names = names.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '');
    let extra = 0;
    names = names.replace(/\+\s*(\d{1,2})\b/g, (_, n) => { extra += +n; return ''; });
    const people = names.split(/\s*[,;&+]\s*|\s+and\s+/i).map((s) => s.trim()).filter(Boolean);
    const lead = people[0] ?? 'Guest';
    for (let k = 1; k <= extra; k++) people.push(`${lead}'s guest${extra > 1 ? ` ${k}` : ''}`);
    const mate = key && guests.find((g) => g.key === key), party = mate ? mate.party : newId();
    for (const name of people) guests.push({ id: newId(), name, party, circle: group, meal, table: null, lock: false, key });
  }
  return guests.map(({ key, ...g }) => g);
}

// ---------- groups that cannot be split

/** Parties, joined up wherever a "together" rule links them. */
export function unitsOf({ guests, rules }) {
  const up = new Map(), find = (x) => { while (up.get(x) !== x) x = up.get(x); return x; };
  const by = new Map(guests.map((g) => [g.id, g]));
  for (const g of guests) up.set(g.party, g.party);
  for (const r of rules) if (r.type === 'together' && by.has(r.a) && by.has(r.b)) up.set(find(by.get(r.a).party), find(by.get(r.b).party));
  const units = new Map();
  for (const g of guests) { const k = find(g.party); if (!units.has(k)) units.set(k, []); units.get(k).push(g); }
  return [...units.values()];
}

// ---------- what is wrong

/** Everything a host would want to know, most serious first. Each has a sentence and the guests or tables involved. */
export function review(plan) {
  const { guests, tables, rules } = plan, out = [], by = new Map(guests.map((g) => [g.id, g])), tab = new Map(tables.map((t) => [t.id, t]));
  const units = unitsOf(plan), unitOf = new Map(units.flatMap((u) => u.map((g) => [g.id, u])));
  const biggest = Math.max(0, ...tables.map((t) => t.seats)), seats = tables.reduce((s, t) => s + t.seats, 0);
  const lead = (u) => (u.length === 1 ? u[0].name : `${u[0].name} and ${count(u.length - 1, 'other')}`);

  for (const t of tables) { const n = guests.filter((g) => g.table === t.id).length; if (n > t.seats) out.push({ kind: 'over', text: `${t.name} has ${count(n, 'guest')} but only ${count(t.seats, 'seat')}.`, tables: [t.id], guests: [] }); }
  for (const r of rules) {
    const a = by.get(r.a), b = by.get(r.b);
    if (!a || !b || r.type !== 'apart') continue;
    if (unitOf.get(a.id) === unitOf.get(b.id)) out.push({ kind: 'clash', text: `${a.name} and ${b.name} are set to sit together and apart. Remove one of the two.`, guests: [a.id, b.id], tables: [] });
    else if (a.table && a.table === b.table) out.push({ kind: 'apart', text: `${a.name} and ${b.name} should be apart but are both at ${tab.get(a.table)?.name}.`, guests: [a.id, b.id], tables: [a.table] });
  }
  for (const u of units) {
    if (u.length > biggest && tables.length) out.push({ kind: 'big', text: `${lead(u)} need ${u.length} seats at one table, and the largest table has ${biggest}.`, guests: u.map((g) => g.id), tables: [] });
    else if (new Set(u.filter((g) => g.table).map((g) => g.table)).size > 1) out.push({ kind: 'split', text: `${lead(u)} should be at one table but are split up.`, guests: u.map((g) => g.id), tables: [] });
  }
  const waiting = guests.filter((g) => !g.table);
  if (waiting.length && seats < guests.length) out.push({ kind: 'seats', text: `There are ${count(seats, 'seat')} for ${count(guests.length, 'guest')}. Add ${count(guests.length - seats, 'more seat')}.`, guests: [], tables: [] });
  // Not a mistake, but worth a look: someone at a table with nobody they know.
  const alone = [];
  for (const u of units) {
    const { table, circle } = u[0];
    if (!table || !circle || u.length > 1 || guests.filter((g) => g.circle === circle).length < 2) continue;
    if (!guests.some((g) => g !== u[0] && g.table === table && g.circle === circle)) alone.push(u[0]);
  }
  for (const g of alone) out.push({ kind: 'alone', soft: true, text: `${g.name} is the only one from “${g.circle}” at ${tab.get(g.table)?.name}.`, guests: [g.id], tables: [g.table] });
  return { problems: out, hard: out.filter((p) => !p.soft).length, waiting: waiting.length, seats, seated: guests.length - waiting.length };
}

// ---------- arranging

export const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const APART = 2500, LEFT_OUT = 1000, CIRCLE = 30, STRANGER = 14, SPARSE = 4;

/**
 * Simulated annealing over whole units. Tables are never over-filled; a guest who does not fit waits
 * in an extra "table" that is very expensive to use. Returns a Map of guest id to table id or null.
 */
export function arrange(plan, { seed = 1, steps } = {}) {
  const rnd = random(seed), { tables, guests, rules } = plan;
  const units = unitsOf(plan), n = units.length, T = tables.length, OUT = T;
  const size = units.map((u) => u.length), cap = [...tables.map((t) => t.seats), Infinity];
  const names = [...new Set(guests.map((g) => g.circle).filter(Boolean))], total = names.map((c) => guests.filter((g) => g.circle === c).length);
  const circles = units.map((u) => { const m = new Map(); for (const g of u) if (g.circle) m.set(names.indexOf(g.circle), (m.get(names.indexOf(g.circle)) ?? 0) + 1); return [...m]; });
  const index = new Map(units.flatMap((u, i) => u.map((g) => [g.id, i]))), foes = units.map(() => new Set());
  for (const r of rules) if (r.type === 'apart' && index.has(r.a) && index.has(r.b)) { const a = index.get(r.a), b = index.get(r.b); if (a !== b) { foes[a].add(b); foes[b].add(a); } }
  const at = new Int32Array(n).fill(OUT), members = Array.from({ length: T + 1 }, () => []), used = new Array(T + 1).fill(0), fixed = new Uint8Array(n);
  const tableAt = new Map(tables.map((t, i) => [t.id, i]));
  const put = (u, t) => { at[u] = t; members[t].push(u); used[t] += size[u]; };
  units.forEach((u, i) => { const l = u.find((g) => g.lock && tableAt.has(g.table)); if (l) { fixed[i] = 1; put(i, tableAt.get(l.table)); } });

  const have = new Int32Array(names.length);
  const cost = (t) => {
    const list = members[t]; let c = 0;
    if (t === OUT) { for (const u of list) c += LEFT_OUT * size[u]; return c; }
    for (const u of list) for (const [k, m] of circles[u]) have[k] += m;
    for (const u of list) {
      for (const f of foes[u]) if (at[f] === t) c += APART / 2;
      for (const [k, m] of circles[u]) if (have[k] === m && total[k] > m) c += STRANGER * m;
    }
    for (const u of list) for (const [k] of circles[u]) if (have[k]) { c -= (CIRCLE * have[k] * have[k]) / Math.min(total[k], cap[t]) / 2; have[k] = 0; }
    const empty = 1 - used[t] / cap[t];
    if (used[t]) c += SPARSE * empty * empty * cap[t];
    return c;
  };
  const shift = (u, t) => { const from = at[u], l = members[from]; l[l.indexOf(u)] = l.at(-1); l.pop(); used[from] -= size[u]; put(u, t); };

  // Start with the biggest groups, each at the best table with room.
  const free = [...units.keys()].filter((i) => !fixed[i]);
  for (const u of free) put(u, OUT);
  for (const u of [...free].sort((a, b) => size[b] - size[a] || rnd() - 0.5)) {
    let best = -1, gain = Infinity;
    for (let t = 0; t < T; t++) if (used[t] + size[u] <= cap[t]) { const before = cost(t); shift(u, t); const d = cost(t) - before + rnd() * 0.01; shift(u, OUT); if (d < gain) { gain = d; best = t; } }
    if (best >= 0) shift(u, best);
  }
  let now = 0; for (let t = 0; t <= T; t++) now += cost(t);
  let best = now, keep = at.slice();
  const N = steps ?? Math.min(900000, 60000 + free.length * 6000);
  if (free.length && T) for (let i = 0; i < N; i++) {
    const heat = 60 * Math.pow(0.004, i / N), u = free[(rnd() * free.length) | 0], a = at[u];
    let b = rnd() < 0.01 ? OUT : (rnd() * T) | 0;
    if (b !== OUT && circles[u].length && rnd() < 0.4) { const v = free[(rnd() * free.length) | 0]; if (at[v] !== OUT && circles[v][0]?.[0] === circles[u][0][0]) b = at[v]; }
    if (a === b) continue;
    const need = used[b] + size[u] - cap[b], out = [];
    if (need > 0) { // swap: send enough people back the other way
      const pool = members[b].filter((v) => !fixed[v]); let room = need;
      while (room > 0 && pool.length) { const k = (rnd() * pool.length) | 0, v = pool[k]; pool[k] = pool.at(-1); pool.pop(); out.push(v); room -= size[v]; }
      if (room > 0) continue;
      if (used[a] - size[u] + out.reduce((s, v) => s + size[v], 0) > cap[a]) continue;
    }
    const before = cost(a) + cost(b);
    for (const v of out) shift(v, a);
    shift(u, b);
    const d = cost(a) + cost(b) - before;
    if (d <= 0 || rnd() < Math.exp(-d / heat)) { now += d; if (now < best - 1e-6) { best = now; keep = at.slice(); } }
    else { shift(u, a); for (const v of out) shift(v, b); }
  }
  const seats = new Map();
  units.forEach((u, i) => u.forEach((g) => seats.set(g.id, keep[i] === OUT ? null : tables[keep[i]].id)));
  return { seats, cost: best };
}

/** Several tries, best one wins. */
export function arrangeBest(plan, seed = 1, tries = 3) {
  let best = null;
  for (let i = 0; i < tries; i++) { const r = arrange(plan, { seed: seed * 1000 + i }); if (!best || r.cost < best.cost) best = r; }
  return best;
}

/** People at one table in the order they are drawn: circles side by side, parties unbroken. */
export function order(guests) {
  const first = (k) => { const m = new Map(); guests.forEach((g, i) => m.has(g[k]) || m.set(g[k], i)); return m; };
  const c = first('circle'), p = first('party');
  return [...guests].sort((a, b) => c.get(a.circle) - c.get(b.circle) || p.get(a.party) - p.get(b.party));
}
