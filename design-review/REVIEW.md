# Design review — Premier League stats dashboard

Date: 2026-12-01 · Reviewer: design pass (editorial + responsive) · No project files changed apart from this review and `design-review/screenshots/`.

> Status (2026-12-02): the phone shell (bottom nav, full-width content), the Players/Standings/Season comparison phone card lists, the scrollable bump chart, the Home leader restack, the compact match rows, the player/team detail card lists, the stats-card phone layout, the 1000px narrow Players table/whole-row standings, the 2-column laptop stats cards, the 768–960 tablet card lists, the one-column tablet Home bento and the quiet H2H empty state are implemented; the rest of this list is unchanged.

## How this was checked

- Read `CLAUDE.md`, `data/README.md`, `design/components.md`, `src/input.css` tokens.
- Ran `npm run dev` and walked all 8 pages: Home, Standings, Teams, Players, Matches, Head-to-head, Scorers and stats, Season comparison.
- Captured every page at 1440×900 (desktop), 1000×650 (the user's laptop) and 390×844 (phone); plus filled states: Arsenal team page, Haaland player page, a club-filtered Matches view, Stats Clubs and Records tabs, a filled head-to-head, a two-season comparison, Standings Home view at matchday 3, the stale-data tooltip and the search overlay.
- Rendered in headless Chrome (WebKit for the first pass). Chromium full-page capture repeats fixed elements on very tall pages, so the 390px Scorers page is supplied as three viewport slices (`stats-390-p1..p3.png`); all other pages are single full-page images.
- Full-page captures on pages with entrance animations were taken after scrolling the page once, so the reveal animations had run.
- Data snapshot: 2026/27 up to matchday 8 (25 Oct 2026). See "Data problems" below.

## Impact and effort

- **Impact**: High = blocks reading/using the page at a common size; Medium = noticeably worsens comprehension or trust; Low = polish.
- **Effort**: S ≈ under half a day; M ≈ 1–2 days; L ≈ 3+ days.

---

## Ranked issue list

| # | Page | Impact | Issue | One-line fix | Effort |
|---|---|---|---|---|---|
| 1 | Global | High | On phones the collapsed rail + 104px left padding leaves a 226px content column (measured). Everything downstream breaks or truncates. | Hide the rail below 768px and use a bottom nav (or a drawer); remove the left padding so content gets ~350px. | M |
| 2 | Players / Standings / Seasons | High | Phone tables scroll horizontally with no cue: Players shows only the Player column (176px viewport vs 858px table), Standings only `#` and `Club`, Seasons only `Club`. | Below 768px render rows as cards (name + 3–4 key figures), or pin the club/player column and show 2–3 priority metrics. | L |
| 3 | Home | High | Phone leader card is broken: `#leader-name` is 22px wide, "Man City" is clipped behind the 72px crest, chips and stats stack loosely; the card is 489px tall. | Restack the leader card at <768px: name full width, crest below/beside at 56px, stats in one 4-up row. | S |
| 4 | Players | High | On the 1000px laptop the table overflows by ~92px; xG and **FPL pts** (the default sort column) are off-screen with no visible horizontal scrollbar. | Trim columns/gaps at <1100px, or keep FPL pts sticky on the right. | M |
| 5 | Matches | High | Club names are ellipsised at 1000px ("Bournem…", "Ipswich T…") and disappear entirely at 390px — match rows become crests, a time and two red chips. | Reserve name width; switch to three-letter codes earlier; on phones put each team name above/below the kick-off time. | M |
| 6 | Home / Matches / Head-to-head | High | Stale data is presented as future: on 1 Dec, Matchday 9 (31 Oct) is "to play" / "Coming up", and H2H's "Next meeting" is Sunday 29 Nov. Only the red pill hints at it. | Refresh the data, and when a round's date has passed without results label it "No result in data" rather than "to play/Coming up". | S |
| 7 | Scorers and stats | High | On phones the 9 leaderboard cards render at 226px: names truncate to 2–3 characters ("Jo…", "Ko…", "Hi…"), and the page is 6,222px tall. | Mobile card layout: full-width lists without the leader photo panel, or a single tabbed leaderboard list. | M |
| 8 | Season comparison | High | Phone bump chart is a 240×200 thumbnail with overlapping labels, and the 20-chip legend stacks in one ~600px column. | Hide the chart below 768px (show a ranked table) or give it a 700px min-width inside a horizontal scroller; 2-column legend. | M |
| 9 | Global | Medium | Bright win green `#30D158` / loss red `#FF453A` carry every form, difficulty, streak and "Out of date" state. The brief asks for slate blue, sage and sand; sage/sand are absent and the green/red are the loudest things on several pages. | Add sage/sand tokens for routine good/bad/difficulty states (e.g. sage `#A8BFA0`, sand `#D7C6A3`), reserve saturated red for real errors. | M |
| 10 | Season comparison | Medium | The chart's spare palette (`SPARES` in `js/seasons.js`) is teal, **gold, orange, violet, pink, lime** — violet/pink/yellow/lime are explicitly ruled out and appear once many clubs are switched on. | Replace the spares with desaturated slate/sage/sand variants. | S |
| 11 | Global | Medium | "Out of date" is the first, loudest element in six page headers; the only explanation is a hover tooltip that covers the season switcher and tells the user to "Run npm run update". | Turn it into a quiet sand note ("Data to 25 Oct") next to the date, with the action in a details popover; make it focusable. | S |
| 12 | Standings | Medium | Three unrelated controls share one row: "Games" above the segmented control, "Table after" above the slider's left edge, "Matchday 8 (latest)" far right; on phones "Table after" wraps and the value sits away from the slider. | One control bar: Games left, "After MD 8" label+value attached to the slider's right end. | S |
| 13 | Standings | Medium | The table box cuts a row mid-height at the card edge on both laptop and desktop (only 8–14 of 20 rows visible); the CL/relegation key sits below the fold on a 1000×650 screen. | Size the box to whole rows and make the header sticky; or relax the `100dvh - 230px` cap slightly so the key fits. | M |
| 14 | Players | Medium | Pagination pages 50 players while the box shows 6–13 rows and scrolls internally: scroll inside 50, then page. | Set `pageSize` to the visible count (10–15) and remove the inner scroll (or drop pagination). | S |
| 15 | Matches | Medium | Club view repeats "1 match" on every date heading (30+ times) because each date is its own group. | Hide the group count when a group holds one match. | S |
| 16 | Matches | Medium | The round summary has an unlabelled orphan line "Saturday 31 October, 15:00" between "Biggest game" and "Games by day" — it reads as a stray heading. | Put the kick-off inside the biggest-game sub-card as "1st v 3rd · Sat 31 Oct, 15:00". | S |
| 17 | Matches | Medium | The round summary card stretches to the list card's height and leaves ~150px of empty card; club view keeps a "Matchday 9" picker that appears to control the full-season view but exits it. | Let the summary keep its natural height; in club view relabel the picker "Jump to round" or hide it. | S |
| 18 | Matches | Medium | Match rows order is chip → name → crest · time · crest → name → chip; the difficulty chip floats far from the team it describes, and reading order is unusual. | Crest → name, difficulty chip directly after the name at the row edge. | S |
| 19 | Head-to-head | Medium | The empty state's decorative skeleton rows (grey bars with scribble icons) read as a failed load, not an illustration, and dominate the phone. | Replace with a single crest-vs-crest mark or a short "Pick two clubs" illustration; remove the fake rows. | S |
| 20 | Head-to-head | Medium | Filled view: "Scorers in these games" has 12 one-goal rows and fades, while "Next meeting" is mostly empty next to it. | Top 5 scorers + "+N more"; let the two cards size independently. | S |
| 21 | Head-to-head | Medium | Two 370px pickers sit at the left of a 1440px row with a stray "v" glyph between and ~400px of dead space; on phones a "v" floats alone between the stacked pickers. | Centre the pair or put the VS between two equal fields on one line, and drop the glyph when stacked. | S |
| 22 | Scorers and stats | Medium | At 1000px the three-column grid squeezes cards to ~215px and truncates most names ("Kostoul…", "Hinshel…", "N. Jack…"). | Two columns below 1200px; keep three only where names fit. | S |
| 23 | Scorers and stats | Medium | Joint leaders appear twice and inconsistently: "Clean sheets" shows Raya 5 in the panel and Verbruggen `=1` 5 in the list; "Goals + assists" shows Groß in the panel and Haaland `=1` 9 in the list, while other boards exclude the leader. | Either always exclude all joint leaders from the list, or always include the #1 row in both places. | S |
| 24 | Season comparison | Medium | Lines are identified only by right-edge crests; the left/middle columns have no names and the legend swatches are 8px dots. | Label clubs at each column (or add a hover callout), and enlarge the swatch to 10–12px. | M |
| 25 | Season comparison | Medium | The legend lists all 20 clubs across 3–4 rows under the chart, most not on it; it pushes the card tall and dilutes focus. | Show only the clubs on the chart + an "Add club" combobox. | S |
| 26 | Season comparison | Medium | "Points per game": the table clips a row mid-height on desktop and shows only Club on phones; the per-season bars are tiny grey dashes that barely differ, and "Not in league" repeats. | Real bars on a shared 0–3 scale (or just the numbers + delta), mobile row cards. | M |
| 27 | Home | Medium | Bottom-row lists cut a row in half at the card edge (ARS 2-0 EVE half-visible, AVL fixture faded out); the fade starts mid-text. | Fit the box to whole rows and fade only the last 24px, or show a "N more" line. | S |
| 28 | Home | Medium | "Ahead of Arsenal on GD +3" — three of what? It reads as points but is goal difference. | "GD +11 to +8" or "3 goals better". | S |
| 29 | Stats / Matches / Seasons | Medium | Cards in the same row force equal heights, leaving large dead areas: Matches summary, H2H "Next meeting", Seasons "Risers and fallers". | Align cards to start; let shorter cards keep their natural height. | S |
| 30 | Global | Low | Search results repeat "Page" under every row inside a "Pages" group. | Drop the subtitle for page hits. | S |
| 31 | Global | Low | Phone page titles wrap awkwardly: "Head-to-" / "head", "Scorers and stats" two lines, "Season comparison" two lines. | One smaller type step at <480px; keep "Head-to-head" on one line with a smaller size. | S |
| 32 | Teams (team page) | Low | Header says "Goal difference 8" where the rest of the app says +8. | Prefix with `+` for positive GD. | S |
| 33 | Teams (team page) | Low | The League position chart is one flat line at rank 2 with most of a 300px card empty and a 1–20 axis. | Invert the rank axis and fit to the club's range (e.g. 1–8), or replace with a compact rank strip + "2nd all season". | M |
| 34 | Home | Low | "Top of the table" wraps to two lines at 1000px while neighbouring titles stay on one. | Title "Top 6" / "The top six", or give the card 3 columns. | S |
| 35 | Head-to-head | Low | "1 Arsenal wins" grammar (also "1 Man City wins"). | Singular/plural copy. | S |
| 36 | Scorers and stats | Low | Leader photos sometimes have light/white backgrounds (Raya) or clip heads at the panel edge (Groß); upscaled photos look soft at 200px. | Use transparent cut-outs and a consistent crop/mask; 2× source images. | M |
| 37 | Scorers and stats | Low | Card lists end at 9 rows on some boards and 10 on others (tie expansion), leaving uneven bottoms. | Cap to the same visible count or fill with a subtle "more" row. | S |
| 38 | Season comparison | Low | Three outlined season checkboxes become three full-width boxes stacked on phones (~250px of header). | Chips in one horizontal scroller. | S |
| 39 | Matches | Low | Intro sentence wraps with "difficulty." alone on line two at 1440 and 1000. | Shorten to "Results and fixtures by matchday. Open a match for details." | S |
| 40 | Global | Low | The collapsed rail has no brand mark (first item is "Collapse") and the Season comparison icon reads as a chain/atom; collapsed labels are hover-only. | Add a small wordmark/PL mark; re-pick the comparison icon. | S |
| 41 | Teams | Low | On phones 20 club cards stack into a 4,115px column. | Two compact columns (crest + name + pts) below 768px. | S |
| 42 | Global | Low | Card micro-labels sit at 10–11px; on the 1000px laptop the tables' secondary lines are hard to read. | Raise the smallest label step to 11–12px with tabular figures. | S |

---

## Per-page notes (evidence)

### Home (`index-*.png`, `home-390-leader.png`)
- The desktop composition is the strongest: one shine card for the leader, a six-row table, then three lists. Clear hierarchy, good use of restraint.
- Phone is broken: the leader name element is 22px wide at 390, so the crest covers "City"; the partial-season chip on its own line adds noise; top-of-table truncates club names to 1–2 letters.
- "Top of the table" shows GD and Pts but no played count, and loses the season context if the user scrolls past the header.
- The two match cards need whole rows; both currently cut one.
- The "Matchday 9 Coming up" card uses 31 Oct dates as future events (stale data).
- Season pill + partial chip + out-of-date pill = three ways of saying "this is provisional".

### Standings (`standings-*.png`, `standings-home-md3-1440x900.png`)
- The table itself is excellent: quiet header, right-aligned numbers, form pills, change badges with tooltips, clear zone lines.
- The controls row is the weak point: three labels float at different x positions; on phone "Table after" breaks onto two lines while the value is at the far right.
- At 1000×650 only 8 rows fit and the key is below the fold; a row is cut mid-height at the box edge.
- Home/Away views work, but the change badges still show overall movement (no label says "since matchday 2 in this view").
- Form pills sit almost against the card's right padding.

### Teams (`teams-*.png`, `team-arsenal-1440x900.png`)
- The crest grid is clean and premium; the giant faint position number is a nice, non-gimmicky device, and the crest edge treatment makes dark crests readable.
- The team page header is strong (watermark, cut-out crest, stat strip), but "Goal difference 8" should be "+8".
- League position chart: a horizontal line at rank 2 in a full-height 20-rank plot. Most of the card is empty; the axis is more prominent than the story.
- Next 5 fixtures, Form, Home and away, Current runs: dense but scannable. Home/away split verified (Arsenal 9–2 home, 4–3 away = 13–5, matching the header).
- Phone: one column of 20 cards = a 4,115px scroll; two columns would halve it.

### Players (`players-*.png`, `player-haaland-*.png`)
- The list is the best dense table in the app at 1440: sortable, paged, photos with initials fallback, clean two-line names.
- At 1000 the table overflows horizontally: xG is cut and FPL pts is gone — the default sort metric. The horizontal scrollbar is below the fold/inside the table box.
- Pagination + internal scroll double up: 50 per page, 6 rows visible on the laptop.
- Position filter clips MID/FWD on phone (176px control, 274px content).
- Player page is strong: editorial header, FPL bar chart, season numbers, match log, career cards. The match log's newest-first order is correct (the DOM order differs because rows are absolutely positioned).
- Chart data matched the match log on inspection (FPL 2, 13, 9, 9, 6, 6, 13, 8); the "G / 2G" goal markers above bars can read as numbers at a glance.

### Matches (`matches-*.png`, `matches-club-1440x900.png`)
- The single-round view is the best fixture list in the app at 1440: date groups, timeline, clear kick-off, difficulty chips, expandable rows.
- Laptop and phone both lose club names; the row degrades to crest + time + chip, which is unreadable.
- Club view repeats "1 match" per date; the matchday picker is still visible although the view is the whole season.
- Round summary: good big-game callout, but the orphan kick-off line and the empty lower half hurt it.
- On phones the matchday dropdown truncates to "Match…".

### Head-to-head (`head-to-head-*.png`, `h2h-filled-1440x900.png`)
- Filled state is one of the best-looking pages: club-colour face-off, huge win/draw numbers, split bar, mirrored stats.
- Verified data: 4 meetings, Arsenal 1–2–1 Man City, goals 9–6, next meeting 29 Nov (in the past, stale data).
- Empty state is the main problem: fake skeleton rows look like a loading failure, and the page is mostly dead space.
- "Scorers in these games" is a long tail of nine players on 1 goal; it should collapse.
- Side-by-side bars: the longer-bar rule is stated in the subtitle and holds; "Conceded" correctly inverts.
- Grammar: "1 Arsenal wins".

### Scorers and stats (`stats-*.png`)
- Players tab is a well-organised leaderboard wall at 1440; the photo panels give it identity.
- The three-column layout is too tight at 1000 (names truncate) and unusable at 390 (226px cards, 2–3-character names, 6,222px page).
- Joint-leader duplication is the main logic inconsistency: some boards exclude the leader from the list, others start at `=1` with the co-leader.
- Clubs tab: good density and useful copy ("Games without conceding, out of 8", "Won after trailing at half-time"). Rank ties on clean sheets verified correct.
- Records tab: the stacked result bars and rings are clear; "Goals per game" bars are small but labelled. Biggest wins / highest-scoring games duplicate content by design and work.

### Season comparison (`seasons-*.png`, `seasons-two-1440x900.png`)
- The bump chart is the memorable element on desktop and the two-season version reads better than the three-season one.
- Identification relies on the right-edge crest; swatches are 8px; all 20 clubs sit in the legend below.
- Phone: the chart is a thumbnail, the legend is a single 20-row column, and the points table loses every column except Club.
- "Risers and fallers" leaves ~120px of dead space under the four rows.
- "Ins and outs" for two seasons correctly says "with a season between".
- Spare chart colours include pink/violet/yellow/lime, against the brief.

---

## Bugs and data problems found

1. **Data is five matchdays stale and the UI treats past fixtures as future.** Last result 25 Oct (MD8); today is 1 Dec. The pill's tooltip says "40 matches have kicked off since with no result here." Matches opens MD9 (31 Oct) labelled "to play"; Home labels it "Coming up"; H2H "Next meeting" is 29 Nov. Fix the data (`npm run update` needs `.env`, which was not read) and change the copy so a past, result-less round is not sold as upcoming.
2. **Mobile layout is structurally broken, not just tight.** Content column 226px; Players table 176px vs 858px of columns; the Home leader name is 22px wide. This is the collapsed rail's 104px left padding plus page padding.
3. **No numeric data inconsistencies in spot checks.** Verified: Standings totals (P/W/D/L/GF/GA/GD/Pts and home/away split for Arsenal = 13–5), H2H record and goals, clean-sheet joint ranks, and the player match log vs the FPL chart. This is a layout/copy problem set, not a stats-engine problem.
4. **The stale badge is not keyboard reachable** (a span, hover-only tooltip), and its tooltip overlaps the season switcher.

## What I could not check

- Page-change view transitions, reduced-motion behaviour, and keyboard/screen-reader flows beyond the search shortcut and the accessible table markup.
- Hover-only polish in a real pointer session (one tooltip was confirmed by programmatic hover; difficulty/stat tooltips were not individually inspected).
- Charts inside hidden Team tabs after a tab switch (the Team page Overview was checked; Squad/Stats/Transfers tabs were not opened).
- Safari/Firefox and a real phone; captures are headless Chromium at emulated sizes.
- The 390px Scorers page as a single full-page image: both capture engines repeat fixed elements or blank out on a 6,222px page, so viewport slices are provided instead.
- Live data freshness beyond the tooltip (no `.env` read, per the safety rules).

## Best and worst in shape

- **Best:** Head-to-head (filled) and Teams. The Home desktop composition is a close third.
- **Worst:** Scorers and stats on phone; Season comparison on phone; Players on the 1000px laptop.
