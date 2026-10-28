# Premier League stats dashboard

A dashboard for Premier League stats over three seasons: 2024/25, 2025/26 and the current 2026/27 (in progress). The data pipeline is finished. The next job is building the dashboard UI on top of it.

The user is practising building with AI: they describe what they want and Claude builds it. Explain choices simply, keep updates short, and check in before big design decisions. The user will share design references (screenshots or sites) for the look.

## Where things are

- `data/README.md` is the data guide. Read it first. It lists every table, its columns and the caveats.
- `data/clean/` holds the flat tables (matches, standings, players, transfers, fixture difficulty...).
- `data/computed/` holds worked-out stats (league position by matchday, form, streaks, head-to-head, team season stats, fixture runs).
- `data/raw/` holds untouched downloads. Never edit or read these in the UI.
- `scripts/` holds the pipeline (`fetch*.js`, `clean*.js`, `compute.js`, `validate.js`).
- `src/input.css` is the Tailwind entry file; `dist/output.css` is the built CSS (git-ignored); `index.html` is the page (empty so far).

## Commands

- `npm run dev` watches and rebuilds the Tailwind CSS.
- `npm run build` makes the minified CSS.
- `npm run update` re-fetches everything, cleans, computes and validates. Run it after each matchday. It takes a few minutes.
- `npm run validate` checks all the data. It should always end with "All checks passed".

## Rules for the dashboard

- Read data only from `data/clean/` and `data/computed/`. Never call the APIs from the browser. The API key lives in `.env` (git-ignored); never print it or put it in the page.
- Seasons are named by start year: `2024` = 2024/25, `2025` = 2025/26, `2026` = 2026/27.
- Teams are joined by `teamId`. Get names, short names and crest URLs from `teams.json`.
- Times in the data are UTC. Convert to UK time (Europe/London) when showing them.
- 2026 is only about 8 matchdays old, so its numbers are partial. Make the UI handle that.
- Players: `fplCode` is the stable id in every player table. `playerId` can be null (about 7% of players). Use `players.json` for photos: try `photoUrl`, then `photoUrlFallback`, then show initials.
- Players with `playedInPremierLeague: false` in `squads.json` are squad members with no league minutes that season. Hide them from stat tables, but they can appear in squad lists.
- Form lists are newest result first.
- Not available (don't design for these): shots, possession, goal minutes, lineups, substitutions, injury news.

## Tech (suggested, confirm with the user)

- Plain HTML, Tailwind CSS 4 (installed via the CLI) and vanilla JavaScript, no framework.
- Chart.js for charts (position over time, form, etc.).
- Browsers can't read local JSON files from a `file://` page, so the dashboard needs a small local web server. None is set up yet.
- Suggested pages: Home (table, form, next fixtures), Teams, Players, Matches, Head-to-head, Scorers and stats. Build one page at a time and check each in the browser before moving on.
- Free HTML-based Tailwind component libraries, if wanted for building blocks: HyperUI, Flowbite, Preline UI, DaisyUI.

## Known data limits

- 3 scorers differ from football-data.org by one goal each; the match-by-match count is used.
- Loans appear as normal transfers.
- Past-season FPL data comes from a community archive (vaastav/Fantasy-Premier-League), not an official source.
