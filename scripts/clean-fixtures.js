// Builds fixture difficulty and team strength tables from the FPL files.
// Run with: npm run clean:fixtures (needs teams.json and matches.json from
// npm run clean, which already runs this step)
//
// Outputs (data/clean/)
//   fixture_difficulty.json  one row per match with FPL's 1-5 difficulty rating
//   team_strength.json       FPL's strength ratings per team per season
//
// Difficulty is how hard FPL rates the match FOR THAT TEAM, from 1 (easiest) to
// 5 (hardest). homeDifficulty is the rating for the home team, awayDifficulty
// for the away team. FPL derives it from its team strength ratings.

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { SEASONS, CLEAN_DIR, readClean, loadFplSeason, buildTeamMap, buildMatchLookup, num, bool } from "./lib/fpl.js";

async function main() {
  const ourTeams = await readClean("teams");
  const matches = await readClean("matches");
  const findMatch = buildMatchLookup(matches);

  const difficulty = [];
  const strength = [];

  for (const [season, folder] of SEASONS) {
    const { teams, fixtures } = await loadFplSeason(folder);
    const teamMap = buildTeamMap(teams, ourTeams);

    for (const f of fixtures) {
      const homeTeamId = teamMap.get(Number(f.team_h));
      const awayTeamId = teamMap.get(Number(f.team_a));
      const match = findMatch(season, homeTeamId, awayTeamId);
      if (!match) throw new Error(`No match found for FPL fixture ${f.id} (${season})`);
      difficulty.push({
        season,
        matchId: match.id,
        fplFixtureId: Number(f.id),
        gameweek: num(f.event),
        date: match.date,
        homeTeamId,
        awayTeamId,
        homeDifficulty: num(f.team_h_difficulty),
        awayDifficulty: num(f.team_a_difficulty),
        finished: match.finished,
      });
    }

    for (const t of teams) {
      strength.push({
        season,
        teamId: teamMap.get(Number(t.id)),
        strength: num(t.strength),
        overallHome: num(t.strength_overall_home),
        overallAway: num(t.strength_overall_away),
        attackHome: num(t.strength_attack_home),
        attackAway: num(t.strength_attack_away),
        defenceHome: num(t.strength_defence_home),
        defenceAway: num(t.strength_defence_away),
      });
    }
    console.log(`  ${season}: ${fixtures.length} fixtures, ${teams.length} team ratings`);
  }

  difficulty.sort((a, b) => a.date.localeCompare(b.date) || a.matchId - b.matchId);
  await writeFile(path.join(CLEAN_DIR, "fixture_difficulty.json"), JSON.stringify(difficulty, null, 2));
  await writeFile(path.join(CLEAN_DIR, "team_strength.json"), JSON.stringify(strength, null, 2));
  console.log(`  fixture_difficulty.json: ${difficulty.length} rows`);
  console.log(`  team_strength.json: ${strength.length} rows`);
}

main().catch((err) => {
  console.error("Clean fixtures failed:", err.message);
  process.exit(1);
});
