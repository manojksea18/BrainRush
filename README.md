# BrainRush

*Think. Guess. Learn. Repeat.*

A knowledge and IQ-style gaming platform whose factual questions come only from automatically collected, verified public data.

## Layout

| Path | What it is | Runs as |
|---|---|---|
| `web/` | Next.js (App Router, JS), Tailwind, shadcn/ui (Base UI), lucide | Vercel |
| `server/src/index.js` | Express 5 REST API: auth, users, admin | Render web service |
| `server/src/worker.js` | BullMQ background worker (knowledge engine) | Render background worker |

The API and worker share one codebase (`server/`) so they share Mongoose models and queue definitions. That is the "modular monolith + separate worker" layout. The API never needs Redis or the worker to serve gameplay.

The browser only talks to `web`. `web` proxies `/api/*` to the API (`next.config.mjs` rewrites), so the httpOnly auth cookie is first-party and no cross-site cookie setup is needed.

## Status by phase

- **Phase 1 (done):** project foundation, MongoDB, Redis/BullMQ queue definitions, env config, JWT auth in httpOnly cookies, `player`/`admin` roles, landing, login, register and dashboard pages, and tests.
- **Phase 2 (done):** automated knowledge engine: source registry, Wikidata and World Bank connectors, extraction, normalization, deterministic verification, the verified-fact store, scheduled background jobs.
- **Phase 3 (done):** question generation from verified facts (5 formats), OpenAI wording with a template fallback, a 9-check validation pipeline plus optional AI language review, duplicate detection, publishing, and automatic quarantine when facts change.
- **Phase 4 (done):** game engine with server-side sessions, five modes, timers, scoring, XP and levels, daily streaks, player stats, guest play, results and answer review, and the play, game and results screens.
- **Phase 5 (done):** retro arcade redesign, achievements, the numbered Daily Brain Challenge with sharing and an archive, Unlimited mode, themed packs, sound effects, leaderboards (daily, weekly, all-time, per skill area), public player profiles with a 30-day score chart, and the rebuilt dashboard and landing page.
- **New modes (Dec 2026):** Yeti Chase, Triple Dare and Avalanche.
- Phases 6–7: not started. The cognitive puzzle engine (spec §7) isn't scheduled in any phase yet.

## Prerequisites

- Node.js 22.9+ (uses `node --env-file-if-exists`)
- MongoDB 7+ (local, or a free MongoDB Atlas cluster)
- Redis 7+ (needed only by the worker; local, or Upstash/Render Key Value)

macOS (Homebrew):

```bash
brew tap mongodb/brew && brew install mongodb-community redis
```

```bash
brew services start mongodb-community && brew services start redis
```

## Local development

```bash
cd server && npm install && cp .env.example .env
```

Edit `server/.env` and set `JWT_SECRET` to the output of:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Or, from the top `BrainRush` folder, start the API and web app together (the worker still runs on its own, with `npm run worker`):

```bash
npm run setup && npm run dev
```

Or run each in its own terminal:

```bash
cd server && npm run dev
```

```bash
cd server && npm run worker:dev
```

```bash
cd web && npm install && cp .env.example .env.local && npm run dev
```

Open http://localhost:3000.

### Make an admin

The API never accepts a role from the client. Register normally, then run:

```bash
cd server && npm run make-admin -- you@example.com
```

## Environment variables

`server/.env`:

| Var | Required | Meaning |
|---|---|---|
| `MONGODB_URI` | yes | Mongo connection string |
| `JWT_SECRET` | yes | ≥32 random chars, signs auth tokens |
| `REDIS_URL` | worker | `redis://` or `rediss://` (TLS) URL |
| `PORT` | no | default 4000 |
| `JWT_EXPIRES_IN` | no | default `7d` |
| `CORS_ORIGINS` | no | comma-separated origins, default `http://localhost:3000` |
| `NODE_ENV` | no | `production` turns on `Secure` cookies |
| `OPENAI_API_KEY` | no | Turns on AI wording and review. Without it, questions use template wording. |
| `OPENAI_MODEL` | with key | Model for wording; a small, cheap one is enough |
| `OPENAI_REVIEW_MODEL` | no | Model for the language review (defaults to `OPENAI_MODEL`) |
| `HTTP_USER_AGENT` | prod | User-Agent sent to external APIs; include contact info |

`web/.env.local`: `API_URL`, the API base URL that the `/api` proxy targets.

