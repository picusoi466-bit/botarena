// app.js — BotArena screens: Arena live duel, Replay, Leaderboard,
// Version comparison and Developer.
// Every screen is computed live from runDuel / runRoundRobin /
// compareBotVersions on each render — there are no hard-coded results,
// so what you see is always exactly what the engine produces for the
// selected bots and seed.
import { runDuel, explainEntry, SEAT_PRIORITY } from "./duel-engine.js";
import { BUILT_IN_BOTS, VERSIONED_BOTS, botById, botLabel } from "./bots.js";
import { runRoundRobin, compareBotVersions, COMPARE_OPPONENT_IDS } from "./league-and-compare.js";
import { BOT_INTERFACE_EXAMPLE, exportDuelLogJson, downloadDuelLog, importDuelLogJson } from "./developer-log-io.js";

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get("shot") || "arena",
  botA: params.get("a") || "taktik-2",
  botB: params.get("b") || "marge",
  seed: params.get("seed") || "arena-42",
  step: Number(params.get("step") || 12), // entries revealed, 0..60
  playing: false, timer: null,
  replaySeed: params.get("seed") || "arena-42",
  replayStep: Number(params.get("rstep") || 11),
  cmpX: "taktik-1", cmpY: "taktik-2",
  importMsg: "", importText: "",
};
if (state.screen === "start") state.screen = "arena";
let duel = runDuel(botById(state.botA), botById(state.botB), state.seed);
const app = document.getElementById("app");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const nameOf = (id) => botLabel(botById(id));

