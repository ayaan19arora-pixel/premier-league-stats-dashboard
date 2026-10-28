# Data guide

Seasons are named by the year they start: `2024` = 2024/25, `2025` = 2025/26, `2026` = 2026/27 (in progress).
Everything is rebuilt by `npm run update`, which fetches, cleans, computes and validates. Run it after each matchday.

| Folder | What it is |
|---|---|
| `raw/` | Untouched downloads (football-data.org and FPL). Never edited by hand. |
| `clean/` | Flat tables the dashboard reads. |
| `computed/` | Stats worked out from the clean tables. |

Teams are always identified by `teamId` (football-data.org id, same across seasons). Join names and crests from `teams.json`.

## clean/

| File | One row per | Notes |
|---|---|---|
| `teams.json` | club | crest URL, stadium, colors, seasons played |
| `matches.json` | match | scores, half-time scores, `result` H/D/A, `refereeId`. Unplayed matches have null scores. Dates are UTC. |
| `standings.json` | team, season, type (total/home/away) | `form` is newest result first. Only `total` has form from the API (see `computed/form.json`). |
| `coaches.json`, `referees.json` | coach per team per season, referee | |
| `squads.json` | player in a club's squad list per season | `playedInPremierLeague`, `premierLeagueMinutes`, `appearances` show whether they played any league minutes that season. Players with none are kept. |
| `scorers_footballdata.json` | scorer | football-data.org's own top 100 per season, kept for comparison only |
| `players.json` | person | photo URLs (`photoUrl`, then `photoUrlFallback`; a few have neither, show initials), `status`, last match, current club |
| `player_matches_<season>.json` | player per match played | minutes, goals, assists, cards, xG, FPL points. Linked to `matchId`. |
| `player_stats.json` | player per club per season | stats split by club. `transferredIn`, `transferredOut`, `transferredOutToTeamId`, `leftPremierLeagueAfter`, `firstMatchDate`, `lastMatchDate` |
| `player_seasons.json` | player per season | clubs added together, plus end-of-season FPL price and ICT index |
| `transfers.json` | club move | `transfer`, `left_premier_league`, `returned_to_premier_league`. Has last/first match dates. |
| `top_scorers.json` | goalscorer per season | every scorer (not capped at 100), ranked. Includes football-data's count for comparison. |
| `fixture_difficulty.json` | match | FPL difficulty 1 (easy) to 5 (hard), separately for the home and away team |
| `team_strength.json` | team per season | FPL strength ratings behind the difficulty |

## computed/

| File | Contents |
|---|---|
| `position_by_matchday.json` | the league table after every matchday (ranked by points, goal difference, goals scored) |
| `form.json` | last 5 results per team: overall, home and away |
| `team_season_stats.json` | clean sheets, both-teams-scored, halves, half-time conversion, home/away splits, biggest win/defeat |
| `streaks.json` | longest and current streaks (win, unbeaten, loss, winless, clean sheet, scored, failed to score) |
| `head_to_head.json` | every pairing of clubs with all meetings in these three seasons |
| `records.json` | per season: goals per match, result split, biggest wins, highest scoring |
| `fixture_run.json` | each club's next 5 fixtures with difficulty and average (current season) |

## Things to know

- **Transfers.** Moves are worked out from which club a player played for in each match. A player missing from a season's FPL list has left the league; `fromClubRelegated` marks when their club went down. Loans look like transfers. A move shows as `same_season` only when both clubs' matches are in the data.
- **Goals.** Player goals plus own goals add up to every scoreline and every club total. The 3 scorers that differ from football-data.org (Trossard 2024, Wirtz and Van Hecke 2025) are off by one goal each. The free API has no per-match scorers, so we can't tell which is right. We use the match-by-match count.
- **Player ids.** `fplCode` is the stable id across all player tables. `playerId` (football-data.org) is filled for most players but is null for about 7%, mostly players who have left.
- **Past seasons** of FPL data come from a community archive (vaastav/Fantasy-Premier-League), not an official source. The current season comes from the live FPL API.
- **Matchday.** The league's scheduled round (1 to 38). A club with a postponed match has played fewer games than the matchday number.
- **Times** are UTC. Convert to UK time in the UI.
