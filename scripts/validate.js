// Sanity checks on data/clean/. Exits with an error if anything is off.
// Run with: npm run validate

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CLEAN_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "data",
  "clean"
);
const read = async (name) =>
  JSON.parse(await readFile(path.join(CLEAN_DIR, `${name}.json`), "utf8"));

const [teams, matches, standings, scorers, squads, coaches, referees] = await Promise.all([
  read("teams"),
  read("matches"),
  read("standings"),
  read("top_scorers"),
  read("squads"),
  read("coaches"),
  read("referees"),
]);

let failures = 0;
const check = (ok, message) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${message}`);
  if (!ok) failures++;
};

const teamIds = new Set(teams.map((t) => t.id));
const seasons = [...new Set(matches.map((m) => m.season))].sort();

check(new Set(matches.map((m) => m.id)).size === matches.length, "no duplicate match ids");
check(
  matches.every((m) => teamIds.has(m.homeTeamId) && teamIds.has(m.awayTeamId)),
  "every match team exists in teams.json"
);
check(
  matches.filter((m) => m.finished).every((m) => m.homeGoals !== null && m.awayGoals !== null),
  "every finished match has a score"
);
check(
  scorers.every((s) => teamIds.has(s.teamId)),
  "every top scorer's team exists in teams.json"
);

const refereeIds = new Set(referees.map((r) => r.id));
check(
  matches.every((m) => m.refereeId === null || refereeIds.has(m.refereeId)),
  "every match referee exists in referees.json"
);
check(
  squads.every((p) => teamIds.has(p.teamId)),
  "every squad player's team exists in teams.json"
);
check(
  new Set(squads.map((p) => `${p.season}-${p.teamId}-${p.playerId}`)).size === squads.length,
  "no duplicate players within a team and season"
);
const noGroup = squads.filter((p) => !p.positionGroup);
console.log(`INFO  ${noGroup.length} squad players have no position (shown as unknown)`);

for (const season of seasons) {
  const seasonMatches = matches.filter((m) => m.season === season);
  const finished = seasonMatches.filter((m) => m.finished);
  const total = standings.filter((s) => s.season === season && s.type === "total");
  const complete = finished.length === seasonMatches.length;

  console.log(`\nSeason ${season} (${finished.length}/${seasonMatches.length} played)`);
  check(teams.filter((t) => t.seasons.includes(season)).length === 20, "20 teams");
  check(seasonMatches.length === 380, "380 matches scheduled");
  check(total.length === 20, "20 rows in the standings table");
  check(
    coaches.filter((c) => c.season === season).length === 20,
    "one coach for each of the 20 teams"
  );
  check(
    finished.every((m) => m.refereeId !== null),
    "every finished match has a referee"
  );
  if (complete) check(finished.length === 380, "all 380 matches finished");

  check(
    total.every((r) => r.points === 3 * r.won + r.drawn),
    "points = 3 x wins + draws for every team"
  );
  check(
    total.reduce((s, r) => s + r.goalsFor, 0) === total.reduce((s, r) => s + r.goalsAgainst, 0),
    "total goals for = total goals against"
  );

  // Rebuild the table from match results and compare with the API's table.
  const rebuilt = new Map();
  const row = (id) =>
    rebuilt.get(id) ?? rebuilt.set(id, { played: 0, points: 0, gf: 0, ga: 0 }).get(id);
  for (const m of finished) {
    const h = row(m.homeTeamId);
    const a = row(m.awayTeamId);
    h.played++; a.played++;
    h.gf += m.homeGoals; h.ga += m.awayGoals;
    a.gf += m.awayGoals; a.ga += m.homeGoals;
    if (m.result === "H") h.points += 3;
    else if (m.result === "A") a.points += 3;
    else { h.points++; a.points++; }
  }
  const mismatches = total.filter((r) => {
    const b = rebuilt.get(r.teamId);
    return !b || b.played !== r.played || b.points !== r.points || b.gf !== r.goalsFor || b.ga !== r.goalsAgainst;
  });
  check(
    mismatches.length === 0,
    `standings match a table rebuilt from match results${
      mismatches.length ? ` (${mismatches.length} teams differ)` : ""
    }`
  );
}

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