function headerHtml() {
  const tabs = [["arena", "⚔ Arena"], ["replay", "↺ Replay"], ["leaderboard", "🏆 Leaderboard"],
    ["compare", "⇄ Version compare"], ["developer", "{ } Developer"]];
  return `<header>
    <div><div class="logo"><span class="a">BOT</span><span class="b">ARENA</span></div>
    <div class="tag">Sealed-bid delivery duels: 30 orders · 24 capacity · cost 3/unit · lowest valid bid wins · ${SEAT_PRIORITY} · seats swap for half 2</div></div>
    <div class="seedhash"><div class="k">SEED</div><div class="v">${esc(duel.seed)}</div>
    <div class="k">DUEL-LOG HASH</div><div class="h">#${duel.hash}</div></div>
  </header>
  <nav>${tabs.map(([id, label]) =>
    `<button data-screen="${id}" class="${state.screen === id ? "on" : ""}">${label}</button>`).join("")}</nav>`;
}
function botOptions(selected, bots = BUILT_IN_BOTS) {
  return bots.map((b) => `<option value="${b.id}" ${b.id === selected ? "selected" : ""}>${botLabel(b)}</option>`).join("");
}
function totalsAt(step) {
  // Running totals for botA / botB after `step` revealed entries (both halves).
  let a = 0, b = 0, capA = 24, capB = 24;
  for (let i = 0; i < Math.min(step, duel.entries.length); i++) {
    const e = duel.entries[i];
    if (e.winnerBot === duel.botA) a += e.profit;
    if (e.winnerBot === duel.botB) b += e.profit;
    capA = e.seat1Bot === duel.botA ? e.capacitySeat1 : e.capacitySeat2;
    capB = e.seat1Bot === duel.botB ? e.capacitySeat1 : e.capacitySeat2;
  }
  return { a, b, capA, capB };
}
function botCard(bot, seatLabel, score, capacity, bid, valid, isWinner) {
  // Capacity bar is clamped to 0-100% so a stray value can never break layout.
  const capPct = Math.max(0, Math.min(100, capacity / 24 * 100));
  const bidText = bid === null || bid === undefined ? "pass" : valid ? "bid " + bid : "bid " + bid + " ✗";
  return `<div class="botcard ${isWinner ? "winner" : ""}" style="border-top:6px solid ${bot.color}">
    <div class="seat">${seatLabel}</div>
    <div class="botname" style="color:${bot.color}">${esc(botLabel(bot))}</div>
    <div class="small mut">${esc(bot.blurb)}</div>
    <div class="bigscore">${score}<span class="small mut"> pts</span></div>
    <div class="bidline">sealed bid → <b>${bidText}</b>${isWinner ? " 🏆" : ""}</div>
    <div class="capbar"><div class="capfill" style="width:${capPct}%;background:${bot.color}"></div></div>
    <div class="small">capacity left <b>${capacity} / 24</b></div></div>`;
}
function stripHtml(step) {
  const cell = (e, i) => {
    const cls = i >= step ? "" : e.winnerSeat === "seat1" ? "w1" : e.winnerSeat === "seat2" ? "w2" : "none";
    const mark = i >= step ? e.order : e.winnerBot ? "+" + e.profit : "—";
    return `<div class="cell ${cls} ${i === step - 1 ? "cur" : ""}" title="order ${e.order}">${mark}</div>`;
  };
  const h1 = duel.entries.slice(0, 30), h2 = duel.entries.slice(30);
  return `<div class="striphead"><span>HALF 1 — ${esc(nameOf(duel.botA))} seat 1 · ${esc(nameOf(duel.botB))} seat 2</span>
    <span>cell = winner profit</span></div><div class="strip">${h1.map((e, i) => cell(e, i)).join("")}</div>
    <div class="striphead"><span>HALF 2 — seats swapped, capacity reset to 24</span><span>same 30 orders</span></div>
    <div class="strip">${h2.map((e, i) => cell(e, i + 30)).join("")}</div>`;
}
function arenaHtml() {
  const step = Math.max(0, Math.min(60, state.step));
  const e = step > 0 ? duel.entries[step - 1] : null;
  const t = totalsAt(step);
  const seat1Bot = e ? botById(e.seat1Bot) : botById(state.botA);
  const seat2Bot = e ? botById(e.seat2Bot) : botById(state.botB);
  const scoreOf = (bot) => bot.id === duel.botA ? t.a : t.b;
  const capOf = (bot) => bot.id === duel.botA ? t.capA : t.capB;
  const finished = step >= 60;
  const verdict = finished
    ? (duel.winner ? `🏆 <b>${esc(nameOf(duel.winner))} wins the duel ${duel.totalA}–${duel.totalB}</b> (half 1 ${duel.halfScores[0].seat1}–${duel.halfScores[0].seat2}, half 2 ${duel.halfScores[1].seat2}–${duel.halfScores[1].seat1} for ${esc(nameOf(duel.botA))})`
      : `🤝 <b>Draw ${duel.totalA}–${duel.totalB}</b>`)
    : e ? `Order ${e.order}/30 · half ${e.half}: <b>${esc(explainEntry(e, nameOf))}</b>`
    : "Press ▶ Play or Step → to reveal the sealed bids order by order.";
  return `<section class="panel">
    <div class="controls">
      <div><label>Bot A</label><select id="botA">${botOptions(state.botA)}</select></div>
      <div><label>Bot B</label><select id="botB">${botOptions(state.botB)}</select></div>
      <div><label>Seed</label><input type="text" id="seed" value="${esc(state.seed)}" size="12"></div>
      <button class="btn primary" id="newDuel">New duel</button>
      <button class="btn" id="playBtn">${state.playing ? "⏸ Pause" : "▶ Play"}</button>
      <button class="btn" id="backBtn" ${step <= 0 ? "disabled" : ""}>← Step back</button>
      <button class="btn" id="fwdBtn" ${finished ? "disabled" : ""}>Step →</button>
      <span class="mut">revealed <b>${step} / 60</b> orders</span>
    </div>
    <div class="versus">
      ${botCard(seat1Bot, "SEAT 1 · wins ties", scoreOf(seat1Bot), capOf(seat1Bot), e?.bidSeat1, e?.validSeat1, e?.winnerSeat === "seat1")}
      <div class="orderbox"><div class="no">${e ? "HALF " + e.half + " · ORDER " + e.order + " / 30" : "READY"}</div>
        <div class="size">${e ? "📦 × " + e.size : "📦"}</div>
        <div class="meta">${e ? `needs <b>${e.size} capacity</b><br>ceiling <b>${e.ceiling} pts</b> · cost <b>${e.cost}</b> (3/unit)<br>valid bid: <b>${e.cost + 1}–${e.ceiling}</b>` : "30 orders await"}</div></div>
      ${botCard(seat2Bot, "SEAT 2", scoreOf(seat2Bot), capOf(seat2Bot), e?.bidSeat2, e?.validSeat2, e?.winnerSeat === "seat2")}
    </div>
    <div class="why">${verdict}</div>
    ${stripHtml(step)}
  </section>`;
}

