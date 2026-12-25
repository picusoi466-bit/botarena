// bots.js — built-in deterministic bots.
// A bot is { id, name, version, color, blurb, bid(state) } where
// state = { orderIndex, ordersLeft, size, ceiling, cost,
//           capacityLeft, seat, half, rng }.
// bid(state) returns a whole-number bid above cost and at most the
// ceiling, or null to pass. Bots must be pure functions of state
// (state.rng is the seeded stream) so every duel replays identically.

// clampBid: turn a strategy's "wanted" price into a legal bid, or pass
// when the bot lacks the capacity or no legal bid exists at all.
function clampBid(state, wanted) {
  if (state.capacityLeft < state.size) return null;
  const bid = Math.round(wanted);
  if (bid <= state.cost) return state.cost + 1 <= state.ceiling ? state.cost + 1 : null;
  return bid > state.ceiling ? (state.ceiling > state.cost ? state.ceiling : null) : bid;
}
export const sprintBot = {
  id: "sprint", name: "Sprint", version: "1.0", color: "#ffb020",
  blurb: "Bids cost+1 or +2 to win volume and burn capacity early.",
  bid(state) { return clampBid(state, state.cost + (state.size >= 4 ? 2 : 1)); },
};
export const margeBot = {
  id: "marge", name: "Marge", version: "1.0", color: "#ff5d8f",
  blurb: "Bids for margin: near the ceiling, passes thin orders.",
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 4) return null;
    return clampBid(state, state.ceiling - Math.max(1, Math.floor(margin / 4)));
  },
};
export const taktikV1Bot = {
  id: "taktik-1", name: "Taktik", version: "1.0", color: "#37d99a",
  blurb: "Adapts to capacity vs orders left; fixed 55% of the margin.",
  bid(state) {
    const scarcity = state.capacityLeft / Math.max(1, state.ordersLeft);
    if (scarcity < 0.35 && state.ceiling - state.cost < 6) return null;
    return clampBid(state, state.cost + Math.max(1, Math.round((state.ceiling - state.cost) * 0.55)));
  },
};
export const taktikV2Bot = {
  id: "taktik-2", name: "Taktik", version: "2.0", color: "#2ee6c8",
  blurb: "v2: prices scarcity — bids lower when capacity is plentiful, guards it late.",
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 1) return null;
    const perOrder = state.capacityLeft / Math.max(1, state.ordersLeft);
    if (perOrder < 0.3 && margin < 7) return null;
    if (state.ordersLeft <= 4 && state.capacityLeft >= state.size) return clampBid(state, state.cost + 1);
    const share = perOrder > 1.2 ? 0.3 : perOrder > 0.7 ? 0.45 : 0.65;
    return clampBid(state, state.cost + Math.max(1, Math.round(margin * share)));
  },
};
export const sprintV2Bot = {
  id: "sprint-2", name: "Sprint", version: "2.0", color: "#ffd166",
  blurb: "v2: still fast, but skips size-5 orders with thin ceilings.",
  bid(state) {
    if (state.size === 5 && state.ceiling - state.cost < 5) return null;
    return clampBid(state, state.cost + 1);
  },
};
export const zufallFixBot = {
  id: "zufall-fix", name: "Zufall-fix", version: "1.0", color: "#9b8cff",
  blurb: "Seeded pseudo-random bid in the valid range — same seed, same bids.",
  bid(state) {
    if (state.capacityLeft < state.size || state.ceiling <= state.cost) return null;
    if (state.rng() < 0.12) return null;
    const span = state.ceiling - state.cost;
    return state.cost + 1 + Math.floor(state.rng() * span);
  },
};
export const sparsamBot = {
  id: "sparsam", name: "Sparsam", version: "1.0", color: "#4cc9f0",
  blurb: "Saves capacity for fat margins; only bids when margin per unit is high.",
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin / state.size < 2.2 && state.ordersLeft > 6) return null;
    return clampBid(state, state.cost + Math.max(1, Math.round(margin * 0.7)));
  },
};
export const jaegerBot = {
  id: "jaeger", name: "Jäger", version: "1.0", color: "#f15bb5",
  blurb: "Hunter: bids just under the midpoint to steal orders from margin bots.",
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 2) return null;
    return clampBid(state, state.cost + Math.max(1, Math.floor(margin * 0.4)));
  },
};
// BUILT_IN_BOTS: the six bots in the pickers and the round-robin league.
// VERSIONED_BOTS: old/new pairs offered on the version-comparison screen.
// ALL_BOTS: everything botById can resolve, including league-external versions.
export const BUILT_IN_BOTS = [sprintBot, margeBot, taktikV2Bot, zufallFixBot, sparsamBot, jaegerBot];
export const VERSIONED_BOTS = [taktikV1Bot, taktikV2Bot, sprintBot, sprintV2Bot, margeBot, jaegerBot];
export const ALL_BOTS = [...BUILT_IN_BOTS, taktikV1Bot, sprintV2Bot];
// Unknown ids fall back to the first built-in bot instead of crashing a screen.
export function botById(id) { return ALL_BOTS.find((b) => b.id === id) || BUILT_IN_BOTS[0]; }
export function botLabel(bot) { return bot.name + " v" + bot.version; }
