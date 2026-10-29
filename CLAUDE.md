# Premier League stats dashboard

A dashboard for Premier League stats over three seasons: 2024/25, 2025/26 and the current 2026/27 (in progress). The data pipeline is finished. The next job is building the dashboard UI on top of it.

The user is practising building with AI: they describe what they want and Claude builds it. Explain choices simply, keep updates short, and check in before big design decisions. The user will share design references (screenshots or sites) for the look.

## Where things are

- `data/README.md` is the data guide. Read it first. It lists every table, its columns and the caveats.
- `data/clean/` holds the flat tables (matches, standings, players, transfers, fixture difficulty...).
- `data/computed/` holds worked-out stats (league position by matchday, form, streaks, head-to-head, team season stats, fixture runs).
- `data/raw/` holds untouched downloads. Never edit or read these in the UI.
- `scripts/` holds the pipeline (`fetch*.js`, `clean*.js`, `compute.js`, `validate.js`).
- `src/input.css` is the Tailwind entry file (colour/font tokens and all component styles); `dist/output.css` is the built CSS (git-ignored).
- Pages: `index.html`, `teams.html`, `players.html`, `matches.html`, `head-to-head.html`, `stats.html`, `seasons.html` (all still "coming soon" shells with the sidebar and header), plus `components.html`, the component gallery.
- `js/` holds one file per component (see "Decisions so far"); `js/gallery.js` is the gallery's demo code and the best example of using them with real data.
- `design/components.md` is the component checklist with status; `design/type-and-colour.html` previews the palette and fonts.

## Current status (handoff, 2026-10-30)

- All 20 components are built and approved (see `design/components.md`). Each one has a demo with real data on the gallery page, `components.html`. The 7 pages are still "coming soon" shells.
- Next steps, in order:
  1. **Decide the Home page content with the user** (step 4 of the plan). Ask 1–3 questions at a time, offer a few options with a pick, and remember that the inspiration list below holds options, not decisions.
  2. **Build the pages one at a time.** Suggested order (confirm with the user): Home, Teams (reads `?team=`), Players (reads `?player=`, paged table), Matches, Scorers and stats, Head-to-head, Season comparison. Agree each page's content before building it, use the components as they are, and check each page in the browser pane.
  3. **Responsive pass** over every component and page (see the note below).
  4. **Final polish**: loading and empty states on every page, keyboard and screen-reader checks, the minified CSS build, and how or where to publish the site (not discussed yet).
- How a component is done (for any new one): search 21st.dev with the MCP `search` and give the user 4–6 options as links with one line each and a pick; when they choose, fetch the code with `get_component`; rebuild it in vanilla JS in `js/<name>.js` (wrapped in an IIFE, exposed on `window`), styles in `src/input.css`, load it on every page; add a demo with real data to `components.html` / `js/gallery.js`; check it in the browser pane; then mark it `built` in `design/components.md`, add a usage line under "Decisions so far", and ask the user to approve (then mark `approved`).
- Browser pane testing: when the pane is hidden, animation frames, IntersectionObserver and lazy images don't run. To check end states, temporarily set `window.Motion = undefined`, remove `html.js`, set `.bento > *` to opacity 1, finish finite animations (`document.getAnimations()` with a non-infinite end), and set images to `loading='eager'`. Say so when an animation couldn't be watched.
- Responsive pass (user wants it after the components, for everything at once): the match list still doesn't fit right on the user's laptop screen (about 1000×650) even after capping its height; check every component at that size and on phones.
- Known follow-ups: on phones the content area is only about 210px wide (collapsed sidebar plus padding), so consider a bottom nav bar on phones when polishing mobile. The team and player pages must read `?team=` and `?player=` (used by search).

## Commands

- `npm run dev` watches the Tailwind CSS and starts the local server at http://localhost:3000.
- `npm run serve` starts only the server (`scripts/serve.js`). It serves just the pages, `dist/`, `js/`, `assets/`, `data/clean/`, `data/computed/` and chart libraries under `/vendor/`. Never widen it to serve `.env`, `data/raw/` or `scripts/`.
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

## Decisions so far

