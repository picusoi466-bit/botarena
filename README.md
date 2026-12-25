# botarena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/picusoi466-bit/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/picusoi466-bit/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**BotArena** — a replayable duel arena for autonomous bots. Two bot strategies
bid sealed on 30 delivery orders; watch the duel live, replay any loss move by
move from its seed, check the round-robin leaderboard, and compare two versions
of your bot on identical tasks. Fully deterministic: the same seed plus the
same two bots always produce the same duel log and the same log hash, so any
result can be re-opened and verified later. No network requests, no build step.

## Run it

```sh
python3 -m http.server 8080 -d game
# then open http://localhost:8080
```

Any static file server works — the app uses ES modules, so serve it over
http rather than opening it via file://. The make.fun entry program is
`main.ts` (Node 22, standard library only): `MAKEFUN_OUTPUT_DIR=out node main.ts`
copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

## The duel

- 30 delivery orders, each 1–5 capacity units, price ceiling 8–28 points.
- Each bot starts each half with 24 capacity units. Cost is 3 points per unit.
- Every order both bots hand in one hidden whole-number bid, or pass.
  A bid is valid only above cost, at most the ceiling, with capacity to spare.
- Lowest valid bid wins; on equal bids **Seat 1 has priority** (fixed, shown in the app).
  The winner spends the capacity and earns bid − cost. No valid bid: nobody gets the order.
- The same 30 orders are played twice with seats swapped and capacity reset.
  Higher total wins; equal totals draw.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play / pause / step forward and back,
   both bids, winner, capacity and running score visible, plus a 30-cell strip per half.
2. **Replay** — reopen any finished duel from its seed, step through all 60 entries,
   see why each order was won or lost, with the seed and duel-log hash in large type.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat orders,
   fixed seeds): W/D/L, league points (3/1/0) and average score.
4. **Version comparison** — version X vs version Y against the same three opponents
   on the same seeds: totals, difference, and every order whose outcome changed.
5. **Developer** — the bot interface, plus JSON export and import of a full duel log
   (import re-runs the duel and verifies the hash).

Built-in bots: **Sprint** (low bids, volume), **Marge** (margin), **Taktik v2**
(capacity-aware), **Zufall-fix** (seeded pseudo-random), **Sparsam** (saves capacity
for fat margins), **Jäger** (undercuts the midpoint). Taktik v1 and Sprint v2 ship
too, for version comparisons.

## Bot interface — add your own bot

A bot is a JavaScript function or module that receives the visible state and
returns a bid or pass:

```js
export const myBot = {
  id: "my-bot", name: "MyBot", version: "1.0",
  bid(state) {
    // state: { orderIndex, ordersLeft, size, ceiling, cost,
    //          capacityLeft, seat, half, rng }
    if (state.capacityLeft < state.size) return null; // pass
    return state.cost + 2 <= state.ceiling ? state.cost + 2 : null;
  },
};
```

Add the object to `game/src/bots.js` and to `BUILT_IN_BOTS`; it appears in every
picker, the leaderboard and comparisons. `state.rng` is a seeded random stream,
so even a random bot replays identically. Engine: `game/src/duel-engine.js`
(`runDuel`, `generateOrders`, `duelLogHash`); league/compare:
`game/src/league-and-compare.js`; log export/import: `game/src/developer-log-io.js`.

MIT licensed — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=4rwkhaxr&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
