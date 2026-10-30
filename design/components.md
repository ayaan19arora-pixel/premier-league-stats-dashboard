# Component checklist

Components come from 21st.dev (React). Each one is rebuilt in plain HTML, Tailwind and JavaScript, restyled with our colours and fonts.
The user picks each component; Claude rebuilds it and shows it in the browser before moving on.
Every built component is demoed on the gallery page: http://localhost:3000/components.html (not in the sidebar; demo code in `js/gallery.js`).

Status: `todo` → `picked` (user sent it) → `built` → `approved`.

## 1. Page shell (every page)

| # | Component | 21st.dev category | Used for | Status |
|---|---|---|---|---|
| 1 | Collapsible sidebar | Sidebars | Main navigation: icons only, or icons with labels. Built from 21st.dev "expandable tabs", made vertical (`js/sidebar.js`) | approved |
| 2 | Season switcher | Tabs (segmented style) or Selects | Top right of page headers. Built from 21st.dev "Segmented Control" by halaska-studio (`js/season.js`) | approved |
| 3 | Tooltip | Tooltips | Sidebar labels when collapsed, explaining stats. Built from 21st.dev "Animated Tooltip" by dev.shejanmahamud (`js/tooltip.js`) | approved |
| 4 | Loading state | Spinner Loaders (skeleton style) | While data loads. Built from 21st.dev "Skeleton Swap" by ddoemonn (`js/skeleton.js`) | approved |
| 5 | Empty state | Empty States | When there's no data yet (early season, no matches). Built from 21st.dev "Empty State with Marquee" by shadcnui-blocks (`js/empty.js`) | approved |

## 2. Building blocks (most pages)

| # | Component | 21st.dev category | Used for | Status |
|---|---|---|---|---|
| 6 | Card | Cards | The main container for almost everything. Everyday: 21st.dev "Spotlight Card" by preetsuthar17 (`.card`). Special: "Shine Border Stats Card" by shadcnspace (`.card-shine`). Code in `js/card.js` + `input.css` | approved |
| 7 | Page layout grid | Grids & Bento | Arranging big cards on each page. Built from 21st.dev "bento grid 01" by avanishverma4 (`.bento` + `js/bento.js`) | approved |
| 8 | Data table | Tables | League table, player stats, scorers. Combines 21st.dev "Sortable Table" (ddoemonn), "Table" proximity hover (micka_design) and "Animate Table Motion" (tailwind-admin) in `js/table.js` | approved |
| 9 | Stat / KPI block | Stats & KPIs | Big headline numbers (goals, points, clean sheets). Built from 21st.dev "Tweenly Chart KPI" by mirukullacode (`js/kpi.js`, `KpiCard`) | approved |
| 10 | Animated number | Numbers | Numbers that count up when they appear. Comes with the KPI card (`js/kpi.js`, `CountUp` / `data-count-up`) | approved |
| 11 | Badge | Badges | Form (W/D/L), partial-season note, position change. Everyday: 21st.dev "Pill" (haydenbleasel) + "Status" (diceui). Special: "Tier Badge" (abushaidislam7). All in `js/badge.js` | approved |
| 12 | Avatar | Avatars | Player photos with initials fallback, crests. Our own small version of 21st.dev "Reshaped Avatar" + "Astryx Avatar" groups (both were package wrappers) in `js/avatar.js` | approved |

## 3. Finding and filtering

| # | Component | 21st.dev category | Used for | Status |
|---|---|---|---|---|
| 13 | Search bar | Search Bars | Find a team or player. ⌘K / Ctrl K search based on 21st.dev "Expanding Search Dock" (moumensoliman) with our grow-from-button animation and border beam (`js/search.js`) | approved |
| 14 | Select / combobox | Selects | Pick teams for head-to-head, sort options. Built from 21st.dev "Combobox" (halaska-studio) with crests/photos (`js/combobox.js`) | approved |
| 15 | Sub-page tabs | Tabs | Sections inside a page (e.g. team: overview, squad, fixtures). Combines 21st.dev "Animated Tabs" by educalvolpz (underline, sliding line, keys) and "Animated Tabs" by kuratlielia (overflow arrows, faded edges, height-morphing panels) in `js/tabs.js` | approved |
| 16 | Toggle | Toggles | Show/hide options (e.g. home/away split). Built from 21st.dev "Switch" by halaska-studio, Spring switch demo (`js/toggle.js`) | approved |

## 4. Page-specific

| # | Component | 21st.dev category | Used for | Status |
|---|---|---|---|---|
| 17 | Profile header | Profiles or Heroes | Big team and player headers with large photos and crests. Built from 21st.dev "Portfolio Hero" by waleedkibhen, reworked into an editorial layout (`js/profile.js`) | approved |
| 18 | Match / fixture list | Lists | Results and upcoming fixtures. Built from 21st.dev "Timeline" by kuratlielia, with the slide-in from "Animated List" by rmahammad (`js/matches.js`) | approved (fit on smaller screens to fix in the responsive pass) |
| 19 | Progress bar | Progress | Fixture difficulty, minutes played, share of team goals. Combines 21st.dev "Progress" by edwinvakayil (bar + ring) and the segmented "Progress Bar" by jatin-yadav05 (`js/progress.js`) | approved |
| 20 | Pagination | Paginations | Long player tables. Built from 21st.dev "Pagination" by ddoemonn, plus the "Showing 1–10 of N" line from anubra266 (`js/pagination.js`) | approved |
| 21 | Slider | Sliders | The table after any matchday (Standings). Built from 21st.dev "Slider" by micka_design, Steps demo, single value only (`js/slider.js`) | approved |
| 22 | Bump chart | Charts | Club positions across seasons (Season comparison). Built from 21st.dev "Bump Chart" by starc007; the download only had the wrapper, so the plot, legend and tooltip were rebuilt from its description and demo (`js/bump.js`) | approved |

## Charts

Charts use ApexCharts, not 21st.dev. The "Charts & Data Viz" category is only for style ideas.

## Options for later (not chosen)

Round picker (Paginations or Carousels), team of the week, show/hide toggles in the style of Sofascore.
