// Builds the player tables in data/clean/ from the FPL files in data/raw/fpl/.
// Run with: npm run clean:players (after npm run clean has made teams/matches/squads)
//
// Outputs
//   player_matches_<season>.json  one row per player per match played
//   player_stats.json             one row per player per club per season
//                                 (so a mid-season transfer is split by club)
//   player_seasons.json           one row per player per season (all clubs added up)
//   players.json                  one row per person: photo, status, last match
//   transfers.json                club moves and departures from the league
//   top_scorers.json              every goalscorer per season (rebuilt)
//   squads.json                   existing file, with playing-time flags added
//
// FPL uses its own team and player ids. Teams are mapped to our football-data.org
// ids by 3-letter code, FPL fixtures are mapped to our matches by home+away team,
// and players are linked to football-data.org squad lists by name and birth date.
// Players we can't link keep their stats (playerId is null).

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  SEASONS, CLEAN_DIR, POSITION_GROUPS, readClean, loadFplSeason, buildTeamMap,
  buildMatchLookup, num, bool, validDate, normalize, tokens, editDistance,
} from "./lib/fpl.js";

const LATEST_SEASON = SEASONS.at(-1)[0];
const r2 = (n) => Math.round(n * 100) / 100;

// ---------- linking FPL players to football-data.org squad players ----------

// Tries progressively looser rules and only accepts an unambiguous result.
function findSquadMatch(player, candidates, { allowLastNameOnly = true, fuzzy = false } = {}) {
  const fullName = normalize(`${player.first_name} ${player.second_name}`);
  const webName = normalize(player.web_name);
  const fplTokens = new Set(tokens(`${player.first_name} ${player.second_name}`));
  const dob = validDate(player.birth_date);
  const unique = (list) => (list.length === 1 ? list[0] : null);

  // 1. Same full name.
  let hit = unique(candidates.filter((c) => normalize(c.name) === fullName));
  if (hit) return hit;

  // 2. Same date of birth and at least one shared name part.
  if (dob) {
    hit = unique(
      candidates.filter(
        (c) => c.dateOfBirth === dob && tokens(c.name).some((t) => fplTokens.has(t) || t === webName)
      )
    );
    if (hit) return hit;
  }

  // 3. All parts of the shorter name appear in the longer one
  //    ("Bruno Fernandes" vs "Bruno Miguel Borges Fernandes").
  hit = unique(
    candidates.filter((c) => {
      const ct = tokens(c.name);
      if (ct.length < 2) return false;
      return ct.every((t) => fplTokens.has(t)) || ([...fplTokens].length >= 2 && [...fplTokens].every((t) => ct.includes(t)));
    })
  );
  if (hit) return hit;

  // 4. The FPL display name (e.g. "Haaland") is the player's last name.
  if (!allowLastNameOnly) return null;
  hit = unique(candidates.filter((c) => tokens(c.name).at(-1) === webName));
  if (hit) return hit;

  // 5. Spelled slightly differently ("Yarmoliuk" vs "Yarmolyuk"): same first
  //    initial and a last name within two letters. Only used on one club's list.
  if (!fuzzy) return null;
  const firstInitial = tokens(player.first_name)[0]?.[0];
  const lastNames = [tokens(player.second_name).at(-1), webName.split(" ").at(-1)].filter(Boolean);
  return unique(
    candidates.filter((c) => {
      const ct = tokens(c.name);
      return (
        ct[0]?.[0] === firstInitial &&
        lastNames.some((n) => editDistance(ct.at(-1), n) <= 2)
      );
    })
  );
}

// Tries each list of candidates in order and returns the first clear match.
function firstMatch(player, pools, options) {
  for (const pool of pools) {
    const hit = findSquadMatch(player, pool, options);
    if (hit) return hit;
  }
  return null;
}

// ---------- reading each season ----------

