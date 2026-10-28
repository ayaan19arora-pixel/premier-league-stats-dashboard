// Downloads FPL player data into data/raw/fpl/. Run with: npm run fetch:fpl
//
// - Past seasons come from the community archive vaastav/Fantasy-Premier-League:
//   end-of-season player lists, fixtures (with difficulty ratings) and the
//   match-by-match player stats (gws/merged_gw.csv).
// - The current season comes from the live FPL API (no key needed): the player
//   list, the fixture list, and each player's match history.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FPL_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "data",
  "raw",
  "fpl"
);

const ARCHIVE_BASE =
  "https://raw.githubusercontent.com/vaastav/Fantasy-Premier-League/master/data";
const ARCHIVE_SEASONS = ["2024-25", "2025-26"];
const ARCHIVE_FILES = [
  "players_raw.csv",
  "player_idlist.csv",
  "teams.csv",
  "fixtures.csv",
  "gws/merged_gw.csv",
];

const LIVE_SEASON = "2026-27";
const LIVE_BASE = "https://fantasy.premierleague.com/api";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// GET with a few retries for rate limits and temporary server errors.
async function get(url, tries = 4) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url);
    if (res.ok) return res.text();
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt === tries) throw new Error(`${url} returned ${res.status}`);
    await sleep(2000 * attempt);
  }
}

async function save(file, body) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body);
  console.log(`  ${path.relative(FPL_DIR, file)} (${(body.length / 1024).toFixed(0)} KB)`);
}

console.log("Downloading to data/raw/fpl/:");

for (const season of ARCHIVE_SEASONS) {
  for (const name of ARCHIVE_FILES) {
    await save(path.join(FPL_DIR, season, name), await get(`${ARCHIVE_BASE}/${season}/${name}`));
  }
}

// Live season
const bootstrapText = await get(`${LIVE_BASE}/bootstrap-static/`);
await save(path.join(FPL_DIR, `bootstrap-static_${LIVE_SEASON}.json`), bootstrapText);
await save(path.join(FPL_DIR, `fixtures_${LIVE_SEASON}.json`), await get(`${LIVE_BASE}/fixtures/`));

// Match history for every player who has played this season. One request each.
const players = JSON.parse(bootstrapText).elements.filter((p) => p.minutes > 0);
console.log(`  fetching match history for ${players.length} players...`);
const summaries = {};
for (const [i, p] of players.entries()) {
  const body = JSON.parse(await get(`${LIVE_BASE}/element-summary/${p.id}/`));
  summaries[p.id] = body.history;
  if ((i + 1) % 100 === 0) console.log(`    ${i + 1}/${players.length}`);
  await sleep(250);
}
await save(path.join(FPL_DIR, `element-summaries_${LIVE_SEASON}.json`), JSON.stringify(summaries));
console.log("Done.");
