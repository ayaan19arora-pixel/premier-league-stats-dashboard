# Premier League Stats

A dark, multi-page dashboard for Premier League tables, results and player stats, covering 2024/25 through the current 2026/27 season.

**[Live demo](https://ayaan19arora-pixel.github.io/premier-league-stats-dashboard/)**

[![Live demo](https://img.shields.io/badge/demo-live-2F6FED?labelColor=0B1220)](https://ayaan19arora-pixel.github.io/premier-league-stats-dashboard/)
[![Deploy GitHub Pages](https://github.com/ayaan19arora-pixel/premier-league-stats-dashboard/actions/workflows/pages.yml/badge.svg)](https://github.com/ayaan19arora-pixel/premier-league-stats-dashboard/actions/workflows/pages.yml)

![Home page of the dashboard on desktop, showing Arsenal as league leader after matchday 13](docs/screenshots/home-1440.webp)

<p align="center">
  <img src="docs/screenshots/standings-1440.webp" width="49%" alt="Standings with Total, Home and Away views and a matchday slider">
  <img src="docs/screenshots/team-1440.webp" width="49%" alt="Arsenal team page with profile and league-position chart">
</p>
<p align="center">
  <img src="docs/screenshots/seasons-1440.webp" width="49%" alt="Season comparison bump chart across 2024/25, 2025/26 and 2026/27">
  <img src="docs/screenshots/head-to-head-1440.webp" width="49%" alt="Arsenal vs Liverpool head-to-head record">
</p>
<p align="center">
  <img src="docs/screenshots/home-390.webp" width="32%" alt="Home page on a phone">
  <img src="docs/screenshots/players-390.webp" width="32%" alt="Players list on a phone">
  <img src="docs/screenshots/head-to-head-390.webp" width="32%" alt="Head-to-head on a phone">
</p>

## What it does

Eight pages, one season switcher, and a site-wide search (Ctrl+K). Built for desktop, usable on a phone.

- **Home** — League leader, top of the table, latest results, top scorers, and the next fixtures (with Fantasy Premier League difficulty).
- **Standings** — The full table, with Total, Home and Away views, recent form, and a slider to show the table after any matchday.
- **Teams** — A club grid, then a club page: profile, position after every matchday, form and streaks, results and fixtures, the squad, season stats (including goals by half), and arrivals and departures.
- **Players** — Everyone who played in the league that season, filterable by position, club and name. Columns include appearances, minutes, goals, assists, expected goals (xG) and FPL points. A player page adds a match-by-match chart, a match log and a career record.
- **Matches** — Results and fixtures one matchday at a time, with a club filter and a matchday summary.
- **Head-to-head** — Pick two clubs to see their record across these three seasons, every meeting, side-by-side season numbers, who scored in those games, and the next fixture between them.
- **Scorers and stats** — Player leaderboards (goals, assists, goals plus assists, xG, clean sheets, saves, cards, FPL points), club streaks and boards (most goals, fewest conceded, clean sheets, best home and away, points from behind), a form table, and season records (biggest wins, highest-scoring games).
- **Season comparison** — A bump chart of finishing positions across two or three seasons, plus the biggest movers, clubs that came up or went down, and points per game.

## Data

The dashboard covers **2024/25**, **2025/26** (both complete) and **2026/27** (in progress). Figures are current through **matchday 13** of 2026/27.

Match results, standings, squads and club metadata come from [football-data.org](https://www.football-data.org/). Player-level match stats, expected goals (xG) and fixture difficulty come from the [Fantasy Premier League](https://fantasy.premierleague.com/) API, with past seasons drawn from the [vaastav/Fantasy-Premier-League](https://github.com/vaastav/Fantasy-Premier-League) archive.

The site never calls those APIs from the browser. Data is fetched, cleaned, computed and checked in a Node pipeline, then baked into the static build.

## How it's built

Plain HTML, Tailwind CSS 4, vanilla JavaScript (one module per component in `js/`) and [ApexCharts](https://apexcharts.com/). No frontend framework and no server at runtime.

A Node pipeline turns the raw downloads into the tables the pages read. `npm run build:static` minifies the CSS, bundles the JSON the UI needs, and writes a self-contained `dist-static/` folder that opens from `file://` or under a GitHub Pages sub-path. Every push to `main` rebuilds that folder and deploys it.

```mermaid
flowchart LR
  A[football-data.org] --> F[fetch]
  B[FPL API and archive] --> F
  F --> C[clean]
  C --> P[compute]
  P --> V[validate]
  V --> S["build:static"]
  S --> G[GitHub Pages]
```

`npm run update` runs fetch, clean, compute and validate locally. The GitHub Actions workflow does not refresh data; it builds and publishes whatever is already in the repo.

## Data quality

`npm run validate` is a set of sanity checks on the clean and computed tables. Among other things it confirms:

- Every season has 20 teams and 380 scheduled matches, and a complete season has all 380 results.
- Points equal 3 × wins + draws, and team season stats agree with the standings on points and goals.
- Every finished match has a score and a referee, and every club and referee referenced in the data exists.
- A player's club-by-club rows add up to their season totals (minutes, goals, assists, appearances).
- Goalscorers' goals plus own goals equal every goal scored in the league, and first-half plus second-half goals equal the totals.
- Head-to-head meetings add up to all finished matches, and each pairing's wins and draws add up.
- Fixture difficulty ratings sit between 1 and 5, and remaining fixtures equal 38 minus games played.

A few known limits: three scorers differ from football-data.org by one goal each (the match-by-match count is used); loans are recorded as ordinary transfers; the data has no shots, possession, lineups or injury news.

## Run it locally

You need Node.js 20 or later.

```bash
git clone https://github.com/ayaan19arora-pixel/premier-league-stats-dashboard.git
cd premier-league-stats-dashboard
npm install
npm run dev
```

That serves the site at [http://localhost:3000](http://localhost:3000) and rebuilds the CSS as you edit.

To refresh the data after a matchday, create a `.env` file in the project root with one line:

```
FOOTBALL_DATA_API_KEY=your-key
```

A free key is available from [football-data.org](https://www.football-data.org/). Then:

```bash
npm run update      # fetch, clean, compute, validate
npm run validate    # run the checks on their own
npm run build:static
open dist-static/index.html
```

`dist-static/` is generated and git-ignored. Change the source pages or data, then rebuild; do not edit the folder by hand.

## Project structure

```
premier-league-stats-dashboard/
├── assets/                 # favicon
├── data/
│   ├── raw/                # untouched API downloads
│   ├── clean/              # flat tables the dashboard reads
│   ├── computed/           # derived stats (form, streaks, head-to-head, …)
│   └── README.md           # column-level data guide
├── design/                 # type, colour and component notes
├── js/                     # one vanilla JS module per component or page
├── scripts/                # fetch, clean, compute, validate, static build, dev server
├── src/input.css           # Tailwind entry file
├── .github/workflows/      # GitHub Pages deploy on push to main
├── index.html              # Home
├── standings.html
├── teams.html
├── players.html
├── matches.html
├── head-to-head.html
├── stats.html              # Scorers and stats
├── seasons.html            # Season comparison
└── components.html         # Component gallery (not part of the live build)
```

## Roadmap

- Soften the palette, including the form-pill colours and the out-of-date badge.
- Add richer match data (shots, possession, lineups) from another source.

## Credits

Match and club data from [football-data.org](https://www.football-data.org/). Player match stats, expected goals and fixture difficulty from Fantasy Premier League; past-season FPL data from the [vaastav/Fantasy-Premier-League](https://github.com/vaastav/Fantasy-Premier-League) archive.

This project is not affiliated with the Premier League or the clubs shown. Club crests belong to their owners.

## Author

[Ayaan Arora](https://github.com/ayaan19arora-pixel)
