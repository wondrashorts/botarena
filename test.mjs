import assert from 'node:assert';
import { BOTS, makeOrders, runDuel, leaderboard, compareVersions } from './game/src/arena.js';

// Orders: 30, size 1-5, ceiling 8-28, cost 3x size
const orders = makeOrders('42');
assert.equal(orders.length, 30);
for (const o of orders) {
  assert.ok(o.size >= 1 && o.size <= 5);
  assert.ok(o.ceiling >= 8 && o.ceiling <= 28);
  assert.equal(o.cost, o.size * 3);
}
// Determinism: same seed+bots -> identical log and hash
const a = runDuel('taktik2', 'sprint', '42');
const b = runDuel('taktik2', 'sprint', '42');
assert.deepEqual(a, b);
assert.equal(a.hash.length, 12);
assert.notEqual(runDuel('taktik2', 'sprint', '43').hash, a.hash);
// Structure: 60 rounds, seats swap in playing 2, capacity never negative
assert.equal(a.rounds.length, 60);
assert.ok(a.rounds.slice(30).every(r => r.seatA === 'sprint' && r.seatB === 'taktik2'));
for (const r of a.rounds) {
  assert.ok(r.capA >= 0 && r.capB >= 0 && r.capA <= 24 && r.capB <= 24);
  if (r.winner) {
    const bid = r.winner === 'A' ? r.bidA : r.bidB;
    assert.ok(bid > r.cost && bid <= r.ceiling);
    assert.equal(r.profit, bid - r.cost);
  } else assert.equal(r.profit, 0);
  if (r.bidA !== null && r.bidA === r.bidB) assert.equal(r.winner, 'A'); // seat priority
}
// Totals match rounds
const sum = (id) => a.rounds.filter(r => r.winnerBot === id).reduce((s, r) => s + r.profit, 0);
assert.equal(a.totalA, sum('taktik2'));
assert.equal(a.totalB, sum('sprint'));
// Zufall-fix deterministic too
assert.deepEqual(runDuel('zufall', 'marge', 'x'), runDuel('zufall', 'marge', 'x'));
// Leaderboard covers all bots, points consistent
const board = leaderboard('league-1');
assert.equal(board.length, BOTS.length);
for (const row of board) assert.equal(row.pts, row.w * 3 + row.d);
// Version comparison runs and reports changed orders
const cmp = compareVersions('taktik1', 'taktik2', ['sprint', 'marge', 'zufall'], ['cmp-1', 'cmp-2', 'cmp-3']);
assert.equal(cmp.rows.length, 9);
assert.ok(Number.isInteger(cmp.xScore) && Number.isInteger(cmp.yScore));
console.log('all BotArena tests passed; sample duel taktik2 vs sprint seed42 =', a.totalA, '-', a.totalB, 'hash', a.hash);
console.log('leaderboard:', board.map(r => `${r.name} ${r.pts}pts`).join(', '));
console.log('taktik v1 vs v2 totals:', cmp.xScore, 'vs', cmp.yScore, 'changed orders:', cmp.changed.length);