- Tech: plain HTML, Tailwind CSS 4 and vanilla JavaScript. No framework.
- Charts: ApexCharts is the main library (`/vendor/apexcharts/apexcharts.min.js`). Chart.js is installed as a backup (`/vendor/chartjs/chart.umd.min.js`).
- Pages: Home, Teams, Players, Matches, Head-to-head, Scorers and stats (streaks live here), Season comparison. Multi-page (one `.html` file per page at the top level) with CSS view transitions between pages.
- Look (decided): mostly dark, semi-premium to premium feel, rounded edges, everything well placed.
- Density: spacious. Few big cards, lots of room.
- Darkness: black edges/background with dark grey cards on top.
- Imagery: big visual moments, with large player photos and crests.
- Design base: use the `anthropic-skills:apple-design` skill as the guide for a premium look, plus the project skill `frontend-design` (in `.claude/skills/`, from github.com/anthropics/skills) for distinctive type, colour and layout choices. Load both before design or UI work. Where they clash with the user's decisions, the user's decisions win.
- Inspiration only, not decisions: the user's Dribbble-style club dashboard screenshots (the main vibe reference), FotMob's cards, Sofascore's show/hide toggles, round picker and team of the week, Opta Analyst's zones of control. Each feature or design detail from these is an option the user decides on separately, later. Don't build any of it unless they pick it. Avoid cluttered layouts (Opta Analyst) and spreadsheet looks (FBref).
- Fonts (decided): Big Shoulders Display (tall, condensed, weight 600–800) for headings and big numbers, Manrope for body text and table numbers (use tabular figures in tables). Both from Google Fonts.
- Colours (decided): edge #000000, card #16191E, inner card #1F2329, border #2A2F37, text #EDEFF2, muted text #8D94A0. Slate blue #86B1EA is the main accent (anything clickable, the leading chart series). Matte silver #C9CED6 is a rare highlight (leader, records, partial-season note); on big numbers use a metallic gradient from #F2F4F7 to #A7AFBB clipped to the text; on pills use silver text on a 10% silver tint with a faint silver outline. Win green #30D158, loss red #FF453A, draw grey #8E8E93, with dark text (#0F1216) on all three. Accents are bright dark-mode versions so they stand out on the cards. Preview: `design/type-and-colour.html`.
- Home vs away and team-vs-team comparisons use the teams' own colours, not the accent palette.
- Navigation (decided): collapsible sidebar on the left. Two states the user can toggle between: icons only, and icons with labels.
- Season switcher (decided): top right of each page's header, only on pages where a season applies (Home, Teams, Players, Matches, Scorers and stats; not Head-to-head or Season comparison). Built in `js/season.js`: put `<div data-season-switcher></div>` in the header, read `Season.get()`, and listen for the `seasonchange` event. The season is saved in the browser and in the URL (`?season=2025`).
- Tooltips (`js/tooltip.js`): add `data-tooltip="Text"` to any element; optional `data-tooltip-description` (two-line explainer, use for stat terms like xG), `-placement`, `-animation`, `-delay`, `-shortcut`, `-arrow="false"`. It flips sides when there's no room.
- Loading (`js/skeleton.js`): `<div data-skeleton data-shape="rows|lines|block" data-count="5" data-label="…">`, then `Skeleton.fill(el, html)` when data is ready and `Skeleton.reset(el)` on season change. It reserves the height so nothing jumps.
- Empty state (`js/empty.js`): `<div data-empty data-title="…" data-description="…" data-icon="shield" data-action-label="…" data-action-href="…">` or `EmptyState.render(el, {...})`. Copy should say what's missing and what to do next, never apologise.
- Cards: `class="card"` is the everyday card (inner grey, 24px radius, slate-blue mouse spotlight). For rare highlights (league leader, records) use `<div class="card-shine"><div class="card-shine-body">…</div></div>` (silver beam round the edge), at most one per page. `class="text-metal"` gives big numbers the metallic silver.
- Page layout: wrap a page's cards in `<div class="bento">` (1 column on phones, 6 from 768px, rows at least 200px). Size cells with `md:col-span-2/3/4/6` and `md:row-span-2`. Cells rise in once on page load; only links/buttons get a hover press.
- Tables (`js/table.js`): `DataTable.create(el, { label, rows, columns, getRowId, defaultSort, visibleRows })`, then `.setRows(rows)` on season change. Columns take `value` (for sorting) and optional `cell` (HTML). Numeric columns sort biggest-first; the sorted column is highlighted automatically (don't hard-code bold cells). The table scrolls inside its own box (default 8 rows tall) and a clicked row moves with ↑ ↓ Home End. No row-follow tick (user removed it). Use `DataTable.person({name, sub, photos:[photoUrl, photoUrlFallback]})` for player cells (falls back to initials) and `DataTable.badge(text, tone)` for pills. Example in `js/gallery.js`.
- KPI cards and count-up (`js/kpi.js`, loaded on every page): `KpiCard.render(el, { title, description, data:[{label, value}], aggregate:'last'|'sum'|'average', delta:'change'|'percent', deltaLabel, goal, goalLabel, sparkline:'area'|'line'|'bars' })` on a `.card`. Mini charts can be scrubbed by mouse or ←/→. For any big number use `<span data-count-up="21">` or `CountUp.to(el, n)` (rolls from the current value). Use accent colour, not red/green, unless the stat is truly good/bad (`trend:'semantic'`, `upIsGood:false` for goals conceded). Matchday series come from `data/computed/position_by_matchday.json`.
- Badges (`js/badge.js`, every page; functions return HTML): `Badge.pill(text, {tone, icon, dot, pulse, status, size})`, `Badge.status(text, {tone})` (pulsing dot, for live things), `Badge.delta(n)` (position change), `Badge.form('W')` and `Badge.formRow(list)` (form lists are newest first; the row shows newest on the right), `Badge.tier(label, {tier:'silver'|'accent'|'win'|'loss'})` for rare glowing badges (champions, Europe, relegated). Tones: muted, accent, silver, win, loss, draw. Call `Badge.icons(el)` after inserting pills with icons. The season switcher shows a live "Matchday N of 38" pill automatically for unfinished seasons.
- Avatars (`js/avatar.js`, every page; return HTML): `Avatar.player({name, photos:[photoUrl, photoUrlFallback], size})` (round, falls back to initials, shows the name in a tooltip on hover; pass `tooltip:false` where the name is already printed beside it), `Avatar.crest({src, name, size})` (never cropped), `Avatar.group(people, {max, size})` (overlapping with "+N"). `DataTable.person` uses `Avatar.player`.
- Search (`js/search.js`, every page): ⌘K / Ctrl K or any `[data-search-trigger]` (the sidebar has one). Searches pages, teams and players (accent- and typo-tolerant). Results link to `/teams.html?team=ID` and `/players.html?player=fplCode`, so those pages must read those URL params. The bar grows out of its trigger and shrinks back into it; the page behind blurs and steps back; a slate-blue/silver beam runs round the bar.
- Select (`js/combobox.js`, every page): `Combobox.create(el, { label, placeholder, options:[{value, label, crest | photos, sub}], value, onChange })`; returns `{ value, setValue, setDisabled, setOptions }`. Use `setDisabled([otherTeam])` so head-to-head can't pick the same team twice. The panel floats above the page (cards clip overflow) and flips up when there's no room below.
- Sub-page tabs (`js/tabs.js`, every page): `<div data-tabs data-label="Team sections" data-param="tab">` with one `<section data-tab="squad" data-tab-label="Squad" data-tab-icon="users">` per tab; the tab bar is built from them. Underline style: muted labels, slate-blue sliding line. Arrows and faded edges appear when tabs don't fit; the panel box springs to each tab's height. `data-param` keeps the tab in the URL (`?tab=squad`); `data-value` sets the first tab. Listen for `tabchange` (`e.detail.id`); `Tabs.get(el)`, `Tabs.set(el, id)`. Charts in hidden tabs may need re-rendering on `tabchange`.
- Toggle (`js/toggle.js`, every page): `<div data-toggle data-label="Split home and away" data-description="…" data-checked data-disabled>` (last three optional), listen for `togglechange` (`e.detail.checked`); or `Toggle.create(el, { label, description, checked, disabled, onChange })` returning `{ checked, set, setDisabled }`. Slate blue when on, border grey when off; the knob stretches on press and springs across.
- Profile header (`js/profile.js`, every page): `Profile.render(el, { lines:['Erling','Haaland'], name, photos:[photoUrl, photoUrlFallback] | crest, watermark: clubCrest, meta:'<pills html>', stats:[{label, value, decimals}] })` on a `.card` (use `md:col-span-6`). Editorial layout (user asked for it after the first version): name on the left (first line small and muted, second huge; auto-shrinks to fit), a strip of up to 4 numbers under it that count up, the cut-out photo on the right standing on the card's bottom edge, and the club crest as a giant faint tilted watermark behind. Never fade the photo's bottom: the photos are cut flat, so the card edge hides the cut (the user disliked a visible fade line). Letters blur in once and the photo rises out of the bottom edge. It tries the 500x500 photo first (about 70% of players have one), then the 110x140, then the fallback, then initials. Call again on season change; the name only re-animates if it changed.
- Match list (`js/matches.js`, every page): `MatchList.create(el, { label, matches, teams, referees, difficulty, teamId, order:'newest'|'oldest', maxHeight, empty:{title, description, icon} })`, then `.setMatches(list, extra)` on season change (rows slide in). `referees` and `difficulty` are lookups by id / matchId. Rows are grouped under pinned UK-date headings, joined by one line that draws itself down; a click opens half-time, matchday, kick-off, referee and FPL difficulty. With `teamId` the markers become W/D/L and that team is bold. The scroll box is capped to the window height (`100dvh - 300px`, at least 260px) so the card fits on smaller laptop screens. Narrow boxes show three-letter codes; very narrow ones (side cards) also drop the arrow and match count and shrink the crests. Example in `js/gallery.js`.
- Progress (`js/progress.js`, every page): `ProgressBar.bar(el, { label, helper, value, max, format, tone, size:'sm'|'md'|'lg' })`, `ProgressBar.ring(el, { label, value, max, format, tone, size: px })`, `ProgressBar.segments(el, { label, value, segments: 5, format, tone })` (blocks, for difficulty 1–5; without a label the value sits beside the blocks). Each returns `{ set(value, { max, tone, label, helper }) }` and springs from its current value; `format(value, percent, max)` sets the shown text. Tones: accent (default), silver, win, loss, draw, muted. Silver for season progress; win/loss only for truly good/bad numbers (the demo colours difficulty 1–2 green, 4–5 red). Markup: `<div data-progress="bar|ring|segments" data-value data-max data-label>`.
- Pagination (`js/pagination.js`, load it after `js/table.js`, only on pages with paged tables): `Pagination.table(el, { ...DataTable options, rows, pageSize: 10, noun: 'players' })` gives a table with a footer ("Showing 41–50 of 451 players" + page control); it sorts the full list and slices a page, and sorting or `setRows(all)` goes back to page 1. Set `pageSize` equal to the rows you want visible (it sets `visibleRows`), so there's no scroll inside the table. The control alone: `Pagination.create(el, { count, page, label, onChange })` → `{ page, setPage, setCount }`. The table gained `onSortChange(sort)` and `DataTable.sortRows(rows, columns, sort)` for this.
- Component gallery: `components.html` (not in the sidebar) shows every built component; add a demo there for each new one.
- Page scripts are plain `<script defer>` files that share one global scope, so wrap each file in `(() => { ... })();` and expose only what other code needs on `window`.
- Fetch 21st.dev component code with the 21st.dev MCP (`search`, then `get_component`); the user has a paid plan.
- Home page content is still to be decided.
- Components: come from 21st.dev (React). The user picks each one from options Claude finds; Claude fetches the code and rebuilds it in plain HTML, Tailwind and JavaScript (no React), restyled to our colours and fonts. For animations use the vanilla `motion` library (springs). Flag anything that can't be translated well before building. The full list and status is in `design/components.md`; ask for one component at a time, in that order.
- Data: one global season switcher (defaults to the current season). Show a "partial season" note for 2026/27. Teams, players and matches link through to their pages.
- Responsive: designed for desktop, must still work on a phone.
- Working style: ask only a few questions at a time and move in small steps.

## Known data limits

- 3 scorers differ from football-data.org by one goal each; the match-by-match count is used.
- Loans appear as normal transfers.
- Past-season FPL data comes from a community archive (vaastav/Fantasy-Premier-League), not an official source.
