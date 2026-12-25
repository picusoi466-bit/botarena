// BotArena entry program (Node 22, standard library only).
//
// What it does, in order:
//   1. sanity-checks that game/index.html exists and screenshots/ holds 3-4 images,
//   2. copies game/ (static browser app, no build step, no network) and
//      screenshots/ beside this file into the output directory,
//   3. writes dossier.json there with the vendored make.fun library, unchanged,
//      so the gate rebuild matches byte for byte.
// Local run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Fail fast with a clear, greppable message before copying anything, so a
// broken entry never produces a half-written output directory.
function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// BotArena ships exactly four screenshots: arena cover, replay, leaderboard, compare.
// Sorted names make the cover (first file) deterministic across rebuilds.
const shots = existsSync(join(here, 'screenshots'))
  ? readdirSync(join(here, 'screenshots')).filter((n) => !n.startsWith('.')).sort()
  : [];
if (shots.length < 3 || shots.length > 4) {
  fail(`screenshots/ holds ${shots.length} images, BotArena needs 3 to 4`);
}
if (!existsSync(join(here, 'game', 'index.html'))) {
  fail('game/index.html is missing');
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`BotArena dossier written: game/ + ${shots.length} screenshots (${shots.join(', ')}), cover ${shots[0]}`);
} catch (err) {
  if (err instanceof DossierError) console.error(`main.ts: no dossier.json written: ${err.message}`);
  throw err;
}
