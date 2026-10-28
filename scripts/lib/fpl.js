// Shared helpers for reading the FPL files in data/raw/fpl/.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const FPL_DIR = path.join(ROOT, "data", "raw", "fpl");
export const CLEAN_DIR = path.join(ROOT, "data", "clean");
export const COMPUTED_DIR = path.join(ROOT, "data", "computed");

// [our season key, archive folder (null = live API)]
export const SEASONS = [
  [2024, "2024-25"],
  [2025, "2025-26"],
  [2026, null],
];
export const LIVE_SEASON = "2026-27";

// FPL's code for Nottingham Forest differs from football-data.org's.
const TLA_OVERRIDES = { NFO: "NOT" };

export const POSITION_GROUPS = { 1: "GK", 2: "DEF", 3: "MID", 4: "FWD" };

export const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));
export const readClean = (name) => readJson(path.join(CLEAN_DIR, `${name}.json`));

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const header = rows[0];
  return rows
    .slice(1)
    .filter((r) => r.length > 1)
    .map((r) => Object.fromEntries(header.map((key, i) => [key, r[i]])));
}

export const num = (v) => {
  if (v === undefined || v === null || v === "" || v === "None") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const bool = (v) => v === true || v === "True" || v === "true";

export const validDate = (v) => (/^\d{4}-\d{2}-\d{2}/.test(v ?? "") ? v.slice(0, 10) : null);

export const normalize = (s) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const tokens = (s) => normalize(s).split(" ").filter(Boolean);

// Number of single-letter edits between two strings ("yarmoliuk" vs "yarmolyuk" = 1).
export function editDistance(a, b) {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return prev[b.length];
}

// Loads one season of FPL data in a single shape:
//   players  - the player list (one row per player, end-of-season snapshot)
//   teams    - FPL teams (with strength ratings)
//   fixtures - FPL fixtures (with difficulty ratings)
//   rows     - one row per player per fixture played (match-by-match stats)
export async function loadFplSeason(folder) {
  if (folder) {
    const dir = path.join(FPL_DIR, folder);
    const read = async (name) => parseCsv(await readFile(path.join(dir, name), "utf8"));
    return {
      players: await read("players_raw.csv"),
      teams: await read("teams.csv"),
      fixtures: await read("fixtures.csv"),
      rows: await read("gws/merged_gw.csv"),
    };
  }
  const bootstrap = await readJson(path.join(FPL_DIR, `bootstrap-static_${LIVE_SEASON}.json`));
  const fixtures = await readJson(path.join(FPL_DIR, `fixtures_${LIVE_SEASON}.json`));
  const summaries = await readJson(path.join(FPL_DIR, `element-summaries_${LIVE_SEASON}.json`));
  const rows = Object.entries(summaries).flatMap(([id, history]) =>
    history.map((h) => ({ ...h, element: h.element ?? Number(id) }))
  );
  return { players: bootstrap.elements, teams: bootstrap.teams, fixtures, rows };
}

// FPL team id -> our football-data.org team id, matched by 3-letter code.
export function buildTeamMap(fplTeams, ourTeams) {
  const byTla = new Map(ourTeams.map((t) => [t.tla, t.id]));
  const map = new Map();
  for (const t of fplTeams) {
    const tla = TLA_OVERRIDES[t.short_name] ?? t.short_name;
    const ourId = byTla.get(tla);
    if (!ourId) throw new Error(`No team match for FPL team "${t.name}" (${t.short_name})`);
    map.set(Number(t.id), ourId);
  }
  return map;
}

// Looks up our football-data.org match for an FPL fixture (home + away team).
export function buildMatchLookup(matches) {
  const lookup = new Map();
  for (const m of matches) lookup.set(`${m.season}-${m.homeTeamId}-${m.awayTeamId}`, m);
  return (season, homeTeamId, awayTeamId) => lookup.get(`${season}-${homeTeamId}-${awayTeamId}`) ?? null;
}