// Returns the end-of-season player list (snapshots) and the match rows.
function readSeason({ season, data, ourTeams, squads, scorers, findMatch }) {
  const { players, teams, fixtures, rows } = data;
  const teamMap = buildTeamMap(teams, ourTeams);

  // Snapshot of every player in the FPL list, linked to football-data.org players.
  // The squad lists are tried first; the scorers list fills gaps (it names
  // players the squad lists miss, e.g. someone who left mid-season).
  const seasonSquad = squads.filter((s) => s.season === season);
  const seasonScorers = scorers.filter((s) => s.season === season);
  const everyone = [...new Map(squads.map((s) => [s.playerId, s])).values()];
  const everyoneScorers = [...new Map(scorers.map((s) => [s.playerId, s])).values()];
  const used = new Set();
  const free = (list) => list.filter((s) => !used.has(s.playerId));
  const snapshots = new Map(); // fplCode -> snapshot
  const idToCode = new Map();

  for (const p of players) {
    const teamId = teamMap.get(Number(p.team));
    const sameTeam = [seasonSquad, seasonScorers].map((l) => free(l).filter((s) => s.teamId === teamId));
    let squadPlayer = firstMatch(p, sameTeam);
    // Players who changed club may sit in another team's list.
    if (!squadPlayer && validDate(p.birth_date)) {
      const dob = validDate(p.birth_date);
      squadPlayer = firstMatch(p, [seasonSquad, seasonScorers].map((l) => free(l).filter((s) => s.dateOfBirth === dob)));
    }
    if (!squadPlayer) {
      squadPlayer = firstMatch(p, [free(everyone), free(everyoneScorers)], { allowLastNameOnly: false });
    }
    if (!squadPlayer) squadPlayer = firstMatch(p, sameTeam, { fuzzy: true });
    if (squadPlayer) used.add(squadPlayer.playerId);

    const code = num(p.code);
    idToCode.set(Number(p.id), code);
    snapshots.set(code, {
      season,
      fplCode: code,
      playerId: squadPlayer?.playerId ?? null,
      name: `${p.first_name} ${p.second_name}`.trim(),
      // FPL squashes initials ("N.Jackson"); add the space.
      displayName: p.web_name.replace(/\.(?=\S)/g, '. '),
      teamId,
      positionGroup: POSITION_GROUPS[Number(p.element_type)] ?? null,
      dateOfBirth: validDate(p.birth_date) ?? squadPlayer?.dateOfBirth ?? null,
      status: p.status ?? null,
      fplPrice: num(p.now_cost),
      selectedByPercent: num(p.selected_by_percent),
      ictIndex: num(p.ict_index),
    });
  }

  // Match rows: one per player per fixture played.
  const fxById = new Map(fixtures.map((f) => [Number(f.id), f]));
  const seen = new Set();
  const matchRows = [];
  const skipped = { duplicate: 0, noFixture: 0, matchNotFinished: 0, unknownPlayer: 0 };

  for (const r of rows) {
    const minutes = num(r.minutes) ?? 0;
    if (minutes <= 0) continue;

    // The archive lists a few rows twice (e.g. one 2025 player in 6 matches).
    const key = `${r.fixture}-${r.element}`;
    if (seen.has(key)) { skipped.duplicate++; continue; }
    seen.add(key);

    const fx = fxById.get(Number(r.fixture));
    if (!fx) { skipped.noFixture++; continue; }
    const homeTeamId = teamMap.get(Number(fx.team_h));
    const awayTeamId = teamMap.get(Number(fx.team_a));
    const match = findMatch(season, homeTeamId, awayTeamId);
    if (!match || !match.finished) { skipped.matchNotFinished++; continue; }
    const code = idToCode.get(Number(r.element));
    if (!code) { skipped.unknownPlayer++; continue; }

    const home = bool(r.was_home);
    matchRows.push({
      season,
      matchId: match.id,
      matchday: match.matchday,
      date: match.date,
      fplCode: code,
      playerId: null, // filled in after linking across seasons
      teamId: home ? homeTeamId : awayTeamId,
      opponentId: home ? awayTeamId : homeTeamId,
      home,
      minutes,
      started: num(r.starts) === null ? null : num(r.starts) === 1,
      goals: num(r.goals_scored) ?? 0,
      assists: num(r.assists) ?? 0,
      ownGoals: num(r.own_goals) ?? 0,
      penaltiesMissed: num(r.penalties_missed) ?? 0,
      penaltiesSaved: num(r.penalties_saved) ?? 0,
      yellowCards: num(r.yellow_cards) ?? 0,
      redCards: num(r.red_cards) ?? 0,
      saves: num(r.saves) ?? 0,
      cleanSheet: (num(r.clean_sheets) ?? 0) > 0,
      goalsConceded: num(r.goals_conceded) ?? 0,
      bonus: num(r.bonus) ?? 0,
      xG: num(r.expected_goals) ?? 0,
      xA: num(r.expected_assists) ?? 0,
      xGI: num(r.expected_goal_involvements) ?? 0,
      xGC: num(r.expected_goals_conceded) ?? 0,
      fplPoints: num(r.total_points) ?? 0,
    });
  }

  return { snapshots, matchRows, skipped };
}

