// Computes extra stats from the clean tables into data/computed/.
// Run with: npm run compute (after npm run clean)
//
// Outputs
//   position_by_matchday.json  the league table after every matchday
//   form.json                  last 5 results per team (overall, home, away)
//   team_season_stats.json     clean sheets, halves, comebacks, home/away splits...
//   streaks.json               longest and current streaks per team per season
//   head_to_head.json          every pairing of clubs and their meetings
//   records.json               league summary and biggest wins per season
//   fixture_run.json           each club's next fixtures with FPL difficulty
//
// "matchday" is the league's scheduled round (1-38). A club with a postponed
// match has played fewer games than the matchday number.
// Form lists are newest result first, the same as the API's own form string.

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { COMPUTED_DIR, readClean } from "./lib/fpl.js";

const r2 = (n) => Math.round(n * 100) / 100;

const teams = await readClean("teams");
const matches = await readClean("matches");
const fixtures = await readClean("fixture_difficulty");
const seasons = [...new Set(matches.map((m) => m.season))].sort();
const teamIdsIn = (season) => teams.filter((t) => t.seasons.includes(season)).map((t) => t.id);

// One row per team per finished match, from that team's point of view.
const results = [];
for (const m of matches.filter((x) => x.finished)) {
  for (const home of [true, false]) {
    const gf = home ? m.homeGoals : m.awayGoals;
    const ga = home ? m.awayGoals : m.homeGoals;
    results.push({
      season: m.season,
      matchId: m.id,
      matchday: m.matchday,
      date: m.date,
      teamId: home ? m.homeTeamId : m.awayTeamId,
      opponentId: home ? m.awayTeamId : m.homeTeamId,
      home,
      gf,
      ga,
      htGf: home ? m.halfTimeHome : m.halfTimeAway,
      htGa: home ? m.halfTimeAway : m.halfTimeHome,
      result: gf > ga ? "W" : gf < ga ? "L" : "D",
      points: gf > ga ? 3 : gf === ga ? 1 : 0,
    });
  }
}
results.sort((a, b) => a.date.localeCompare(b.date) || a.matchId - b.matchId);
const resultsFor = (season, teamId) => results.filter((r) => r.season === season && r.teamId === teamId);

// ---------- league table after each matchday ----------

function positionByMatchday() {
  const rows = [];
  for (const season of seasons) {
    const finishedDays = matches.filter((m) => m.season === season && m.finished).map((m) => m.matchday);
    const lastDay = Math.max(...finishedDays);
    for (let day = 1; day <= lastDay; day++) {
      const dayMatches = matches.filter((m) => m.season === season && m.matchday === day);
      const complete = dayMatches.every((m) => m.finished);
      const table = teamIdsIn(season).map((teamId) => {
        const played = results.filter((r) => r.season === season && r.teamId === teamId && r.matchday <= day);
        const t = {
          season, matchday: day, teamId, played: played.length,
          won: played.filter((r) => r.result === "W").length,
          drawn: played.filter((r) => r.result === "D").length,
          lost: played.filter((r) => r.result === "L").length,
          gf: played.reduce((s, r) => s + r.gf, 0),
          ga: played.reduce((s, r) => s + r.ga, 0),
        };
        t.gd = t.gf - t.ga;
        t.points = t.won * 3 + t.drawn;
        return t;
      });
      // Points, then goal difference, then goals scored.
      table.sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf || a.teamId - b.teamId);
      table.forEach((t, i) => rows.push({ ...t, position: i + 1, matchdayComplete: complete }));
    }
  }
  return rows;
}

// ---------- form ----------

function form() {
  const rows = [];
  for (const season of seasons) {
    for (const teamId of teamIdsIn(season)) {
      const all = resultsFor(season, teamId);
      for (const [type, list] of [
        ["total", all],
        ["home", all.filter((r) => r.home)],
        ["away", all.filter((r) => !r.home)],
      ]) {
        const last = list.slice(-5).reverse();
        rows.push({
          season, teamId, type,
          form: last.map((r) => r.result),
          points: last.reduce((s, r) => s + r.points, 0),
          matchIds: last.map((r) => r.matchId),
        });
      }
    }
  }
  return rows;
}

// ---------- team season stats ----------

const split = (list) => {
  const o = { played: list.length, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 };
  for (const r of list) {
    o[{ W: "won", D: "drawn", L: "lost" }[r.result]]++;
    o.gf += r.gf; o.ga += r.ga; o.points += r.points;
  }
  return o;
};