function replayHtml() {
  const log = runDuel(botById(state.botA), botById(state.botB), state.replaySeed);
  const step = Math.max(1, Math.min(60, state.replayStep));
  const e = log.entries[step - 1];
  const rows = log.entries.map((x, i) => `<tr class="${i === step - 1 ? "cur" : ""}">
    <td>H${x.half} #${x.order}</td><td class="num">${x.size}</td><td class="num">${x.ceiling}</td>
    <td class="num">${x.bidSeat1 ?? "pass"}</td><td class="num">${x.bidSeat2 ?? "pass"}</td>
    <td>${x.winnerBot ? esc(nameOf(x.winnerBot)) + " +" + x.profit : "nobody"}</td>
    <td class="small mut">${esc(x.why)}</td></tr>`).join("");
  return `<section class="panel">
    <h2>↺ Replay — reopen any duel from its seed</h2>
    <div class="grid2">
      <div><div class="mut small">SEED</div><div class="bigseed">${esc(log.seed)}</div>
      <div class="mut small">DUEL-LOG HASH (same seed + bots ⇒ same hash, always)</div>
      <div class="bighash">#${log.hash}</div>
      <p class="mut">${esc(nameOf(log.botA))} vs ${esc(nameOf(log.botB))} · final <b>${log.totalA}–${log.totalB}</b>
      ${log.winner ? "· 🏆 " + esc(nameOf(log.winner)) : "· draw"} · ${SEAT_PRIORITY}</p></div>
      <div>
        <div class="controls">
          <div><label>Bot A</label><select id="botA">${botOptions(state.botA)}</select></div>
          <div><label>Bot B</label><select id="botB">${botOptions(state.botB)}</select></div>
          <div><label>Replay seed</label><input type="text" id="replaySeed" value="${esc(state.replaySeed)}" size="12"></div>
          <button class="btn primary" id="openReplay">Open replay</button>
        </div>
        <h3>Stepped to half ${e.half}, order ${e.order}/30 — why?</h3>
        <div class="why">${esc(explainEntry(e, nameOf))}<br>
        <span class="small">capacity after: seat 1 <b>${e.capacitySeat1}</b> · seat 2 <b>${e.capacitySeat2}</b> ·
        half score seat 1 <b>${e.scoreSeat1}</b> · seat 2 <b>${e.scoreSeat2}</b></span></div>
        <div class="controls" style="margin-top:10px">
          <button class="btn" id="rBack" ${step <= 1 ? "disabled" : ""}>← Prev order</button>
          <button class="btn" id="rFwd" ${step >= 60 ? "disabled" : ""}>Next order →</button>
          <span class="mut">entry <b>${step} / 60</b></span></div>
        <input type="range" id="rSlider" min="1" max="60" value="${step}">
      </div>
    </div>
    <div class="scroll" style="margin-top:12px"><table>
      <tr><th>Order</th><th class="num">Size</th><th class="num">Ceiling</th><th class="num">Seat 1 bid</th>
      <th class="num">Seat 2 bid</th><th>Winner</th><th>Why won / lost</th></tr>${rows}</table></div>
  </section>`;
}
function leaderboardHtml() {
  const { rows, seeds } = runRoundRobin(BUILT_IN_BOTS);
  const body = rows.map((r, i) => `<tr>
    <td class="${i === 0 ? "rank1" : ""}">${i + 1}${i === 0 ? " 🏆" : ""}</td>
    <td><span class="dot" style="background:${r.bot.color}"></span><b>${esc(botLabel(r.bot))}</b>
      <div class="small mut">${esc(r.bot.blurb)}</div></td>
    <td class="num">${r.played}</td><td class="num">${r.wins}</td><td class="num">${r.draws}</td>
    <td class="num">${r.losses}</td><td class="num"><b>${r.points}</b></td>
    <td class="num">${r.averageScore.toFixed(1)}</td>
    <td class="num">${r.scoreFor - r.scoreAgainst >= 0 ? "+" : ""}${r.scoreFor - r.scoreAgainst}</td></tr>`).join("");
  return `<section class="panel">
    <h2>🏆 Leaderboard — round-robin of all built-in bots</h2>
    <p class="mut">Every pair, both seat orders, seeds ${seeds.map(esc).join(", ")} ·
    each duel = 30 orders × 2 halves (seats swapped) · league points 3 win / 1 draw / 0 loss.</p>
    <table><tr><th>#</th><th>Bot</th><th class="num">Played</th><th class="num">W</th><th class="num">D</th>
    <th class="num">L</th><th class="num">League pts</th><th class="num">Avg score</th><th class="num">Score diff</th></tr>
    ${body}</table>
    <p class="small mut">Deterministic: re-opening this page recomputes the identical table from the same seeds.
    Pick any pair in the Arena with a league seed to watch a counted duel.</p>
  </section>`;
}