// ---------- aggregating ----------

function aggregate(list) {
  const t = {
    appearances: list.length, starts: 0, minutes: 0, goals: 0, assists: 0, ownGoals: 0,
    penaltiesMissed: 0, penaltiesSaved: 0, yellowCards: 0, redCards: 0, cleanSheets: 0,
    goalsConceded: 0, saves: 0, bonus: 0, xG: 0, xA: 0, xGI: 0, xGC: 0, fplPoints: 0,
  };
  for (const r of list) {
    t.starts += r.started ? 1 : 0;
    t.cleanSheets += r.cleanSheet ? 1 : 0;
    for (const k of ["minutes", "goals", "assists", "ownGoals", "penaltiesMissed", "penaltiesSaved",
      "yellowCards", "redCards", "goalsConceded", "saves", "bonus", "xG", "xA", "xGI", "xGC", "fplPoints"]) {
      t[k] += r[k];
    }
  }
  for (const k of ["xG", "xA", "xGI", "xGC"]) t[k] = r2(t[k]);
  return t;
}

// ---------- transfers ----------

// Builds the player's club history and works out their moves.
//  - A "spell" is a run of matches for one club (or just a club in the FPL list
//    when the player did not play that season).
//  - A move is a change of club between neighbouring spells.
//  - A player who is missing from a later season's FPL list (or is marked
//    unavailable in the latest list) has left the Premier League.
function buildHistory(person, rowsBySeason, ourTeams) {
  const spells = [];
  for (const [season] of SEASONS) {
    const snap = person.snapshots.get(season);
    const rows = rowsBySeason.get(season) ?? [];
    const runs = [];
    for (const r of rows) {
      const last = runs.at(-1);
      if (last && last.teamId === r.teamId) { last.lastDate = r.date; last.rows.push(r); }
      else runs.push({ season, teamId: r.teamId, firstDate: r.date, lastDate: r.date, rows: [r] });
    }
    // The FPL list's club, when it differs from where he last played.
    if (snap && runs.at(-1)?.teamId !== snap.teamId) {
      runs.push({ season, teamId: snap.teamId, firstDate: null, lastDate: null, rows: [] });
    }
    spells.push(...runs);
  }

  // Join neighbouring spells at the same club into one chain item. A whole
  // season missing from the FPL list in between means he was outside the league.
  const chain = [];
  for (const s of spells) {
    const last = chain.at(-1);
    const afterGap = last ? s.season - last.spells.at(-1).season > 1 : false;
    if (last && last.teamId === s.teamId && !afterGap) last.spells.push(s);
    else chain.push({ teamId: s.teamId, spells: [s], afterGap });
  }
  const playedSpells = (item) => item.spells.filter((s) => s.rows.length);
  const dateRange = (item) => {
    const ps = playedSpells(item);
    return ps.length ? [ps[0].firstDate, ps.at(-1).lastDate, ps[0].season, ps.at(-1).season] : [null, null, null, null];
  };

  // A departure from the league (to a club outside it, or a relegated club).
  const departure = (item, nextSeason) => {
    const [, lastDate, , lastSeason] = dateRange(item);
    const club = ourTeams.get(item.teamId);
    return {
      type: "left_premier_league",
      fromTeamId: item.teamId,
      toTeamId: null,
      lastMatchForOldClub: lastDate,
      firstMatchForNewClub: null,
      lastSeasonWithOldClub: lastSeason,
      firstSeasonWithNewClub: null,
      window: nextSeason ? "between_seasons" : "unknown",
      fromClubRelegated: nextSeason && club ? !club.seasons.includes(nextSeason) : null,
    };
  };

  const events = [];
  for (let i = 1; i < chain.length; i++) {
    const [, fromLast, , fromSeason] = dateRange(chain[i - 1]);
    const [toFirst, , toSeason] = dateRange(chain[i]);
    if (chain[i].afterGap) {
      events.push(departure(chain[i - 1], chain[i - 1].spells.at(-1).season + 1));
      events.push({
        type: "returned_to_premier_league",
        fromTeamId: null,
        toTeamId: chain[i].teamId,
        lastMatchForOldClub: null,
        firstMatchForNewClub: toFirst,
        lastSeasonWithOldClub: null,
        firstSeasonWithNewClub: toSeason,
        window: toSeason ? "between_seasons" : "unknown",
      });
      continue;
    }
    events.push({
      type: "transfer",
      fromTeamId: chain[i - 1].teamId,
      toTeamId: chain[i].teamId,
      lastMatchForOldClub: fromLast,
      firstMatchForNewClub: toFirst,
      lastSeasonWithOldClub: fromSeason,
      firstSeasonWithNewClub: toSeason,
      window: fromSeason && toSeason ? (fromSeason === toSeason ? "same_season" : "between_seasons") : "unknown",
    });
  }

  // Did he leave the league after his last listing?
  const listSeasons = [...person.snapshots.keys()].sort();
  const lastListed = listSeasons.at(-1);
  const latestSnap = person.snapshots.get(LATEST_SEASON);
  const left = lastListed < LATEST_SEASON || latestSnap?.status === "u";
  if (left && chain.length) {
    events.push(departure(chain.at(-1), lastListed < LATEST_SEASON ? lastListed + 1 : null));
  }
  return { spells, chain, events, left };
}

