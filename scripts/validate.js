// Sanity checks on data/clean/ and data/computed/. Exits with an error if
// anything is off. Run with: npm run validate

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
const read = async (dir, name) => JSON.parse(await readFile(path.join(DATA, dir, `${name}.json`), "utf8"));
const clean = (name) => read("clean", name);
const computed = (name) => read("computed", name);

const [teams, matches, standings, squads, coaches, referees, scorers, scorersFd] = await Promise.all(
  ["teams", "matches", "standings", "squads", "coaches", "referees", "top_scorers", "scorers_footballdata"].map(clean)
);
const [playerStats, playerSeasons, players, transfers, difficulty, strength] = await Promise.all(
  ["player_stats", "player_seasons", "players", "transfers", "fixture_difficulty", "team_strength"].map(clean)
);
const seasons = [...new Set(matches.map((m) => m.season))].sort();
const playerMatches = Object.fromEntries(
  await Promise.all(seasons.map(async (s) => [s, await clean(`player_matches_${s}`)]))
);
const [positions, form, teamStats, streaks, headToHead, records, fixtureRun] = await Promise.all(
  ["position_by_matchday", "form", "team_season_stats", "streaks", "head_to_head", "records", "fixture_run"].map(computed)
);

let failures = 0;
const check = (ok, message) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${message}`);
  if (!ok) failures++;
};
const info = (message) => console.log(`INFO  ${message}`);
const unique = (list) => new Set(list).size === list.length;

const teamIds = new Set(teams.map((t) => t.id));
const matchById = new Map(matches.map((m) => [m.id, m]));

// ---------- tables that cover all seasons ----------

console.log("All seasons");
check(unique(matches.map((m) => m.id)), "no duplicate match ids");
check(matches.every((m) => teamIds.has(m.homeTeamId) && teamIds.has(m.awayTeamId)), "every match team exists in teams.json");
check(matches.filter((m) => m.finished).every((m) => m.homeGoals !== null && m.awayGoals !== null), "every finished match has a score");
const refereeIds = new Set(referees.map((r) => r.id));
check(matches.every((m) => m.refereeId === null || refereeIds.has(m.refereeId)), "every match referee exists in referees.json");
check(squads.every((p) => teamIds.has(p.teamId)), "every squad player's team exists in teams.json");
check(unique(squads.map((p) => `${p.season}-${p.teamId}-${p.playerId}`)), "no duplicate players within a team and season in squads");
info(`${squads.filter((p) => !p.positionGroup).length} squad players have no position (shown as unknown)`);

// players.json
check(unique(players.map((p) => p.fplCode)), "players.json has one row per person");
check(players.every((p) => p.photoUrl && p.photoUrlFallback), "every person has photo URLs");
check(players.filter((p) => p.inPremierLeague).every((p) => teamIds.has(p.currentTeamId)), "every current player has a valid current club");
const played = players.filter((p) => p.minutes > 0);
info(`${played.filter((p) => !p.playerId).length}/${played.length} players with minutes have no football-data id (their stats are kept, linked by FPL code)`);
info(`${played.filter((p) => !p.dateOfBirth).length}/${played.length} players with minutes have no date of birth`);

// player_stats: one row per player per club per season
check(unique(playerStats.map((p) => `${p.season}-${p.fplCode}-${p.teamId}`)), "player_stats has one row per player per club per season");
check(playerStats.every((p) => teamIds.has(p.teamId)), "every player_stats club exists in teams.json");
check(unique(playerSeasons.map((p) => `${p.season}-${p.fplCode}`)), "player_seasons has one row per player per season");
let sumsOk = true;
for (const ps of playerSeasons) {
  const rows = playerStats.filter((r) => r.season === ps.season && r.fplCode === ps.fplCode);
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  if (sum("minutes") !== ps.minutes || sum("goals") !== ps.goals || sum("assists") !== ps.assists || sum("appearances") !== ps.appearances) sumsOk = false;
}
check(sumsOk, "club rows add up to each player's season totals (minutes, goals, assists, appearances)");

// transfers
const moveEvents = transfers.filter((t) => t.type === "transfer");
check(transfers.every((t) => t.fromTeamId === null || teamIds.has(t.fromTeamId)), "every transfer's old club exists in teams.json");
check(transfers.every((t) => t.toTeamId === null || teamIds.has(t.toTeamId)), "every transfer's new club exists in teams.json");
check(moveEvents.every((t) => t.fromTeamId !== t.toTeamId), "no transfer is from a club to itself");
check(
  moveEvents.every((t) => !t.lastMatchForOldClub || !t.firstMatchForNewClub || t.lastMatchForOldClub < t.firstMatchForNewClub),
  "every transfer's last match for the old club is before the first for the new club"
);
check(
  playerStats.filter((p) => p.transferredOut).every((p) => transfers.some((t) => t.fplCode === p.fplCode && t.fromTeamId === p.teamId)),
  "every stint flagged transferredOut has a matching transfer record"
);
info(`${moveEvents.length} club moves, ${transfers.filter((t) => t.type === "left_premier_league").length} departures from the league, ${transfers.filter((t) => t.type === "returned_to_premier_league").length} returns`);

// squads flags
check(
  squads.every((s) => s.playedInPremierLeague === (s.premierLeagueMinutes > 0)),
  "squad flag playedInPremierLeague agrees with premierLeagueMinutes"
);
info(`${squads.filter((s) => !s.playedInPremierLeague).length}/${squads.length} squad rows have no Premier League minutes that season (kept, flagged)`);

// fixture difficulty
check(unique(difficulty.map((f) => f.matchId)), "fixture_difficulty has one row per match");
check(difficulty.length === matches.length, "every match has a difficulty rating row");
check(
  difficulty.every((f) => [f.homeDifficulty, f.awayDifficulty].every((d) => Number.isInteger(d) && d >= 1 && d <= 5)),
  "all difficulty ratings are whole numbers from 1 to 5"
);
check(strength.length === teams.reduce((s, t) => s + t.seasons.length, 0), "a strength rating for every club in every season");

// ---------- one season at a time ----------

for (const season of seasons) {
  const seasonMatches = matches.filter((m) => m.season === season);
  const finished = seasonMatches.filter((m) => m.finished);
  const total = standings.filter((s) => s.season === season && s.type === "total");
  const complete = finished.length === seasonMatches.length;

  console.log(`\nSeason ${season} (${finished.length}/${seasonMatches.length} played)`);
  check(teams.filter((t) => t.seasons.includes(season)).length === 20, "20 teams");
  check(seasonMatches.length === 380, "380 matches scheduled");
  check(total.length === 20, "20 rows in the standings table");
  check(coaches.filter((c) => c.season === season).length === 20, "one coach for each of the 20 teams");
  check(finished.every((m) => m.refereeId !== null), "every finished match has a referee");
  if (complete) check(finished.length === 380, "all 380 matches finished");
  check(total.every((r) => r.points === 3 * r.won + r.drawn), "points = 3 x wins + draws for every team");
  check(
    total.reduce((s, r) => s + r.goalsFor, 0) === total.reduce((s, r) => s + r.goalsAgainst, 0),
    "total goals for = total goals against"
  );

  // Rebuild the table from match results and compare with the API's table.
  const rebuilt = new Map();
  const row = (id) => rebuilt.get(id) ?? rebuilt.set(id, { played: 0, points: 0, gf: 0, ga: 0 }).get(id);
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
  check(mismatches.length === 0, `standings match a table rebuilt from match results${mismatches.length ? ` (${mismatches.length} teams differ)` : ""}`);

  // Player match rows
  const pm = playerMatches[season];
  check(unique(pm.map((r) => `${r.matchId}-${r.fplCode}`)), "no player appears twice in the same match");
  check(
    pm.every((r) => {
      const m = matchById.get(r.matchId);
      return m && m.season === season && m.finished &&
        [m.homeTeamId, m.awayTeamId].includes(r.teamId) && [m.homeTeamId, m.awayTeamId].includes(r.opponentId) && r.teamId !== r.opponentId;
    }),
    "every player match row points to a finished match between the right clubs"
  );
  const byMatch = new Map();
  for (const r of pm) {
    const o = byMatch.get(r.matchId) ?? { [true]: { g: 0, og: 0 }, [false]: { g: 0, og: 0 } };
    o[r.home].g += r.goals; o[r.home].og += r.ownGoals;
    byMatch.set(r.matchId, o);
  }
  const badScores = finished.filter((m) => {
    const o = byMatch.get(m.id);
    return !o || o[true].g + o[false].og !== m.homeGoals || o[false].g + o[true].og !== m.awayGoals;
  });
  check(badScores.length === 0, `goals and own goals by player add up to the score of every match${badScores.length ? ` (${badScores.length} differ)` : ""}`);

  // Each club's player goals (split by club) + opponents' own goals = goals for
  const off = total.filter((r) => {
    const goals = playerStats.filter((p) => p.season === season && p.teamId === r.teamId).reduce((s, p) => s + p.goals, 0);
    const ogs = pm.filter((x) => x.opponentId === r.teamId).reduce((s, x) => s + x.ownGoals, 0);
    return goals + ogs !== r.goalsFor;
  });
  check(off.length === 0, `each club's player goals + opponents' own goals = its goals for${off.length ? ` (${off.length} clubs differ)` : ""}`);

  // Scorers
  const list = scorers.filter((s) => s.season === season);
  check(list.every((s, i) => s.rank === i + 1 && (i === 0 || list[i - 1].goals >= s.goals)), "top scorers are ranked by goals");
  const goalSum = list.reduce((s, x) => s + x.goals, 0);
  const ownGoals = playerSeasons.filter((p) => p.season === season).reduce((s, p) => s + p.ownGoals, 0);
  check(goalSum + ownGoals === total.reduce((s, r) => s + r.goalsFor, 0), "all goalscorers' goals + own goals = every goal scored in the league");
  const fdDiff = list.filter((s) => s.goalsMatchFootballData === false);
  info(`${fdDiff.length} scorers differ from football-data.org's count: ${fdDiff.map((s) => `${s.displayName} ${s.goals} vs ${s.goalsFootballData}`).join(", ") || "none"}`);
  const fdTop = scorersFd.filter((s) => s.season === season);
  check(fdTop.filter((f) => !list.some((s) => s.playerId === f.playerId || s.goalsFootballData === f.goals && s.teamIds.includes(f.teamId))).length <= 1,
    "football-data.org's top scorers are all found in ours");

  // Fixture difficulty
  check(difficulty.filter((f) => f.season === season).length === 380, "380 fixtures with a difficulty rating");

  // ---- computed stats ----
  const lastDay = Math.max(...finished.map((m) => m.matchday));
  const finalTable = positions.filter((p) => p.season === season && p.matchday === lastDay);
  const lastDayComplete = finalTable[0].matchdayComplete;
  const statsMatch = total.every((r) => {
    const p = finalTable.find((x) => x.teamId === r.teamId);
    return p && p.points === r.points && p.gf === r.goalsFor && p.ga === r.goalsAgainst && p.played === r.played;
  });
  check(statsMatch, `table after matchday ${lastDay} has the same points and goals as the standings`);
  if (lastDayComplete) {
    const posDiff = total.filter((r) => finalTable.find((x) => x.teamId === r.teamId).position !== r.position).length;
    check(posDiff === 0, `positions after matchday ${lastDay} match the standings${posDiff ? ` (${posDiff} differ)` : ""}`);
  }
  check(positions.filter((p) => p.season === season).every((p) => p.position >= 1 && p.position <= 20), "positions are between 1 and 20");

  const formMismatch = total.filter((r) => {
    const f = form.find((x) => x.season === season && x.teamId === r.teamId && x.type === "total");
    return f.form.join() !== r.form.join();
  });
  check(formMismatch.length === 0, `computed form matches the API's form for every team${formMismatch.length ? ` (${formMismatch.length} differ)` : ""}`);

  const ts = teamStats.filter((t) => t.season === season);
  check(ts.every((t) => t.won + t.drawn + t.lost === t.played && t.home.played + t.away.played === t.played), "team season stats: results add up to games played");
  check(
    ts.every((t) => { const r = total.find((x) => x.teamId === t.teamId); return t.points === r.points && t.gf === r.goalsFor && t.ga === r.goalsAgainst; }),
    "team season stats agree with the standings on points and goals"
  );
  check(ts.every((t) => t.firstHalf.gf + t.secondHalf.gf === t.gf && t.firstHalf.ga + t.secondHalf.ga === t.ga), "first-half + second-half goals = total goals");
  check(
    streaks.filter((s) => s.season === season).every((s) => s.win.longest >= s.win.current && s.unbeaten.longest >= s.win.longest && s.cleanSheet.longest <= s.played),
    "streak lengths are consistent"
  );
}

check(headToHead.reduce((s, p) => s + p.played, 0) === matches.filter((m) => m.finished).length, "head-to-head meetings add up to all finished matches");
check(headToHead.every((p) => p.teamAWins + p.draws + p.teamBWins === p.played), "head-to-head results add up for every pairing");
check(records.every((r) => r.homeWinPercent + r.drawPercent + r.awayWinPercent > 99.9 && r.homeWinPercent + r.drawPercent + r.awayWinPercent < 100.1), "league result percentages add up to 100");
check(fixtureRun.every((r) => r.next.length <= 5 && r.next.every((f) => f.difficulty >= 1 && f.difficulty <= 5)), "upcoming fixture runs have valid difficulty ratings");
check(fixtureRun.every((r) => r.remaining === 38 - teamStats.find((t) => t.season === r.season && t.teamId === r.teamId).played), "remaining fixtures = 38 - games played");

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
