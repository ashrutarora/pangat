import test from 'node:test';
import assert from 'node:assert/strict';
import { arrange, arrangeBest, order, random, readList, review, unitsOf } from '../js/plan.js';

let n = 0; const id = () => `i${n++}`;
const tables = (count, seats) => Array.from({ length: count }, (_, i) => ({ id: `t${i}`, name: `Table ${i + 1}`, shape: 'round', seats }));
const apply = (plan, r) => { for (const g of plan.guests) g.table = r.seats.get(g.id); return plan; };
const names = (t) => readList(t, id).map((g) => g.name);

test('reads a typed list', () => {
  const g = readList("Bride's family:\nRavi, Meera & Kabir\n2) Asha +2\n\nWork:\nSandeep and Priya", id);
  assert.deepEqual(g.map((x) => [x.name, x.circle]), [['Ravi', "Bride's family"], ['Meera', "Bride's family"], ['Kabir', "Bride's family"], ['Asha', "Bride's family"], ["Asha's guest 1", "Bride's family"], ["Asha's guest 2", "Bride's family"], ['Sandeep', 'Work'], ['Priya', 'Work']]);
  assert.equal(new Set(g.map((x) => x.party)).size, 3);
  assert.deepEqual(names('Anand Iyer\nSandy + Alexandra'), ['Anand Iyer', 'Sandy', 'Alexandra']);
});

test('reads rows pasted from a spreadsheet', () => {
  const g = readList('Party\tGuest name\tMeal\tSide\nA\tRavi\tVeg\tGroom\nB\tJohn\t\tBride\nA\tMeera\tJain\tGroom', id);
  assert.deepEqual(g.map((x) => [x.name, x.meal, x.circle]), [['Ravi', 'Veg', 'Groom'], ['John', '', 'Bride'], ['Meera', 'Jain', 'Groom']]);
  assert.equal(g[0].party, g[2].party); assert.notEqual(g[0].party, g[1].party);
  assert.deepEqual(readList('Ravi\tWork\tVeg', id).map((x) => [x.name, x.circle, x.meal]), [['Ravi', 'Work', 'Veg']]);
});

/** A plan that is known to have a perfect answer, because it is cut out of one. */
function planted(seed, T, seats, fill, apart) {
  const r = random(seed), guests = [], ts = tables(T, seats), rules = [], home = new Map();
  for (let t = 0; t < T; t++) for (let left = Math.round(seats * fill); left > 0;) {
    const k = Math.min(left, 1 + ((r() * 4) | 0)), party = id(); left -= k;
    for (let i = 0; i < k; i++) { const g = { id: id(), name: `G${guests.length}`, party, circle: `C${(t / 2) | 0}`, meal: '', table: null, lock: false }; guests.push(g); home.set(g.id, t); }
  }
  guests.sort(() => r() - 0.5);
  while (rules.length < apart) { const a = guests[(r() * guests.length) | 0], b = guests[(r() * guests.length) | 0]; if (home.get(a.id) !== home.get(b.id)) rules.push({ id: id(), type: 'apart', a: a.id, b: b.id }); }
  for (let i = 0; i < 4; i++) { const a = guests[(r() * guests.length) | 0], b = guests.find((g) => home.get(g.id) === home.get(a.id) && g.party !== a.party); if (b) rules.push({ id: id(), type: 'together', a: a.id, b: b.id }); }
  return { guests, tables: ts, rules };
}

test('keeps every rule when that is possible, even with no spare seats', () => {
  const failed = [];
  for (let s = 1; s <= 24; s++) {
    const [T, seats, fill, apart] = [[6, 8, 1, 12], [12, 10, 1, 40], [20, 10, 0.9, 80], [5, 12, 1, 30]][s % 4];
    const p = planted(s, T, seats, fill, apart), r = review(apply(p, arrangeBest(p, s)));
    if (r.hard || r.waiting) failed.push([s, T, r.waiting, r.problems.filter((x) => !x.soft).map((x) => x.text)]);
  }
  assert.deepEqual(failed, []);
});

test('finds the true best answer on plans small enough to try every one', () => {
  for (let s = 1; s <= 12; s++) {
    const r = random(s * 77), guests = Array.from({ length: 8 }, (_, i) => ({ id: `g${i}`, name: `G${i}`, party: `p${i}`, circle: `C${(r() * 3) | 0}`, table: null, lock: false }));
    const plan = { guests, tables: tables(3, 3), rules: Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, type: 'apart', a: `g${(r() * 8) | 0}`, b: `g${(r() * 8) | 0}` })).filter((x) => x.a !== x.b) };
    // Locking everyone turns arrange() into a cost function.
    const worth = (at) => arrange({ ...plan, guests: guests.map((g, i) => ({ ...g, table: `t${at[i]}`, lock: true })) }).cost;
    let best = Infinity; const at = [], fill = [0, 0, 0];
    (function go(i) { if (i === 8) { best = Math.min(best, worth(at)); return; } for (let t = 0; t < 3; t++) if (fill[t] < 3) { fill[t]++; at[i] = t; go(i + 1); fill[t]--; } })(0);
    assert.ok(Math.abs(arrangeBest(plan, s).cost - best) < 1e-6, `seed ${s}`);
  }
});

test('locked guests stay, and bring their party', () => {
  const p = planted(3, 6, 8, 0.8, 5), g = p.guests[0]; g.table = 't4'; g.lock = true;
  apply(p, arrangeBest(p));
  assert.equal(g.table, 't4'); for (const m of p.guests.filter((x) => x.party === g.party)) assert.equal(m.table, 't4');
});

test('says what is wrong in words', () => {
  const p = { guests: readList('Ravi, Meera, Kabir\nAsha\nJohn', id), tables: tables(1, 2), rules: [] }, [ravi, meera, , asha, john] = p.guests;
  p.rules = [{ type: 'apart', a: ravi.id, b: meera.id }, { type: 'apart', a: asha.id, b: john.id }]; asha.table = john.table = 't0';
  const r = review(p);
  assert.deepEqual(r.problems.map((x) => x.kind), ['clash', 'apart', 'big', 'seats']);
  assert.match(r.problems[2].text, /Ravi and 2 others need 3 seats at one table, and the largest table has 2/);
  assert.match(r.problems[3].text, /2 seats for 5 guests. Add 3 more seats/);
  apply(p, arrangeBest(p)); assert.notEqual(asha.table && asha.table, john.table ?? 'none'); // one of them waits instead
});

test('odd input', () => {
  assert.deepEqual(readList('', id), []);
  for (const p of [{ guests: [], tables: [], rules: [] }, { guests: readList('Asha', id), tables: [], rules: [] }, { guests: [], tables: tables(2, 4), rules: [] }]) { arrangeBest(p); review(p); }
  const p = { guests: readList('A, B', id), tables: tables(1, 4), rules: [{ type: 'apart', a: 'gone', b: 'gone too' }] };
  assert.equal(review(apply(p, arrangeBest(p))).hard, 0); assert.equal(unitsOf(p).length, 1);
});

test('parties are drawn side by side', () => {
  const g = ['a1', 'b1', 'a2', 'c1', 'b2'].map((x) => ({ name: x, party: x[0], circle: x[0] === 'c' ? 'X' : 'Y' }));
  assert.deepEqual(order(g).map((x) => x.name), ['a1', 'a2', 'b1', 'b2', 'c1']);
});
