// duel-engine.js — the real BotArena engine: seeded orders, sealed bids,
// seat swap and the duel-log hash. Everything here is deterministic:
// the same seed and the same two bots always yield the same log.
//
// Rules in one place: 30 orders, size 1-5, ceiling 8-28, cost 3/unit,
// 24 capacity per half, lowest valid bid wins, Seat 1 wins ties, and the
// same 30 orders are replayed in half 2 with seats swapped.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = "Seat 1 wins ties";

export function hashSeed(seed) {
  let h = 2166136261 >>> 0;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function seededRng(seed) {
  let a = hashSeed(seed) || 1;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function generateOrders(seed) {
  const rnd = seededRng("orders:" + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rnd() * 5);
    const cost = size * COST_PER_UNIT;
    // Ceiling 8-28, centred a little above cost so most orders are winnable,
    // but a big order can still draw a ceiling at or below cost (then nobody can bid).
    const ceiling = Math.max(8, Math.min(28, cost + Math.floor(rnd() * 16) - 3));
    orders.push({ index: i + 1, size, ceiling, cost });
  }
  return orders;
}
// validateBid: the single source of truth for bid legality. A bid counts
// only when it is a whole number, strictly above cost, at most the ceiling,
// and the bidder still holds enough capacity for the order's size.
export function validateBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined || bid === "pass") return { valid: false, reason: "passed" };
  if (!Number.isInteger(bid)) return { valid: false, reason: "bid is not a whole number" };
  if (capacityLeft < order.size) return { valid: false, reason: "not enough capacity left" };
  if (bid <= order.cost) return { valid: false, reason: "bid not above cost " + order.cost };
  if (bid > order.ceiling) return { valid: false, reason: "bid above ceiling " + order.ceiling };
  return { valid: true, reason: "valid" };
}
function playHalf(orders, seat1Bot, seat2Bot, seed, half) {
  const cap = { seat1: START_CAPACITY, seat2: START_CAPACITY };
  const score = { seat1: 0, seat2: 0 };
  const rngs = {
    seat1: seededRng(seed + ":half" + half + ":seat1:" + seat1Bot.id),
    seat2: seededRng(seed + ":half" + half + ":seat2:" + seat2Bot.id),
  };
  const entries = [];
  for (const order of orders) {
    const view = (seat) => ({
      orderIndex: order.index, ordersLeft: ORDERS_PER_DUEL - order.index + 1,
      size: order.size, ceiling: order.ceiling, cost: order.cost,
      capacityLeft: cap[seat], seat: seat === "seat1" ? 1 : 2, half, rng: rngs[seat],
    });
    const bid1 = seat1Bot.bid(view("seat1"));
    const bid2 = seat2Bot.bid(view("seat2"));
    const v1 = validateBid(bid1, order, cap.seat1);
    const v2 = validateBid(bid2, order, cap.seat2);
    let winnerSeat = null, why = "";
    if (v1.valid && v2.valid) {
      if (bid1 < bid2) { winnerSeat = "seat1"; why = bid1 + " undercuts " + bid2; }
      else if (bid2 < bid1) { winnerSeat = "seat2"; why = bid2 + " undercuts " + bid1; }
      else { winnerSeat = "seat1"; why = "equal bids " + bid1 + " — Seat 1 priority"; }
    } else if (v1.valid) { winnerSeat = "seat1"; why = "only valid bid (rival " + v2.reason + ")"; }
    else if (v2.valid) { winnerSeat = "seat2"; why = "only valid bid (rival " + v1.reason + ")"; }
    else why = "no valid bid — order goes to nobody";
    let profit = 0;
    if (winnerSeat) {
      const winBid = winnerSeat === "seat1" ? bid1 : bid2;
      profit = winBid - order.cost;
      cap[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    entries.push({
      half, order: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      seat1Bot: seat1Bot.id, seat2Bot: seat2Bot.id,
      bidSeat1: v1.valid || Number.isInteger(bid1) ? bid1 : null,
      bidSeat2: v2.valid || Number.isInteger(bid2) ? bid2 : null,
      validSeat1: v1.valid, validSeat2: v2.valid,
      winnerSeat, winnerBot: winnerSeat === "seat1" ? seat1Bot.id : winnerSeat === "seat2" ? seat2Bot.id : null,
      profit, why,
      capacitySeat1: cap.seat1, capacitySeat2: cap.seat2,
      scoreSeat1: score.seat1, scoreSeat2: score.seat2,
    });
  }
  return { entries, score, capacityLeft: cap };
}
export function duelLogHash(log) {
  const canonical = JSON.stringify(log.entries.map((e) => [
    e.half, e.order, e.size, e.ceiling, e.bidSeat1, e.bidSeat2, e.winnerBot, e.profit,
  ])) + "|" + log.botA + "|" + log.botB + "|" + log.seed;
  let h1 = 0xdeadbeef ^ hashSeed(canonical), h2 = 0x41c6ce57 ^ hashSeed(canonical + "x");
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}
// runDuel(botA, botB, seed): same 30 orders twice, seats swapped, capacity reset each half.
export function runDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const half1 = playHalf(orders, botA, botB, seed, 1);
  const half2 = playHalf(orders, botB, botA, seed, 2);
  const totalA = half1.score.seat1 + half2.score.seat2;
  const totalB = half1.score.seat2 + half2.score.seat1;
  const log = {
    format: "botarena-duel/v1", seed: String(seed), botA: botA.id, botB: botB.id,
    seatPriority: SEAT_PRIORITY, orders,
    entries: [...half1.entries, ...half2.entries],
    halfScores: [
      { half: 1, seat1Bot: botA.id, seat2Bot: botB.id, seat1: half1.score.seat1, seat2: half1.score.seat2 },
      { half: 2, seat1Bot: botB.id, seat2Bot: botA.id, seat1: half2.score.seat1, seat2: half2.score.seat2 },
    ],
    totalA, totalB,
    winner: totalA > totalB ? botA.id : totalB > totalA ? botB.id : null,
  };
  log.hash = duelLogHash(log);
  return log;
}
export function explainEntry(entry, nameOf) {
  const a = nameOf(entry.seat1Bot), b = nameOf(entry.seat2Bot);
  const bidText = (bid, valid) => bid === null ? "pass" : valid ? "bid " + bid : "bid " + bid + " (invalid)";
  if (!entry.winnerBot) return a + " " + bidText(entry.bidSeat1, entry.validSeat1) + ", " + b + " " +
    bidText(entry.bidSeat2, entry.validSeat2) + " → nobody: " + entry.why + ".";
  return a + " " + bidText(entry.bidSeat1, entry.validSeat1) + " vs " + b + " " +
    bidText(entry.bidSeat2, entry.validSeat2) + " → " + nameOf(entry.winnerBot) +
    " wins, +" + entry.profit + " profit (" + entry.why + ").";
}
