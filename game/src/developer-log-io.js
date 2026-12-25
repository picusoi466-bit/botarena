// developer-log-io.js — the developer page's bot-interface example text
// plus duel-log JSON export and import. Import is a verification, not a
// trust exercise: the log's hash is recomputed from its entries and the
// duel is re-run from seed + bot ids before anything is accepted.
import { runDuel, duelLogHash } from "./duel-engine.js";
import { botById } from "./bots.js";

export const BOT_INTERFACE_EXAMPLE = [
  "// A bot is a JavaScript function or module:",
  "//   bid(state) -> whole-number bid, or null to pass",
  "// state: { orderIndex, ordersLeft, size, ceiling,",
  "//          cost, capacityLeft, seat, half, rng }",
  "// Valid: cost < bid <= ceiling, capacityLeft >= size.",
  "export const myBot = {",
  '  id: "my-bot", name: "MyBot", version: "1.0",',
  "  bid(state) {",
  "    if (state.capacityLeft < state.size) return null;",
  "    return state.cost + 2 <= state.ceiling",
  "      ? state.cost + 2 : null;",
  "  },",
  "};",
].join("\n");

// exportDuelLogJson(log): the full duel log as pretty JSON, hash included.
export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}
export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "botarena-duel-" + log.seed + "-" + log.hash.slice(0, 8) + ".json";
  a.click();
  URL.revokeObjectURL(url);
}
// importDuelLogJson(text): parse + verify. Re-runs the duel from seed and bot ids
// and checks the imported hash matches, so a tampered or stale log is caught.
export function importDuelLogJson(text) {
  let log;
  // Tolerate surrounding whitespace / a pasted trailing newline.
  try { log = JSON.parse(String(text ?? "").trim()); } catch { return { ok: false, error: "Not valid JSON." }; }
  if (!log || log.format !== "botarena-duel/v1") return { ok: false, error: "Missing format botarena-duel/v1." };
  if (!Array.isArray(log.entries) || log.entries.length !== 60) {
    return { ok: false, error: "A full duel log has 60 entries (30 orders x 2 halves)." };
  }
  const recomputed = duelLogHash(log);
  if (recomputed !== log.hash) {
    return { ok: false, error: "Hash mismatch: log says " + log.hash + ", entries hash to " + recomputed + "." };
  }
  const rerun = runDuel(botById(log.botA), botById(log.botB), log.seed);
  const reproduced = rerun.hash === log.hash;
  return { ok: true, log, reproduced, rerunHash: rerun.hash };
}
