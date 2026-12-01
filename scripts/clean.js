// Turns the raw API responses in data/raw/ into small, flat tables in
// data/clean/ that the dashboard can read directly. Run with: npm run clean

import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const RAW_DIR = path.join(ROOT, "data", "raw");
const CLEAN_DIR = path.join(ROOT, "data", "clean");

const SEASONS = [2024, 2025, 2026];

const readRaw = async (name, season) =>
  JSON.parse(await readFile(path.join(RAW_DIR, `${name}_${season}.json`), "utf8"));

const writeClean = async (name, data) => {
  await writeFile(path.join(CLEAN_DIR, `${name}.json`), JSON.stringify(data, null, 2));
  console.log(`  ${name}.json: ${data.length} rows`);
};

// The API uses null for "no value". Counting stats should be 0 instead.
const num = (v) => (typeof v === "number" ? v : 0);

// Teams are identified by id, which is stable across seasons, so no name
// matching is needed. One row per club, with the seasons it played in.
// A few API short names read oddly (a city, or "Brighton Hove"); use the usual ones.
const SHORT_NAME_FIXES = {
  "Brighton Hove": "Brighton",
  "Nottingham": "Nott'm Forest",
  "Wolverhampton": "Wolves",
};

function cleanTeams(rawBySeason) {
  const teams = new Map();
  for (const season of SEASONS) {
    for (const t of rawBySeason[season].teams) {
      const existing = teams.get(t.id);
      if (existing) {
        existing.seasons.push(season);
        continue;
      }
      teams.set(t.id, {
        id: t.id,
        name: t.name,
        shortName: SHORT_NAME_FIXES[t.shortName] ?? t.shortName,
        tla: t.tla,
        crest: t.crest,
        venue: t.venue ?? null,
        founded: t.founded ?? null,
        colors: t.clubColors ? t.clubColors.split("/").map((c) => c.trim()) : [],
        website: t.website ?? null,
        seasons: [season],
      });
    }
  }
  return [...teams.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// The API mixes broad positions ("Midfield") with specific ones ("Left-Back").
// Map them all to four groups; keep the original label as `position`.
const POSITION_GROUPS = {
  Goalkeeper: "GK",
  Defence: "DEF",
  "Centre-Back": "DEF",
  "Left-Back": "DEF",
  "Right-Back": "DEF",
  Midfield: "MID",
  "Central Midfield": "MID",
  "Defensive Midfield": "MID",
  "Attacking Midfield": "MID",
  Offence: "FWD",
  "Left Winger": "FWD",
  "Right Winger": "FWD",
  "Centre-Forward": "FWD",
};

// One row per player per team per season (the squad list at fetch time).
// Some players have no position in the API; their group is null.
function cleanSquads(rawBySeason) {
  const rows = [];
  for (const season of SEASONS) {
    for (const t of rawBySeason[season].teams) {
      for (const p of t.squad ?? []) {
        rows.push({
          season,
          teamId: t.id,
          playerId: p.id,
          name: p.name,
          position: p.position ?? null,
          positionGroup: POSITION_GROUPS[p.position] ?? null,
          dateOfBirth: p.dateOfBirth ?? null,
          nationality: p.nationality ?? null,
        });
      }
    }
  }
  return rows;
}

// One row per team per season: who was the manager.
function cleanCoaches(rawBySeason) {
  const rows = [];
  for (const season of SEASONS) {
    for (const t of rawBySeason[season].teams) {
      if (!t.coach?.id) continue;
      rows.push({
        season,
        teamId: t.id,
        coachId: t.coach.id,
        name: t.coach.name,
        dateOfBirth: t.coach.dateOfBirth ?? null,
        nationality: t.coach.nationality ?? null,
      });
    }
  }
  return rows;
}

// One row per referee, plus how many matches they took in each season.
function cleanReferees(rawBySeason) {
  const refs = new Map();
  for (const season of SEASONS) {
    for (const m of rawBySeason[season].matches) {
      const r = m.referees?.find((x) => x.type === "REFEREE");
      if (!r) continue;
      const entry =
        refs.get(r.id) ??
        refs.set(r.id, { id: r.id, name: r.name, nationality: r.nationality ?? null, matchesBySeason: {} }).get(r.id);
      entry.matchesBySeason[season] = (entry.matchesBySeason[season] ?? 0) + 1;
    }
  }
  return [...refs.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// One flat row per match. Unplayed matches keep null scores and result.
function cleanMatches(rawBySeason) {
  const rows = [];
  for (const season of SEASONS) {
    for (const m of rawBySeason[season].matches) {
      const finished = m.status === "FINISHED";
      const home = finished ? m.score.fullTime.home : null;
      const away = finished ? m.score.fullTime.away : null;
      rows.push({
        id: m.id,
        season,
        matchday: m.matchday,
        date: m.utcDate,
        status: m.status,
        finished,
        homeTeamId: m.homeTeam.id,
        awayTeamId: m.awayTeam.id,
        refereeId: m.referees?.find((x) => x.type === "REFEREE")?.id ?? null,
        homeGoals: home,
        awayGoals: away,
        halfTimeHome: finished ? m.score.halfTime.home : null,
        halfTimeAway: finished ? m.score.halfTime.away : null,
        result: finished ? (home > away ? "H" : home < away ? "A" : "D") : null,
      });
    }
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

// One row per team, per season, per table type (total / home / away).
function cleanStandings(rawBySeason) {
  const rows = [];
  for (const season of SEASONS) {
    for (const group of rawBySeason[season].standings) {
      for (const r of group.table) {
        rows.push({
          season,
          type: group.type.toLowerCase(),
          position: r.position,
          teamId: r.team.id,
          played: r.playedGames,
          won: r.won,
          drawn: r.draw,
          lost: r.lost,
          points: r.points,
          goalsFor: r.goalsFor,
          goalsAgainst: r.goalsAgainst,
          goalDifference: r.goalDifference,
          form: r.form ? r.form.split(",") : [],
        });
      }
    }
  }
  return rows;
}

function cleanScorers(rawBySeason) {
  const rows = [];
  for (const season of SEASONS) {
    rawBySeason[season].scorers.forEach((s, i) => {
      rows.push({
        season,
        rank: i + 1,
        playerId: s.player.id,
        name: s.player.name,
        nationality: s.player.nationality ?? null,
        dateOfBirth: s.player.dateOfBirth ?? null,
        teamId: s.team.id,
        played: num(s.playedMatches),
        goals: num(s.goals),
        assists: num(s.assists),
        penalties: num(s.penalties),
      });
    });
  }
  return rows;
}

async function main() {
  await mkdir(CLEAN_DIR, { recursive: true });

  const raw = { teams: {}, matches: {}, standings: {}, scorers: {} };
  for (const season of SEASONS) {
    for (const name of Object.keys(raw)) {
      raw[name][season] = await readRaw(name, season);
    }
  }

  console.log("Writing data/clean/:");
  await writeClean("teams", cleanTeams(raw.teams));
  await writeClean("matches", cleanMatches(raw.matches));
  await writeClean("standings", cleanStandings(raw.standings));
  await writeClean("scorers_footballdata", cleanScorers(raw.scorers));
  await writeClean("squads", cleanSquads(raw.teams));
  await writeClean("coaches", cleanCoaches(raw.teams));
  await writeClean("referees", cleanReferees(raw.matches));
}

main().catch((err) => {
  console.error("Clean failed:", err.message);
  process.exit(1);
});
