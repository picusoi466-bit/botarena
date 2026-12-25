// league-and-compare.js — the round-robin leaderboard and the bot version
// comparison. Both are pure aggregations over runDuel (duel-engine.js)
// on the fixed seed sets below, so the table and the comparison are
// identical on every load and any counted duel can be replayed by seed.
import { runDuel } from "./duel-engine.js";

export const LEAGUE_SEEDS = ["league-11", "league-42", "league-97"];
export const COMPARE_SEEDS = ["compare-7", "compare-23", "compare-58", "compare-91", "compare-140"];
export const COMPARE_OPPONENT_IDS = ["sprint", "marge", "jaeger"];

// runRoundRobin(bots): every pair, both seat orders, LEAGUE_SEEDS each.
// A duel already swaps seats between halves; running (A,B) and (B,A) also swaps who opens.
export function runRoundRobin(bots) {
  const table = new Map(bots.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0,
  }]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = 0; j < bots.length; j++) {
      if (i === j) continue;
      for (const seed of LEAGUE_SEEDS) {
        const log = runDuel(bots[i], bots[j], seed);
        duels.push(log);
        const rowA = table.get(bots[i].id), rowB = table.get(bots[j].id);
        rowA.played++; rowB.played++;
        rowA.scoreFor += log.totalA; rowA.scoreAgainst += log.totalB;
        rowB.scoreFor += log.totalB; rowB.scoreAgainst += log.totalA;
        if (log.winner === bots[i].id) { rowA.wins++; rowB.losses++; rowA.points += 3; }
        else if (log.winner === bots[j].id) { rowB.wins++; rowA.losses++; rowB.points += 3; }
        else { rowA.draws++; rowB.draws++; rowA.points += 1; rowB.points += 1; }
      }
    }
  }
  // Rank by league points, then by score difference as the tiebreak.
  const rows = [...table.values()].sort((a, b) =>
    b.points - a.points || (b.scoreFor - b.scoreAgainst) - (a.scoreFor - a.scoreAgainst));
  for (const row of rows) row.averageScore = row.played ? row.scoreFor / row.played : 0;
  return { rows, duels, seeds: LEAGUE_SEEDS };
}

// compareBotVersions(versionX, versionY, opponents): same opponents, same seeds for both.
// Returns per-opponent totals plus every order whose winner or profit changed.
export function compareBotVersions(versionX, versionY, opponents) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0, draws = 0;
  for (const opponent of opponents) {
    let scoreX = 0, scoreY = 0, oppVsX = 0, oppVsY = 0;
    for (const seed of COMPARE_SEEDS) {
      const logX = runDuel(versionX, opponent, seed);
      const logY = runDuel(versionY, opponent, seed);
      scoreX += logX.totalA; oppVsX += logX.totalB;
      scoreY += logY.totalA; oppVsY += logY.totalB;
      if (logX.winner === versionX.id) winsX++; else if (!logX.winner) draws++;
      if (logY.winner === versionY.id) winsY++; else if (!logY.winner) draws++;
      for (let k = 0; k < logX.entries.length; k++) {
        const ex = logX.entries[k], ey = logY.entries[k];
        const outcomeX = ex.winnerBot === versionX.id ? "won +" + ex.profit
          : ex.winnerBot ? "lost to " + opponent.name : "nobody";
        const outcomeY = ey.winnerBot === versionY.id ? "won +" + ey.profit
          : ey.winnerBot ? "lost to " + opponent.name : "nobody";
        if (outcomeX !== outcomeY) {
          changedOrders.push({
            opponent: opponent.name, seed, half: ex.half, order: ex.order,
            size: ex.size, ceiling: ex.ceiling, outcomeX, outcomeY,
          });
        }
      }
    }
    totalX += scoreX; totalY += scoreY;
    perOpponent.push({ opponent, scoreX, scoreY, oppVsX, oppVsY, diff: scoreY - scoreX });
  }
  return {
    versionX, versionY, opponents, seeds: COMPARE_SEEDS, perOpponent,
    totalX, totalY, diff: totalY - totalX, winsX, winsY, draws, changedOrders,
  };
}