## Tests

```bash
cd server && npm test
```

The tests use an in-memory MongoDB (`mongodb-memory-server`, which downloads a mongod binary on first run). They cover registration, login, logout, `/me`, tampered tokens, ignoring a client-sent role, disabled users, admin role checks and Redis URL parsing.

## API (Phase 1)

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/health` | – | `{ ok, mongo }` |
| POST | `/api/auth/register` | – | `{ email, username, password }`, rate-limited |
| POST | `/api/auth/login` | – | `{ email, password }`, rate-limited |
| POST | `/api/auth/logout` | – | clears cookie |
| GET | `/api/auth/me` | user | current user |
| GET | `/api/admin/users?page&limit` | admin | paginated users |

## Deployment

1. **MongoDB Atlas:** create a cluster, a database user and a network rule, then copy the `mongodb+srv://` URI.
2. **Redis:** create a Render Key Value or Upstash instance and copy the `rediss://` URL.
3. **Render web service** (root `server`): build `npm install`, start `npm start`. Set `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `REDIS_URL` and `CORS_ORIGINS=https://<your-vercel-domain>`.
4. **Render background worker** (root `server`): build `npm install`, start `npm run worker`, same env vars.
5. **Vercel** (root `web`): set `API_URL=https://<your-render-service>.onrender.com`.

## Knowledge engine (Phase 2)

```
source-discovery (every 10 min) ─► data-collection ─► fact-extraction ─► fact-verification ─► verifiedFacts
data-refresh (daily 03:00 UTC): expire stale facts, re-schedule their sources, prune old raw data
```

| Stage | Code | What it does |
|---|---|---|
| Sources | `server/src/knowledge/sources.js` | Source definitions synced to the `sources` collection on worker start. Code owns how a source is fetched; `active` and `frequencyHours` belong to admins and are never overwritten. |
| Discovery | `jobs/discovery.js` | Enqueues collection for due sources. Job id is per source per time slot, so a source is never queued twice. |
| Collection | `jobs/collection.js` | Calls the connector and upserts each row into `rawFacts` keyed by `sha256(source + row)`. Re-collecting identical data creates nothing new. A response under 50% of the previous row count is refused and the previous batch stays current. |
| Extraction | `jobs/extraction.js` + `connectors/*` | Turns rows into observations `{subjectKey, predicate, value, unit, observedAt}`. Units are converted to canonical ones (`knowledge/normalize.js`); unknown units, missing labels or missing keys are stored as `REJECTED` with a reason. |
| Verification | `knowledge/verify.js` | Pure, deterministic rules per predicate (below). Writes `verifiedFacts` with every source observation as a reference. When a value or status changes, the old one is kept in `history`. |

**Verification rules** (`POLICIES` in `verify.js`):

- Values are compared only in the same canonical unit. Numbers must be positive and agree within a per-predicate tolerance: area 5%, population 3%, elevation 0.5%.
- Population is a time series. Values are compared only within the same year, and the newest year that enough sources agree on is published. If that year is more than 6 years old the fact is `OUTDATED`.
- Country area and population need **2 agreeing sources** (Wikidata + World Bank). Other facts may use one source, but only if it is rated `high` or `official`.
- A source giving two different values for the same fact (two capitals, two 2011 censuses) makes it `AMBIGUOUS`. Sources that disagree make it `CONFLICTING`. Neither is published.
- Only `VERIFIED` facts may feed question generation. `confidenceScore` is for information only.

**Run once without Redis** (handy locally): `cd server && npm run pipeline`, or name sources: `npm run pipeline -- wikidata-countries`.

**Admin read endpoints:** `GET /api/admin/sources`, `/api/admin/facts?status=&category=&predicate=&subjectType=&page=`, `/api/admin/facts/summary`, `/api/admin/jobs?queue=&status=`.

> If you change a source's query and its row count drops on purpose, the 50% guard will refuse the new batch. Clear the source's `lastRowCount` in Mongo once to accept it.

## Question engine (Phase 3)

```
question-generation (hourly :15) ─► question-validation ─► question-publishing ─► APPROVED pool
fact changes (verification) ─► QUARANTINED / EXPIRED          daily refresh ─► re-run stuck validations
```

**Who does what.** Code picks the facts, computes the answer, builds the options and sets the difficulty (`server/src/questions/build.js`). The language model only rewrites the question, explanation and fun fact, and never sees anything it could change the answer with. Gameplay never calls the AI.

