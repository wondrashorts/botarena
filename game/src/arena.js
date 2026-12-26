// BotArena core: deterministic sealed-bid delivery duels.
// Rules (brief): 30 orders, size 1-5, ceiling 8-28, each bot 24 capacity,
// cost 3/unit, a valid bid is an integer > cost, <= ceiling, capacity enough.
// Lowest valid bid wins; equal bids go to seat A (fixed priority, shown in UI).
// Winner spends capacity and earns bid - cost. The same order sequence is
// played twice with seats swapped; capacity resets for the second playing.
// Higher total score wins the duel; equal totals draw. No valid bid = nobody.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeOrders(seed) {
  const rng = mulberry32(hashSeed(seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rng() * 5);
    const ceiling = 8 + Math.floor(rng() * 21); // 8..28
    orders.push({ index: i + 1, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

function clampBid(state, want) {
  const { order, capacityLeft } = state;
  if (capacityLeft < order.size) return null;
  const bid = Math.round(want);
  if (bid <= order.cost || bid > order.ceiling) return null;
  return bid;
}

// A bot is a function(state) -> integer bid | null (pass).
// state: { order:{index,size,ceiling,cost}, capacityLeft, ordersLeft,
//          score, opponentScore, seat:'A'|'B', rng } — rng is seeded per
// duel+bot so Zufall-fix stays deterministic for a given seed.
export const BOTS = [
  {
    id: 'sprint', name: 'Sprint', version: 'v1',
    blurb: 'Bids just above cost to win volume.',
    bid: (s) => clampBid(s, s.order.cost + 1),
  },
  {
    id: 'marge', name: 'Marge', version: 'v1',
    blurb: 'Holds out for margin; passes thin orders.',
    bid: (s) => {
      const want = Math.max(s.order.cost + 4, Math.floor(s.order.ceiling * 0.8));
      return clampBid(s, want);
    },
  },
  {
    id: 'taktik1', name: 'Taktik', version: 'v1',
    blurb: 'Adapts to remaining capacity and orders left.',
    bid: (s) => {
      const pressure = s.capacityLeft / Math.max(1, s.ordersLeft); // units per order left
      const slack = pressure > 1.2 ? 1 : pressure > 0.7 ? 2 : 4;
      return clampBid(s, s.order.cost + slack);
    },
  },
  {
    id: 'taktik2', name: 'Taktik', version: 'v2',
    blurb: 'v1 plus endgame: spends leftover capacity, protects a lead.',
    bid: (s) => {
      const pressure = s.capacityLeft / Math.max(1, s.ordersLeft);
      let slack = pressure > 1.2 ? 1 : pressure > 0.7 ? 2 : 4;
      if (s.ordersLeft <= 5 && s.capacityLeft >= s.order.size) slack = 1;
      if (s.score > s.opponentScore + 15) slack += 2; // do not overpay while ahead
      if (s.score < s.opponentScore - 10) slack = 1; // chase when behind
      return clampBid(s, s.order.cost + slack);
    },
  },
  {
    id: 'zufall', name: 'Zufall-fix', version: 'v1',
    blurb: 'Seeded pseudo-random bids; same seed, same bids.',
    bid: (s) => {
      if (s.rng() < 0.15) return null;
      const span = s.order.ceiling - s.order.cost;
      if (span < 1) return null;
      return clampBid(s, s.order.cost + 1 + Math.floor(s.rng() * span));
    },
  },
];

export function botById(id) {
  return BOTS.find((b) => b.id === id) || BOTS[0];
}

function playSequence(orders, seatA, seatB, seed, playing) {
  const rngA = mulberry32(hashSeed(seed + ':' + seatA.id + ':' + playing));
  const rngB = mulberry32(hashSeed(seed + ':' + seatB.id + ':' + playing));
  const cap = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const rounds = [];
  orders.forEach((order, i) => {
    const ordersLeft = orders.length - i;
    const bidA = seatA.bid({ order, capacityLeft: cap.A, ordersLeft, score: score.A, opponentScore: score.B, seat: 'A', rng: rngA });
    const bidB = seatB.bid({ order, capacityLeft: cap.B, ordersLeft, score: score.B, opponentScore: score.A, seat: 'B', rng: rngB });
    const valid = (bid, c) => Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && c >= order.size;
    const vA = valid(bidA, cap.A), vB = valid(bidB, cap.B);
    let winner = null, why;
    if (vA && vB) {
      if (bidA < bidB) { winner = 'A'; why = `Lowest valid bid wins: ${bidA} < ${bidB}.`; }
      else if (bidB < bidA) { winner = 'B'; why = `Lowest valid bid wins: ${bidB} < ${bidA}.`; }
      else { winner = 'A'; why = `Equal bids at ${bidA}: fixed seat priority gives the order to seat A.`; }
    } else if (vA) { winner = 'A'; why = `Only seat A bid validly (${bidA}); seat B ${bidB === null ? 'passed' : 'bid ' + bidB + ' (invalid)'}.`; }
    else if (vB) { winner = 'B'; why = `Only seat B bid validly (${bidB}); seat A ${bidA === null ? 'passed' : 'bid ' + bidA + ' (invalid)'}.`; }
    else why = `No valid bid (cost ${order.cost}, ceiling ${order.ceiling}); the order goes to nobody.`;
    let profit = 0;
    if (winner) {
      const bid = winner === 'A' ? bidA : bidB;
      profit = bid - order.cost;
      cap[winner] -= order.size;
      score[winner] += profit;
    }
    rounds.push({
      playing, order: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      seatA: seatA.id, seatB: seatB.id, bidA, bidB, winner,
      winnerBot: winner === 'A' ? seatA.id : winner === 'B' ? seatB.id : null,
      profit, capA: cap.A, capB: cap.B, scoreA: score.A, scoreB: score.B, why,
    });
  });
  return { rounds, scoreA: score.A, scoreB: score.B };
}

export function runDuel(botAId, botBId, seed) {
  const a = botById(botAId), b = botById(botBId);
  const orders = makeOrders(seed);
  const first = playSequence(orders, a, b, seed, 1);
  const second = playSequence(orders, b, a, seed, 2); // seats swapped
  const totalA = first.scoreA + second.scoreB;
  const totalB = first.scoreB + second.scoreA;
  const log = {
    app: 'BotArena', seed: String(seed), botA: a.id, botB: b.id,
    orders, rounds: [...first.rounds, ...second.rounds],
    totalA, totalB,
    result: totalA > totalB ? a.id : totalB > totalA ? b.id : 'draw',
  };
  log.hash = logHash(log);
  return log;
}

export function logHash(log) {
  const core = JSON.stringify([log.seed, log.botA, log.botB, log.rounds.map((r) => [r.playing, r.order, r.bidA, r.bidB, r.winner, r.profit])]);
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < core.length; i++) {
    h1 = Math.imul(h1 ^ core.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 + core.charCodeAt(i), 31) ^ (h1 >>> 13);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}

export function leaderboard(seed) {
  const table = new Map(BOTS.map((b) => [b.id, { id: b.id, name: b.name + ' ' + b.version, w: 0, d: 0, l: 0, pts: 0, score: 0, duels: 0 }]));
  for (const a of BOTS) for (const b of BOTS) {
    if (a.id === b.id) continue;
    const log = runDuel(a.id, b.id, seed + ':' + a.id + 'v' + b.id);
    const ta = table.get(a.id), tb = table.get(b.id);
    ta.duels++; tb.duels++;
    ta.score += log.totalA; tb.score += log.totalB;
    if (log.totalA > log.totalB) { ta.w++; tb.l++; ta.pts += 3; }
    else if (log.totalB > log.totalA) { tb.w++; ta.l++; tb.pts += 3; }
    else { ta.d++; tb.d++; ta.pts += 1; tb.pts += 1; }
  }
  return [...table.values()]
    .map((r) => ({ ...r, avg: r.duels ? (r.score / r.duels).toFixed(1) : '0.0' }))
    .sort((x, y) => y.pts - x.pts || y.score - x.score);
}

export function compareVersions(idX, idY, opponentIds, seeds) {
  const rows = [];
  let xScore = 0, yScore = 0, changed = [];
  for (const opp of opponentIds) for (const seed of seeds) {
    const lx = runDuel(idX, opp, seed);
    const ly = runDuel(idY, opp, seed);
    xScore += lx.totalA; yScore += ly.totalA;
    rows.push({ opponent: opp, seed: String(seed), x: lx.totalA, y: ly.totalA, oppVsX: lx.totalB, oppVsY: ly.totalB });
    lx.rounds.forEach((r, i) => {
      const q = ly.rounds[i];
      if (r.winnerBot !== q.winnerBot || r.profit !== q.profit) {
        changed.push({ opponent: opp, seed: String(seed), playing: r.playing, order: r.order, xWinner: r.winnerBot, yWinner: q.winnerBot, xProfit: r.profit, yProfit: q.profit });
      }
    });
  }
  return { rows, xScore, yScore, changed };
}