// ---------- main ----------

async function main() {
  const ourTeams = await readClean("teams");
  const matches = await readClean("matches");
  const squads = await readClean("squads");
  const fdScorers = await readClean("scorers_footballdata");
  const teamById = new Map(ourTeams.map((t) => [t.id, t]));
  const findMatch = buildMatchLookup(matches);

  // 1. Read every season.
  const seasonData = new Map();
  for (const [season, folder] of SEASONS) {
    const data = await loadFplSeason(folder);
    const result = readSeason({ season, data, ourTeams, squads, scorers: fdScorers, findMatch });
    seasonData.set(season, result);
    const linked = [...result.snapshots.values()].filter((s) => s.playerId).length;
    console.log(
      `  ${season}: ${result.snapshots.size} players listed (${linked} linked to squads), ` +
      `${result.matchRows.length} match rows, skipped ${JSON.stringify(result.skipped)}`
    );
  }

  // 2. People: one per fplCode, across seasons.
  const persons = new Map();
  for (const [season] of SEASONS) {
    for (const snap of seasonData.get(season).snapshots.values()) {
      const p = persons.get(snap.fplCode) ?? { fplCode: snap.fplCode, snapshots: new Map() };
      p.snapshots.set(season, snap);
      persons.set(snap.fplCode, p);
    }
  }
  let linkConflicts = 0;
  for (const p of persons.values()) {
    const ids = [...new Set([...p.snapshots.values()].map((s) => s.playerId).filter(Boolean))];
    if (ids.length > 1) linkConflicts++;
    p.playerId = ids[0] ?? null;
    const latest = p.snapshots.get([...p.snapshots.keys()].sort().at(-1));
    p.name = latest.name;
    p.displayName = latest.displayName;
    p.positionGroup = latest.positionGroup;
    p.dateOfBirth = [...p.snapshots.values()].reverse().map((s) => s.dateOfBirth).find(Boolean) ?? null;
  }
  const squadDob = new Map(squads.map((s) => [s.playerId, s.dateOfBirth]));
  for (const p of persons.values()) p.dateOfBirth ??= squadDob.get(p.playerId) ?? null;
  console.log(`  ${persons.size} people across seasons, ${linkConflicts} with conflicting squad links`);

  // 3. Match rows, with the player's football-data id filled in.
  const allRows = [];
  for (const [season] of SEASONS) {
    for (const r of seasonData.get(season).matchRows) {
      r.playerId = persons.get(r.fplCode).playerId;
      allRows.push(r);
    }
  }
  allRows.sort((a, b) => a.date.localeCompare(b.date) || a.matchId - b.matchId || a.teamId - b.teamId || a.fplCode - b.fplCode);

  await mkdir(CLEAN_DIR, { recursive: true });
  for (const [season] of SEASONS) {
    const rows = allRows.filter((r) => r.season === season);
    await writeFile(path.join(CLEAN_DIR, `player_matches_${season}.json`), JSON.stringify(rows));
    console.log(`  player_matches_${season}.json: ${rows.length} rows`);
  }

  // 4. Club history and transfers for people who have played.
  const rowsByPerson = new Map();
  for (const r of allRows) {
    if (!rowsByPerson.has(r.fplCode)) rowsByPerson.set(r.fplCode, new Map());
    const bySeason = rowsByPerson.get(r.fplCode);
    if (!bySeason.has(r.season)) bySeason.set(r.season, []);
    bySeason.get(r.season).push(r);
  }

  const transfers = [];
  const histories = new Map();
  for (const [code, bySeason] of rowsByPerson) {
    const person = persons.get(code);
    const history = buildHistory(person, bySeason, teamById);
    histories.set(code, history);
    for (const e of history.events) {
      transfers.push({ fplCode: code, playerId: person.playerId, name: person.name, ...e });
    }
  }
  transfers.sort((a, b) =>
    (a.lastMatchForOldClub ?? "").localeCompare(b.lastMatchForOldClub ?? "") || a.fplCode - b.fplCode
  );

  // 5. player_stats.json: one row per player per club per season.
  const playerStats = [];
  for (const [code, bySeason] of rowsByPerson) {
    const person = persons.get(code);
    const events = histories.get(code).events;
    for (const [season, rows] of bySeason) {
      const snap = person.snapshots.get(season);
      const byTeam = new Map();
      for (const r of rows) {
        if (!byTeam.has(r.teamId)) byTeam.set(r.teamId, []);
        byTeam.get(r.teamId).push(r);
      }
      for (const [teamId, list] of byTeam) {
        const joined = events.find((e) => e.type === "transfer" && e.toTeamId === teamId && e.firstSeasonWithNewClub === season);
        const returned = events.some((e) => e.type === "returned_to_premier_league" && e.toTeamId === teamId && e.firstSeasonWithNewClub === season);
        const out = events.findLast((e) => e.fromTeamId === teamId && e.lastSeasonWithOldClub === season);
        playerStats.push({
          season,
          fplCode: code,
          playerId: person.playerId,
          name: person.name,
          displayName: person.displayName,
          teamId,
          positionGroup: snap?.positionGroup ?? person.positionGroup,
          dateOfBirth: person.dateOfBirth,
          ...aggregate(list),
          firstMatchDate: list[0].date,
          lastMatchDate: list.at(-1).date,
          transferredIn: Boolean(joined),
          joinedFromTeamId: joined?.fromTeamId ?? null,
          returnedToPremierLeague: returned,
          transferredOut: Boolean(out),
          transferredOutToTeamId: out?.toTeamId ?? null,
          leftPremierLeagueAfter: out?.type === "left_premier_league",
        });
      }
    }
  }
  playerStats.sort((a, b) => a.season - b.season || b.minutes - a.minutes || a.fplCode - b.fplCode);

  // 6. player_seasons.json: one row per player per season, clubs added up.
  const playerSeasons = [];
  for (const [code, bySeason] of rowsByPerson) {
    const person = persons.get(code);
    for (const [season, rows] of bySeason) {
      const snap = person.snapshots.get(season);
      const teamIds = [...new Set(rows.map((r) => r.teamId))];
      playerSeasons.push({
        season,
        fplCode: code,
        playerId: person.playerId,
        name: person.name,
        displayName: person.displayName,
        positionGroup: snap?.positionGroup ?? person.positionGroup,
        dateOfBirth: person.dateOfBirth,
        teamIds,
        lastTeamId: teamIds.at(-1),
        ...aggregate(rows),
        // End-of-season snapshot from FPL (not split by club)
        fplPrice: snap?.fplPrice ?? null,
        selectedByPercent: snap?.selectedByPercent ?? null,
        ictIndex: snap?.ictIndex ?? null,
      });
    }
  }
  playerSeasons.sort((a, b) => a.season - b.season || b.minutes - a.minutes || a.fplCode - b.fplCode);
  const seasonKey = new Map(playerSeasons.map((p) => [`${p.season}-${p.fplCode}`, p]));

  // 7. players.json: one row per person.
  const photo = (code) => ({
    photoUrl: `https://resources.premierleague.com/premierleague25/photos/players/110x140/${code}.png`,
    photoUrlFallback: `https://resources.premierleague.com/premierleague/photos/players/250x250/p${code}.png`,
  });
  const players = [];
  for (const person of persons.values()) {
    const rows = [...(rowsByPerson.get(person.fplCode)?.values() ?? [])].flat();
    const latestSnap = person.snapshots.get(LATEST_SEASON);
    const active = Boolean(latestSnap) && latestSnap.status !== "u";
    const lastRow = rows.at(-1);
    const moves = histories.get(person.fplCode)?.events ?? [];
    players.push({
      fplCode: person.fplCode,
      playerId: person.playerId,
      name: person.name,
      displayName: person.displayName,
      dateOfBirth: person.dateOfBirth,
      positionGroup: person.positionGroup,
      ...photo(person.fplCode),
      currentTeamId: active ? latestSnap.teamId : null,
      inPremierLeague: active,
      status: active ? "in_premier_league" : rows.length ? "left_premier_league" : "not_in_premier_league",
      seasonsListed: [...person.snapshots.keys()].sort(),
      seasonsPlayed: [...new Set(rows.map((r) => r.season))].sort(),
      appearances: rows.length,
      minutes: rows.reduce((s, r) => s + r.minutes, 0),
      firstMatchDate: rows[0]?.date ?? null,
      lastMatchDate: lastRow?.date ?? null,
      lastMatchTeamId: lastRow?.teamId ?? null,
      transferCount: moves.filter((e) => e.type === "transfer").length,
    });
  }
  players.sort((a, b) => b.minutes - a.minutes || a.fplCode - b.fplCode);

  // 8. top_scorers.json: everyone who scored, goals from the match-by-match data.
  const fdByKey = new Map(fdScorers.map((s) => [`${s.season}-${s.playerId}`, s]));
  // football-data.org's own list, for comparison. Matched by id first; if the
  // same person has a different id there, by club and a close name.
  const findFd = (p) => {
    const byId = p.playerId ? fdByKey.get(`${p.season}-${p.playerId}`) : null;
    if (byId) return byId;
    const first = tokens(p.name)[0]?.[0];
    const lasts = [tokens(p.name).at(-1), normalize(p.displayName).split(" ").at(-1)];
    const hits = fdScorers.filter((f) => {
      if (f.season !== p.season || !p.teamIds.includes(f.teamId)) return false;
      const ft = tokens(f.name);
      return ft[0]?.[0] === first && lasts.some((n) => editDistance(ft.at(-1), n) <= 2);
    });
    return hits.length === 1 ? hits[0] : null;
  };
  const topScorers = [];
  for (const [season] of SEASONS) {
    const list = playerSeasons
      .filter((p) => p.season === season && p.goals > 0)
      .sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.minutes - b.minutes || a.name.localeCompare(b.name));
    list.forEach((p, i) => {
      const fd = findFd(p);
      topScorers.push({
        season,
        rank: i + 1,
        fplCode: p.fplCode,
        playerId: p.playerId,
        name: p.name,
        displayName: p.displayName,
        teamId: p.lastTeamId,
        teamIds: p.teamIds,
        appearances: p.appearances,
        minutes: p.minutes,
        goals: p.goals,
        assists: p.assists,
        penaltiesScored: fd?.penalties ?? null,
        xG: p.xG,
        goalsFootballData: fd?.goals ?? null,
        goalsMatchFootballData: fd ? fd.goals === p.goals : null,
      });
    });
  }

  // 9. squads.json: add playing time in the Premier League that season.
  const bySeasonPlayer = new Map();
  for (const p of playerSeasons) {
    if (p.playerId) bySeasonPlayer.set(`${p.season}-${p.playerId}`, p);
  }
  const updatedSquads = squads.map((s) => {
    const ps = bySeasonPlayer.get(`${s.season}-${s.playerId}`);
    return {
      ...s,
      appearances: ps?.appearances ?? 0,
      premierLeagueMinutes: ps?.minutes ?? 0,
      playedInPremierLeague: Boolean(ps),
    };
  });

  // 10. Write everything.
  const write = (name, data, pretty = true) =>
    writeFile(path.join(CLEAN_DIR, `${name}.json`), JSON.stringify(data, null, pretty ? 2 : 0));
  await write("player_stats", playerStats);
  await write("player_seasons", playerSeasons);
  await write("players", players);
  await write("transfers", transfers);
  await write("top_scorers", topScorers);
  await write("squads", updatedSquads);

  const moved = transfers.filter((t) => t.type === "transfer");
  const left = transfers.filter((t) => t.type === "left_premier_league");
  console.log(`  player_stats.json: ${playerStats.length} rows (${playerStats.filter((p) => p.transferredIn).length} joined mid-career, ${playerStats.filter((p) => p.transferredOut).length} later moved on)`);
  console.log(`  player_seasons.json: ${playerSeasons.length} rows`);
  console.log(`  players.json: ${players.length} people (${players.filter((p) => p.inPremierLeague).length} currently in the league)`);
  console.log(`  transfers.json: ${moved.length} club moves, ${left.length} departures from the league`);
  console.log(`  top_scorers.json: ${topScorers.length} rows`);
  const noPlay = updatedSquads.filter((s) => !s.playedInPremierLeague).length;
  console.log(`  squads.json: ${updatedSquads.length} rows, ${noPlay} with no Premier League minutes that season`);
}

main().catch((err) => {
  console.error("Clean players failed:", err);
  process.exit(1);
});