| Format | Built from | Answer computed as |
|---|---|---|
| `MULTIPLE_CHOICE` | one fact (a capital, an author, a host city…) + 3 believable wrong answers, or 4 subjects of one numeric fact | matching entity id / largest or smallest value |
| `HIGHER_LOWER` | 2 subjects, numeric | larger or smaller value |
| `TRUE_FALSE` | "X is the capital of Y" (half true) or "A has a larger … than B" | entity id equality / value comparison |
| `RANKING` | 4 subjects, numeric | values sorted |
| `ESTIMATION` | 1 numeric fact | the value (Phase 4 scores closeness) |

Questions only compare like with like: the same subject type, unit and, for population, the same year. Values closer than a margin (area and population 10%, elevation 1%) are never compared. Difficulty comes from how close the values are (closest pair ratio ≥2 easy, ≥1.3 medium, otherwise hard); capital multiple choice is medium, capital true/false easy, estimation hard.

**Patterns.**
- Most topics have two or three wordings. The planner picks one (`spec.variant`), so the same sentence doesn't come up every time.
- Wrong answers and false claims come from the same continent, or from an event within 24 years, when there are enough.
- About 80% of two-way comparisons use values within 3x of each other.
- Countries known to have under 300,000 people or 300 km² are left out while at least 20 others remain.
- Questions that name their own answer ("What is the capital of Tunisia?" Tunis) are never made.

**Validation** (`questions/validate.js`). Every question must pass all of these:

| Check | Rule |
|---|---|
| format | options and answer have the right shape for the type; option labels unique |
| category | category slug is in `server/src/categories.js` |
| source | every fact is still `VERIFIED`, unexpired, and was re-verified within `maxFactAgeDays` (60) |
| answer | answer and options re-derived from the current facts match the stored ones |
| difficulty | matches the re-derived difficulty |
| ambiguity | question doesn't contain the answer or any value; near-ties were already refused |
| wording | question names the required subjects and comparison word, in the original order |
| explanation | mentions the answer; every number in it and in the fun fact matches a source value within 1% |
| duplicate | text plus options isn't ≥90% similar to a live question sharing a fact; exact duplicates are blocked by a unique fingerprint (same facts asked the same way) |
| ai-review | *(only with a key)* the model may only flag ambiguity, a change of meaning, a giveaway or grammar problems |

If AI wording breaks a wording or explanation rule, the question falls back to the template text and is checked again. A failing AI call also falls back to templates. Questions move through `GENERATED → VALIDATING → APPROVED` or `REJECTED`. When a fact stops being `VERIFIED` its questions become `QUARANTINED` (or `EXPIRED` if the fact is outdated) and their fingerprint is freed, so a fresh question can be made later.

**Cost controls** (`systemSettings` key `questionGeneration`, defaults in `questions/settings.js`):
- At most `targetPerBucket` (60) live questions per subject type × fact × format.
- At most `maxPerRun` (60) new questions per hourly run, spread evenly across buckets.
- `batchSize` (10) questions per OpenAI request, with structured JSON output.
- Facts are reused across many questions, nothing is planned that already exists, and per-question token counts are stored in `ai`.

**Run once without Redis:** `cd server && npm run generate`.

**Admin:**
- `GET /api/admin/questions?status=&type=&category=&predicate=` lists questions.
- `PATCH /api/admin/questions/:id` with `{ status: "REJECTED" | "QUARANTINED", reason }` takes a question out of play.
- There is deliberately no endpoint to create or edit a question.

Live run (Dec 2026, template wording): 477 approved and 3 rejected (2 near-duplicates, and "What is the capital of San Marino?", which gives away its answer).

### Categories

| Category | Where questions come from |
|---|---|
| Nepal, World Geography, General Knowledge, Science and Technology, History and Culture, Nature and Animals, World Records, Space | Verified facts from the sources under *External APIs* |
| Mathematics, Logical IQ, Visual Intelligence, Estimation | Computed puzzles (`server/src/questions/puzzles.js`): percentages and other maths traps, number and letter sequences, secret codes, syllogisms, ordering clues, symbol patterns, clock angles, solid shapes, everyday quantities. Most formats have several patterns, and generation fills the rarest one first. Each is rebuilt from `{category, type, kind, seed}`, so the validator re-derives the answer the same way as for fact questions. No AI is used. These are not facts, so they have no external source. |