function teamSeasonStats() {
  const rows = [];
  for (const season of seasons) {
    for (const teamId of teamIdsIn(season)) {
      const list = resultsFor(season, teamId);
      const total = split(list);
      const home = split(list.filter((r) => r.home));
      const away = split(list.filter((r) => !r.home));
      const n = list.length || 1;
      const by = (fn) => list.filter(fn).length;
      const ht = (fn) => list.filter(fn);

      const leading = ht((r) => r.htGf > r.htGa);
      const trailing = ht((r) => r.htGf < r.htGa);
      const drawing = ht((r) => r.htGf === r.htGa);
      const margin = (r) => r.gf - r.ga;
      const best = [...list].sort((a, b) => margin(b) - margin(a) || b.gf - a.gf)[0];
      const worst = [...list].sort((a, b) => margin(a) - margin(b) || b.ga - a.ga)[0];
      const pick = (r) => (r ? { matchId: r.matchId, opponentId: r.opponentId, home: r.home, gf: r.gf, ga: r.ga } : null);

      rows.push({
        season, teamId,
        played: total.played, won: total.won, drawn: total.drawn, lost: total.lost,
        points: total.points, pointsPerGame: r2(total.points / n),
        gf: total.gf, ga: total.ga, gd: total.gf - total.ga,
        goalsForPerGame: r2(total.gf / n), goalsAgainstPerGame: r2(total.ga / n),
        cleanSheets: by((r) => r.ga === 0),
        failedToScore: by((r) => r.gf === 0),
        bothTeamsScored: by((r) => r.gf > 0 && r.ga > 0),
        over2_5Goals: by((r) => r.gf + r.ga > 2),
        home, away,
        homePointsPerGame: r2(home.points / (home.played || 1)),
        awayPointsPerGame: r2(away.points / (away.played || 1)),
        firstHalf: { gf: list.reduce((s, r) => s + r.htGf, 0), ga: list.reduce((s, r) => s + r.htGa, 0) },
        secondHalf: {
          gf: list.reduce((s, r) => s + (r.gf - r.htGf), 0),
          ga: list.reduce((s, r) => s + (r.ga - r.htGa), 0),
        },
        // What happened to the result after each half-time position.
        atHalfTime: {
          leading: leading.length,
          leadingWon: leading.filter((r) => r.result === "W").length,
          leadingDrew: leading.filter((r) => r.result === "D").length,
          leadingLost: leading.filter((r) => r.result === "L").length,
          drawing: drawing.length,
          drawingWon: drawing.filter((r) => r.result === "W").length,
          trailing: trailing.length,
          trailingDrew: trailing.filter((r) => r.result === "D").length,
          trailingWon: trailing.filter((r) => r.result === "W").length,
        },
        pointsFromTrailingAtHalfTime: trailing.reduce((s, r) => s + r.points, 0),
        pointsDroppedFromLeadingAtHalfTime: leading.reduce((s, r) => s + (3 - r.points), 0),
        biggestWin: best && margin(best) > 0 ? pick(best) : null,
        biggestDefeat: worst && margin(worst) < 0 ? pick(worst) : null,
      });
    }
  }
  return rows;
}

// ---------- streaks ----------

function streakOf(list, test) {
  let run = 0, best = 0, bestEnd = -1;
  list.forEach((r, i) => {
    run = test(r) ? run + 1 : 0;
    if (run > best) { best = run; bestEnd = i; }
  });
  return {
    longest: best,
    longestFromMatchId: best ? list[bestEnd - best + 1].matchId : null,
    longestToMatchId: best ? list[bestEnd].matchId : null,
    current: run,
    currentFromMatchId: run ? list[list.length - run].matchId : null,
  };
}

function streaks() {
  const kinds = {
    win: (r) => r.result === "W",
    unbeaten: (r) => r.result !== "L",
    loss: (r) => r.result === "L",
    winless: (r) => r.result !== "W",
    cleanSheet: (r) => r.ga === 0,
    scored: (r) => r.gf > 0,
    failedToScore: (r) => r.gf === 0,
  };
  const rows = [];
  for (const season of seasons) {
    for (const teamId of teamIdsIn(season)) {
      const list = resultsFor(season, teamId);
      rows.push({
        season, teamId, played: list.length,
        ...Object.fromEntries(Object.entries(kinds).map(([k, fn]) => [k, streakOf(list, fn)])),
      });
    }
  }
  return rows;
}

// ---------- head to head ----------