function compareHtml() {
  const opponents = COMPARE_OPPONENT_IDS.map(botById);
  const cmp = compareBotVersions(botById(state.cmpX), botById(state.cmpY), opponents);
  const rows = cmp.perOpponent.map((r) => `<tr>
    <td><span class="dot" style="background:${r.opponent.color}"></span><b>${esc(botLabel(r.opponent))}</b></td>
    <td class="num">${r.scoreX} <span class="mut">(${r.oppVsX})</span></td>
    <td class="num">${r.scoreY} <span class="mut">(${r.oppVsY})</span></td>
    <td class="num ${r.diff >= 0 ? "diffpos" : "diffneg"}">${r.diff >= 0 ? "+" : ""}${r.diff}</td></tr>`).join("");
  const changed = cmp.changedOrders.slice(0, 14).map((c) => `<tr>
    <td>${esc(c.opponent)}</td><td class="small">${esc(c.seed)}</td><td>H${c.half} #${c.order}</td>
    <td class="num">${c.size} / ${c.ceiling}</td><td>${esc(c.outcomeX)}</td><td><b>${esc(c.outcomeY)}</b></td></tr>`).join("");
  return `<section class="panel">
    <h2>⇄ Version comparison — same opponents, same seeds</h2>
    <div class="controls">
      <div><label>Version X</label><select id="cmpX">${botOptions(state.cmpX, VERSIONED_BOTS)}</select></div>
      <div><label>Version Y</label><select id="cmpY">${botOptions(state.cmpY, VERSIONED_BOTS)}</select></div>
      <span class="mut">vs ${opponents.map((o) => esc(o.name)).join(", ")} · seeds ${cmp.seeds.map(esc).join(", ")}</span>
    </div>
    <div class="why" style="margin-top:12px"><b>${esc(botLabel(cmp.versionY))}</b> scores
      <b>${cmp.totalY}</b> vs <b>${esc(botLabel(cmp.versionX))}</b> <b>${cmp.totalX}</b> —
      difference <span class="${cmp.diff >= 0 ? "diffpos" : "diffneg"}">${cmp.diff >= 0 ? "+" : ""}${cmp.diff} pts</span>
      · duel wins X ${cmp.winsX} · Y ${cmp.winsY} · ${cmp.changedOrders.length} orders changed outcome</div>
    <table style="margin-top:10px"><tr><th>Opponent</th>
      <th class="num">${esc(botLabel(cmp.versionX))} (opp)</th>
      <th class="num">${esc(botLabel(cmp.versionY))} (opp)</th><th class="num">Diff Y−X</th></tr>${rows}</table>
    <h3>Orders where the result changed (first ${Math.min(14, cmp.changedOrders.length)} of ${cmp.changedOrders.length})</h3>
    <table><tr><th>Opponent</th><th>Seed</th><th>Order</th><th class="num">Size / ceiling</th>
      <th>${esc(botLabel(cmp.versionX))}</th><th>${esc(botLabel(cmp.versionY))}</th></tr>${changed}</table>
    <div class="grid2" style="margin-top:14px">
      <div><h3>{ } Developer: bot interface</h3><pre>${esc(BOT_INTERFACE_EXAMPLE)}</pre></div>
      <div><h3>Duel-log JSON export / import</h3>
        <p class="mut small">Export the current arena duel (seed ${esc(duel.seed)}, hash #${duel.hash}) or
        import a log on the Developer tab — import re-runs the duel and verifies the hash.</p>
        <button class="btn" id="exportBtn">⬇ Export duel log JSON</button>
        <button class="btn" data-screen="developer">Open developer page →</button></div>
    </div>
  </section>`;
}
function developerHtml() {
  return `<section class="panel">
    <h2>{ } Developer page — write a bot, move duel logs as JSON</h2>
    <div class="grid2">
      <div><h3>Bot interface</h3><pre>${esc(BOT_INTERFACE_EXAMPLE)}</pre>
        <p class="mut small">Add your bot object to <b>game/src/bots.js</b> and to BUILT_IN_BOTS;
        it appears in every picker, the leaderboard and comparisons. state.rng is a seeded
        random stream, so even a random bot replays identically from the duel seed.
        A bid must be a whole number with cost &lt; bid ≤ ceiling and capacityLeft ≥ size;
        anything else (or null) is a pass. Lowest valid bid wins; ${SEAT_PRIORITY}.</p></div>
      <div><h3>Export full duel log</h3>
        <p class="mut small">Current arena duel: ${esc(nameOf(duel.botA))} vs ${esc(nameOf(duel.botB))},
        seed ${esc(duel.seed)}, hash #${duel.hash}, ${duel.entries.length} entries.</p>
        <button class="btn primary" id="exportBtn">⬇ Download duel-log JSON</button>
        <h3>Import &amp; verify a duel log</h3>
        <textarea id="importText" rows="7" style="width:100%" placeholder="Paste a botarena-duel/v1 JSON log…">${esc(state.importText)}</textarea>
        <div class="controls" style="margin-top:8px">
          <button class="btn" id="importBtn">Import &amp; verify hash</button>
          <input type="file" id="importFile" accept=".json,application/json">
        </div>
        ${state.importMsg ? `<div class="why">${state.importMsg}</div>` : ""}
        <h3>Log preview</h3><pre class="scroll">${esc(exportDuelLogJson(duel).slice(0, 1400))}…</pre>
      </div>
    </div>
  </section>`;
}
function render() {
  duel = runDuel(botById(state.botA), botById(state.botB), state.seed);
  const screens = { arena: arenaHtml, replay: replayHtml, leaderboard: leaderboardHtml,
    compare: compareHtml, developer: developerHtml };
  app.innerHTML = headerHtml() + (screens[state.screen] || arenaHtml)() +
    `<footer>BotArena · deterministic sealed-bid duels · same seed + same bots = same log hash #${duel.hash} · no network, all local</footer>`;
  wire();
}
function stopPlaying() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }
function wire() {
  app.querySelectorAll("[data-screen]").forEach((b) => b.onclick = () => {
    stopPlaying(); state.screen = b.dataset.screen; render();
  });
  const on = (id, fn) => { const el = document.getElementById(id); if (el) fn(el); };
  on("botA", (el) => el.onchange = () => { state.botA = el.value; state.step = 0; render(); });
  on("botB", (el) => el.onchange = () => { state.botB = el.value; state.step = 0; render(); });
  on("newDuel", (el) => el.onclick = () => {
    state.seed = document.getElementById("seed").value.trim() || "arena-42";
    state.replaySeed = state.seed; state.step = 0; stopPlaying(); render();
  });
  on("playBtn", (el) => el.onclick = () => {
    if (state.playing) { stopPlaying(); render(); return; }
    if (state.step >= 60) state.step = 0;
    state.playing = true;
    state.timer = setInterval(() => {
      state.step++;
      if (state.step >= 60) stopPlaying();
      render();
    }, 650);
    render();
  });
  on("backBtn", (el) => el.onclick = () => { stopPlaying(); state.step = Math.max(0, state.step - 1); render(); });
  on("fwdBtn", (el) => el.onclick = () => { stopPlaying(); state.step = Math.min(60, state.step + 1); render(); });
  on("openReplay", (el) => el.onclick = () => {
    state.replaySeed = document.getElementById("replaySeed").value.trim() || "arena-42";
    state.seed = state.replaySeed; state.replayStep = 1; render();
  });
  on("rBack", (el) => el.onclick = () => { state.replayStep = Math.max(1, state.replayStep - 1); render(); });
  on("rFwd", (el) => el.onclick = () => { state.replayStep = Math.min(60, state.replayStep + 1); render(); });
  on("rSlider", (el) => el.oninput = () => { state.replayStep = Number(el.value); render(); });
  on("cmpX", (el) => el.onchange = () => { state.cmpX = el.value; render(); });
  on("cmpY", (el) => el.onchange = () => { state.cmpY = el.value; render(); });
  on("exportBtn", (el) => el.onclick = () => downloadDuelLog(duel));
  on("importBtn", (el) => el.onclick = () => {
    state.importText = document.getElementById("importText").value;
    const result = importDuelLogJson(state.importText);
    state.importMsg = result.ok
      ? `✅ Imported seed <b>${esc(result.log.seed)}</b> hash #${result.log.hash} — ` +
        (result.reproduced ? "re-running the duel reproduces it exactly." : "hash valid, bots differ from built-ins.")
      : "⛔ " + esc(result.error);
    if (result.ok) { state.seed = result.log.seed; state.replaySeed = result.log.seed; }
    render();
  });
  on("importFile", (el) => el.onchange = async () => {
    const file = el.files[0]; if (!file) return;
    state.importText = await file.text();
    document.getElementById("importBtn").click();
  });
}
render();