Puzzle generation has its own budget and can be turned off with the `puzzles: false` generation setting.

## Game engine (Phase 4)

| Mode | Question type | Timer | Scoring |
|---|---|---|---|
| Higher or Lower | `HIGHER_LOWER` | 15 s | right/wrong |
| Multiple Choice | `MULTIPLE_CHOICE` | 20 s | right/wrong |
| True or False | `TRUE_FALSE` | 15 s | right/wrong |
| Ranking Challenge | `RANKING` | 40 s | share of pairs in the right order; ×1.2 |
| Closest Wins | `ESTIMATION` | 30 s | log-scale closeness (within 10% counts as correct, 2× off scores 0); ×1.2 |

| Run mode | Length | Rule |
|---|---|---|
| Yeti Chase | endless | You start 5 steps ahead (6 at most). A quick right answer gains one, a slow one holds, a wrong one loses 2, plus 1 more for every 10 questions answered. Caught at 0. |
| Triple Dare | 10 questions | You see the topic, difficulty and format, then stake ×1, ×2 or ×3. A wrong answer costs 75 × (stake − 1). The score never drops below 0. |
| Avalanche | 60 seconds | True/false and higher/lower only. The clock runs through the whole game and a wrong answer takes 3 s off it. |

**Points** (`server/src/game/scoring.js`):
- Base points for difficulty (100 easy, 150 medium, 200 hard), scaled by accuracy.
- Speed bonus of up to +50%.
- Streak bonus of +10% per consecutive correct answer, up to +50%.
- The mode multiplier on top.
- XP = score ÷ 10 + 20 for finishing. Level = ⌊√(XP/100)⌋ + 1. The daily streak counts UTC days.

Scores feed overall, geography, general knowledge, mathematics, logic and visual totals in `playerStats`. These are game scores, not IQ measurements.

**Fairness and anti-cheat** (`server/src/routes/games.js`):
- The client sends only `{ index, answer }`. Correctness, points and XP are computed on the server, and answers are never sent before the player answers.
- A question's timer starts when the client fetches it (`GET /api/games/:id`), not when the previous answer is sent. Two modes differ: Triple Dare starts it when the stake is set, and Avalanche returns the next question with each answer because its clock never stops. Refreshing doesn't restart it. Answers past the limit plus 2 s grace score 0.
- Each answer is a conditional update on the current question index, so replays and concurrent double submits get `409`. A unique `(session, question)` index on `questionAttempts` backs this up.
- Malformed answers get `400` and don't use up the question. Sessions belong to their user, or to a guest via an anonymous httpOnly `br_guest` cookie; anyone else gets `404`.
- Games prefer questions the player hasn't seen in their last 300 answers. Guests play fully but earn no XP or stats.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/games/modes` | modes, categories and approved question counts (cached 60 s) |
| POST | `/api/games` | `{ mode, category?, difficulty? }` → new session (10 questions, fewer if the pool is small) |
| GET | `/api/games/:id` | session state and the current question; starts its timer |
| POST | `/api/games/:id/answers` | `{ index, answer }` → result, explanation, fun fact, next state |
| POST | `/api/games/:id/dare` | Triple Dare only: `{ index, stake: 1, 2 or 3 }` → serves the question and starts its timer |
| GET | `/api/games/:id/results` | totals, accuracy, time, XP, breakdowns, answer review |

## Progression (Phase 5)