function headToHead() {
  const pairs = new Map();
  for (const m of matches.filter((x) => x.finished)) {
    const [a, b] = m.homeTeamId < m.awayTeamId ? [m.homeTeamId, m.awayTeamId] : [m.awayTeamId, m.homeTeamId];
    const key = `${a}-${b}`;
    const p = pairs.get(key) ?? { teamAId: a, teamBId: b, played: 0, teamAWins: 0, draws: 0, teamBWins: 0, teamAGoals: 0, teamBGoals: 0, meetings: [] };
    const aHome = m.homeTeamId === a;
    const aGoals = aHome ? m.homeGoals : m.awayGoals;
    const bGoals = aHome ? m.awayGoals : m.homeGoals;
    p.played++;
    p.teamAGoals += aGoals; p.teamBGoals += bGoals;
    if (aGoals > bGoals) p.teamAWins++; else if (aGoals < bGoals) p.teamBWins++; else p.draws++;
    p.meetings.push({ matchId: m.id, season: m.season, date: m.date, homeTeamId: m.homeTeamId, homeGoals: m.homeGoals, awayGoals: m.awayGoals });
    pairs.set(key, p);
  }
  return [...pairs.values()]
    .map((p) => ({ ...p, meetings: p.meetings.sort((x, y) => x.date.localeCompare(y.date)) }))
    .sort((x, y) => x.teamAId - y.teamAId || x.teamBId - y.teamBId);
}

// ---------- league records ----------

function records() {
  return seasons.map((season) => {
    const done = matches.filter((m) => m.season === season && m.finished);
    const pct = (n) => r2((100 * n) / done.length);
    const total = (m) => m.homeGoals + m.awayGoals;
    const slim = (m) => ({ matchId: m.id, homeTeamId: m.homeTeamId, awayTeamId: m.awayTeamId, homeGoals: m.homeGoals, awayGoals: m.awayGoals });
    return {
      season,
      matchesPlayed: done.length,
      goals: done.reduce((s, m) => s + total(m), 0),
      goalsPerMatch: r2(done.reduce((s, m) => s + total(m), 0) / done.length),
      homeWinPercent: pct(done.filter((m) => m.result === "H").length),
      drawPercent: pct(done.filter((m) => m.result === "D").length),
      awayWinPercent: pct(done.filter((m) => m.result === "A").length),
      bothTeamsScoredPercent: pct(done.filter((m) => m.homeGoals > 0 && m.awayGoals > 0).length),
      over2_5GoalsPercent: pct(done.filter((m) => total(m) > 2).length),
      goallessDraws: done.filter((m) => total(m) === 0).length,
      biggestWins: [...done].sort((a, b) => Math.abs(b.homeGoals - b.awayGoals) - Math.abs(a.homeGoals - a.awayGoals) || total(b) - total(a)).slice(0, 5).map(slim),
      highestScoring: [...done].sort((a, b) => total(b) - total(a)).slice(0, 5).map(slim),
    };
  });
}

// ---------- upcoming fixtures with difficulty ----------

function fixtureRun() {
  const rows = [];
  for (const season of seasons) {
    const upcoming = fixtures
      .filter((f) => f.season === season && !f.finished)
      .sort((a, b) => a.date.localeCompare(b.date));
    if (!upcoming.length) continue;
    for (const teamId of teamIdsIn(season)) {
      const mine = upcoming
        .filter((f) => f.homeTeamId === teamId || f.awayTeamId === teamId)
        .map((f) => {
          const home = f.homeTeamId === teamId;
          return {
            matchId: f.matchId, gameweek: f.gameweek, date: f.date, home,
            opponentId: home ? f.awayTeamId : f.homeTeamId,
            difficulty: home ? f.homeDifficulty : f.awayDifficulty,
          };
        });
      const avg = (list) => (list.length ? r2(list.reduce((s, f) => s + f.difficulty, 0) / list.length) : null);
      rows.push({
        season, teamId,
        remaining: mine.length,
        averageDifficultyNext5: avg(mine.slice(0, 5)),
        averageDifficultyRemaining: avg(mine),
        next: mine.slice(0, 5),
      });
    }
  }
  return rows;
}

// ---------- write ----------

await mkdir(COMPUTED_DIR, { recursive: true });
const outputs = {
  position_by_matchday: positionByMatchday(),
  form: form(),
  team_season_stats: teamSeasonStats(),
  streaks: streaks(),
  head_to_head: headToHead(),
  records: records(),
  fixture_run: fixtureRun(),
};
console.log("Writing data/computed/:");
for (const [name, data] of Object.entries(outputs)) {
  await writeFile(path.join(COMPUTED_DIR, `${name}.json`), JSON.stringify(data, null, 2));
  console.log(`  ${name}.json: ${data.length} rows`);
}
