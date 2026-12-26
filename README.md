# BotArena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/wondrashorts/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/wondrashorts/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A replayable duel arena for autonomous bots, built for the make.fun bounty
"Build BotArena: a replayable duel arena for autonomous bots".

Two bot strategies bid sealed on 30 delivery orders (size 1–5 capacity units,
price ceiling 8–28 points). Each bot starts with 24 capacity; delivering costs
3 points per unit, so a valid bid is an integer above cost and at or below the
ceiling. The lowest valid bid wins the order (equal bids go to seat A — fixed
priority, shown in the app), spends the capacity, and earns bid − cost. The
same order sequence is then played again with seats swapped and capacity reset;
the higher total wins the duel. An order with no valid bid goes to nobody.

## Open it

Static files, no build step, no network requests. Serve `game/` with any
static server (or open `game/index.html`) in desktop Chrome:

    npx serve game        # or: python3 -m http.server -d game

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play, pause, step
   forward and back order by order with both sealed bids, the winner,
   capacity left and running score visible.
2. **Replay** — open any finished duel from its seed and step through every
   order; each step explains why the order was won or lost. Seed and the
   duel-log hash are shown large: same seed + same bots always produce the
   identical log and hash.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders) with wins, draws, losses, league points (3/1/0) and average score.
4. **Version comparison** — run version X and version Y against the same three
   opponents on the same seeds; see totals per opponent and the list of orders
   where the result changed.
5. **Developer** — the bot interface, the built-in bots, and JSON export/import
   of a full duel log.

## Bot interface

A bot is a JavaScript function that receives the visible state and returns an
integer bid, or `null` to pass:

```js
// state: { order:{index,size,ceiling,cost}, capacityLeft, ordersLeft,
//          score, opponentScore, seat:'A'|'B', rng }  // rng is seeded
export const myBot = {
  id: 'mybot', name: 'MyBot', version: 'v1',
  bid(state) {
    if (state.capacityLeft < state.order.size) return null; // pass
    return state.order.cost + 2; // bid 2 above cost
  },
};
```

Add it to the `BOTS` array in `game/src/arena.js` and it appears in every
screen, the leaderboard included. Built-ins: **Sprint** (bids just above cost
for volume), **Marge** (holds out for margin), **Taktik v1/v2** (adapts to
remaining capacity and orders left; v2 adds endgame and score-aware play), and
**Zufall-fix** (seeded pseudo-random, deterministic per seed).

## Layout & tests

- `game/index.html` — the whole UI (five screens, inline CSS).
- `game/src/arena.js` — deterministic core: seeded orders, bots, duel runner,
  log hash, leaderboard, version comparison. No dependencies.
- `test.mjs` — `node test.mjs` checks order bounds, determinism, seat swap,
  capacity/profit rules, tie priority, leaderboard points and comparison.
- `main.ts` (Node 22) — hands the entry in: copies `game/` and `screenshots/`
  to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the
  vendored make.fun library in `vendor/makefun-game.ts` (unchanged).

MIT licensed; see LICENSE.