- **Achievements:** unlock rules live in code (`server/src/game/achievements.js`); names, descriptions, icons and XP rewards live in the `achievements` collection, seeded on API start without overwriting edits. Setting `active: false` stops an achievement being awarded. Each unlocks once per player (`userAchievements`, unique `userId + code`), is checked when a game finishes, adds its XP, and is listed on the results screen.
- **Daily Brain Challenge:** one shared set per UTC day (`dailyChallenges`): 2 approved questions of each of the 5 formats, picked when first requested. One attempt per player or guest per day (unique index); asking again resumes it. Per-question timers follow each question's own format.
- **Leaderboards:** registered players only; disabled accounts hidden. Weekly = sum of scores over the last 7 days; all-time and skill areas come from `playerStats`. Cached in process for 60 s (move to Redis sorted sets at larger scale).
- **Profiles:** public, no email. Shows level and XP, streak, stats, skill-area accuracy, personal records, favorite categories, achievements, recent games, and score per day for 30 days. Scores are game points, not an IQ measurement.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/games/daily/today` | today's date, availability, player count, your attempt |
| POST | `/api/games/daily` | start (or resume) today's challenge |
| GET | `/api/leaderboards?scope=&limit=` | scope: `daily`, `weekly`, `all-time`, `geography`, `generalKnowledge`, `mathematics`, `logic`, `visual`; returns top entries and your rank |
| GET | `/api/players/:username` | public profile |
| GET | `/api/games/daily/archive` | past dailies (number, date, your ranked score) |
| POST | `/api/games/daily/:date/practice` | replay a past daily: no XP, stats or ranking |
| POST | `/api/games` `{ mode: "UNLIMITED", category?, difficulty? }` | endless mixed run; 10 more questions are added as needed; ends on the 3rd wrong answer |

**Look and feel:** retro neon arcade (pixel headings in Press Start 2P, JetBrains Mono body, neon frames, static CRT scanlines, a pixel-art brain mascot drawn in code). Dailies are numbered from `DAILY_EPOCH` (2026-12-14 = #1) and share as an emoji grid. Sound effects are synthesized with Web Audio (no audio files) and can be muted from the header; the choice is saved in the browser.

## External APIs

| Source | Endpoint | Data | License / attribution | Auth / limits |
|---|---|---|---|---|
| Wikidata Query Service | `https://query.wikidata.org/sparql` (POST) | Sovereign states (Q3624078): capital P36, area P2046, population P1082, keyed by ISO3 P298. Districts of Nepal (Q2537537): area, population. Mountains ≥ 8,000 m: elevation P2044. Country currency P38 (General Knowledge). Chemical elements: atomic number P1086 (Science). Well-known UNESCO World Heritage Sites (P1435=Q9259, ≥ 40 sitelinks): country P17 (History). Well-known species (≥ 80 sitelinks): IUCN status P141; rivers ≥ 2,500 km: length P2043; lakes ≥ 5,000 km²: area (Nature). Skyscrapers ≥ 300 m: height P2048 (World Records). Well-known bodies orbiting the Sun, no spacecraft or hypothetical planets: orbital period P2146 (Space). Best-rank statements only, ended statements excluded. | CC0 1.0, "Data from Wikidata" | No key. Send a descriptive `HTTP_USER_AGENT` with contact info (Wikimedia User-Agent policy). Queries time out at 60 s. |
| World Bank Indicators v2 | `https://api.worldbank.org/v2/country/all/indicator/{id}?format=json` | `SP.POP.TOTL` (population, last 15 years), `AG.SRF.TOTL.K2` (surface area, km²) | CC BY 4.0, "The World Bank, World Development Indicators" | No key |
| NASA Exoplanet Archive (TAP) | `https://exoplanetarchive.ipac.caltech.edu/TAP/sync` | Hand-picked well-known exoplanets (`pscomppars`): orbital period `pl_orbper` (year length, days), distance `sy_dist` (parsecs → light-years), radius `pl_rade` (Earth radii, transiting planets only, since others are estimates). One official source (Space). | Public; acknowledgement requested ("This research has made use of the NASA Exoplanet Archive…") | No key |

All calls are official APIs, so nothing is scraped and robots.txt does not apply. Collection runs one job at a time, at most one start per 5 s. Failed calls retry 5 times with exponential backoff starting at 30 s, and errors are recorded on the source (`lastError`, `lastFailureAt`) and in `backgroundJobLogs`.

Known data limits (found on a live run, Dec 2026):
- Most Nepal district populations in Wikidata are 2011 census figures, so they come out `OUTDATED` until 2021 census data is added upstream.
- Countries with several capitals (Bolivia, South Africa, Sri Lanka, …) come out `AMBIGUOUS` and are skipped on purpose.
- On a second live run the World Bank was back up: 176 country areas and 103 country populations verified against Wikidata, with 15 and 54 conflicts held back.
- Planet radii were left out: Wikidata stores mean, equatorial and polar radii as equally ranked values. Orbital periods are used instead.
- Rivers and skyscrapers with several equally ranked lengths or heights come out `AMBIGUOUS` and are skipped.
- When a source stops returning a subject (for example after its query is narrowed), that fact is re-verified on the next extraction. If no current source still reports it, it becomes `UNVERIFIED`, keeps its old value in `history`, and its questions are quarantined.
