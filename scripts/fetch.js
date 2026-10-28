// Fetches raw Premier League data from football-data.org and saves each
// response untouched in data/raw/. Run with: npm run fetch

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API_BASE = "https://api.football-data.org/v4";
const COMPETITION = "PL";

// Season = the year it starts in. Current (2026/27) plus the previous two.
const SEASONS = [2026, 2025, 2024];

const ENDPOINTS = [
  { name: "teams", path: "teams" },
  { name: "matches", path: "matches" },
  { name: "standings", path: "standings" },
  { name: "scorers", path: "scorers", extra: "&limit=100" },
];

// Free tier allows about 10 requests/minute, so wait between calls.
const DELAY_MS = 7000;

const RAW_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "data",
  "raw"
);

const apiKey = process.env.FOOTBALL_DATA_API_KEY;
if (!apiKey) {
  console.error("Missing FOOTBALL_DATA_API_KEY. Add it to .env first.");
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWithRetry(url, retries = 2) {
  const res = await fetch(url, { headers: { "X-Auth-Token": apiKey } });
  if (res.status === 429 && retries > 0) {
    console.log("  rate limited, waiting 60s then retrying...");
    await sleep(60_000);
    return fetchWithRetry(url, retries - 1);
  }
  return res;
}

async function main() {
  await mkdir(RAW_DIR, { recursive: true });
  const summary = [];

  for (const season of SEASONS) {
    for (const endpoint of ENDPOINTS) {
      const url = `${API_BASE}/competitions/${COMPETITION}/${endpoint.path}?season=${season}${endpoint.extra ?? ""}`;
      const label = `${endpoint.name} ${season}`;
      process.stdout.write(`Fetching ${label}... `);

      try {
        const res = await fetchWithRetry(url);
        const body = await res.text();

        if (!res.ok) {
          console.log(`FAILED (${res.status})`);
          console.log(`  ${body.slice(0, 200)}`);
          summary.push({ label, status: res.status, saved: false });
        } else {
          const file = path.join(RAW_DIR, `${endpoint.name}_${season}.json`);
          await writeFile(file, body);
          console.log(`ok (${(body.length / 1024).toFixed(0)} KB)`);
          summary.push({ label, status: res.status, saved: true });
        }
      } catch (err) {
        console.log(`ERROR (${err.message})`);
        summary.push({ label, status: "error", saved: false });
      }

      await sleep(DELAY_MS);
    }
  }

  const saved = summary.filter((s) => s.saved).length;
  console.log(`\nDone: ${saved}/${summary.length} files saved to data/raw/`);
  const failed = summary.filter((s) => !s.saved);
  if (failed.length) {
    console.log("Not saved:", failed.map((f) => `${f.label} (${f.status})`).join(", "));
  }
}

main();
