# Culture: a personal general-knowledge app (iPhone PWA)

A swipe feed of lesson cards with spaced-repetition review, courses, geography games and a mastery map. It runs entirely on the phone: no server, no account. Progress lives in IndexedDB on the device and can be backed up to a file.

**Owen: you don't need anything in this file.** Your steps are in [DEPLOY.md](DEPLOY.md). This README is for future build sessions that expand the app.

---

## Stack

Vite + React + TypeScript, `vite-plugin-pwa` (Workbox service worker, precaches everything for offline), `dexie` (IndexedDB), `ts-fsrs` (FSRS scheduler: retention 0.9, max interval 365 days, fuzz on, no short-term steps), `d3-geo` / `d3-zoom` / `topojson-client` (maps). Exact versions are pinned in `package.json`. Choices follow `research.md` from the research phase.

```
npm install
npm run dev          # local dev server
npm run check-data   # validate all content files
npm run build        # type-check + production build into dist/
npm run preview      # serve dist/ (service worker active)
```

Pushing to `main` on GitHub runs `.github/workflows/deploy.yml`: check-data → build → publish to GitHub Pages. If `check-data` finds a fatal problem (broken JSON, duplicate card id) the deploy stops and the previous version stays live.

## Where things are

```
public/data/            ← ALL content. Swappable without code changes.
  countries.json        250 countries/territories (61 fields; see handoff.md §3)
  cities.json           1,110 cities
  timeline.json         { events: [...] }
  connections.json      { puzzles: [...] } 4 groups × 4 items
  country_lessons/*.json  one file per region  → courses "Africa", "Europe", ...
  topics/*.json           one file per topic   → topic courses
  flags/*.svg, maps/countries-{110m,50m}.json
  index.json            GENERATED at build time (lists the files above + a content hash). Don't edit.
public/icons/           app icons (icon.svg is the source; PNGs rendered from it)
scripts/check-data.mjs  content validator
src/
  main.tsx              app shell, tab bar, install gate, update banner, backup nag
  app.tsx               contexts: content, navigation stack, progress subscription
  data/load.ts          loads every file listed in index.json, normalises cards, builds courses/units
  data/gen.ts           auto-generated questions (capitals, flags, cities, borders, currency, map, clues, higher/lower, timeline, connections)
  data/cards.ts         card lookup, unit progress, mastery per country, feed filters
  srs/store.ts          IndexedDB tables, FSRS scheduling, auto-rating, streak, export/import
  srs/feed.ts           feed engine (interleaving + recall pacing)
  ui/                   QuestionView (MCQ / typed / self-graded), FactView, Pager (scroll-snap), Session
  screens/              Feed, Courses (+ unit player), Review, Games, Progress (stats + mastery map), Country, Settings
  games/                MapQuiz, HigherLower, Clues, Timeline, Connections, question picking
  map/                  WorldMap (zoomable SVG, circle markers for tiny countries, nearest-country taps), MiniMap (globe locator)
```

## Adding or updating content

All content is read at runtime from `public/data/`. **Adding a file there is enough**: the build scans the folders and writes `index.json`, the service worker precaches the new file, and installed apps pick it up on their next launch (a "new version" banner appears).

### A new topic course

Create `public/data/topics/<topic-id>.json`:

```json
{
  "id": "medicine",
  "title": "History of medicine",
  "description": "From Hippocrates to mRNA vaccines",
  "schema": "card-v1",
  "units": [
    {
      "id": "ancient",
      "title": "Ancient medicine",
      "order": 1,
      "cards": [
        { "id": "medicine-ancient-01", "topic": "medicine", "unit": "ancient", "unit_title": "Ancient medicine", "order": 1, "type": "fact",
          "title": "Hippocrates", "body": "…", "question": "", "options": [], "answer": "", "explanation": "",
          "difficulty": 1, "tags": ["topic:medicine", "era:classical"], "source": "https://en.wikipedia.org/wiki/Hippocrates", "confidence": "high" },
        { "id": "medicine-ancient-05", "topic": "medicine", "unit": "ancient", "unit_title": "Ancient medicine", "order": 5, "type": "question",
          "title": "Recall: Ancient medicine", "body": "", "question": "Which Greek physician is called the father of medicine?",
          "options": ["Galen", "Hippocrates", "Asclepius", "Avicenna"], "answer": "Hippocrates", "explanation": "The Hippocratic Oath is named after him.",
          "difficulty": 2, "tags": ["topic:medicine", "cat:recall"], "source": "…", "confidence": "high" }
      ]
    }
  ]
}
```

Optional: give it an icon by adding `'medicine': '🩺'` to `TOPIC_ICON` in `src/screens/Courses.tsx` (otherwise it shows 📘).

### More country lessons

Add a country set to the right `public/data/country_lessons/<region>.json` (`{ "country": "XX", "name": "...", "cards": [...] }`), or a new region file with the same wrapper. Lesson ids are `lesson-<iso2 lowercase>-<NN>`. Tag cards with `country:XX` so they count towards that country on the mastery map. Fact cards may carry `category` (history, culture, language-religion, economy, relationships, surprising, geography).

### Card rules that matter

- **Ids are permanent.** Progress is keyed by card id. Edit a card's text freely but keep its id; if you delete a card, never reuse its id.
- `type` is `"fact"` or `"question"`. Questions need `question`, 2–4 `options`, and `answer` exactly equal to one option. Facts come first in a unit, then its questions.
- `confidence: "check"` cards can be hidden from Settings.
- `as_of: "2025"` shows "As of 2025" on the card. Use it for anything that changes.
- Run `npm run check-data` after editing. It prints what's wrong and where.

### Updating countries/cities/timeline/connections

Replace the file in `public/data/`. The research build scripts (`/build_scripts` in the project folder) regenerate them. Generated questions read the data fresh every time, so ranks, populations and capitals stay in sync automatically. Generated ids (`gen:capital:FR`, `gen:city:<city id>`, `gen:tl:<event id>`, `gen:conn:<puzzle id>:<group>`) are derived from data ids, so keep those stable too.

## How learning works (for future changes)

- **Items.** Every card the user sees (lesson fact, question, generated question) becomes an FSRS item in the `items` table. A read fact is first due ~4 h later; its review is self-graded (reveal, then Forgot / Hazy / Knew it).
- **Auto-rating** (`srs/store.ts → autoRating`): wrong → Again; right but slow (>8 s) or after "Show options" → Hard; right → Good; right in <2.5 s on an item already reviewed → Easy. 50/50 questions (higher/lower) never get Easy. A "I mis-tapped" undo is offered for 3 s after a wrong answer.
- **Question format progresses**: multiple choice until stability > 7 days, then typed-with-autocomplete for names (capitals, countries) or self-graded reveal for hand-written questions.
- **Feed** (`srs/feed.ts`): lessons from 3 active units (countries and topics mixed), 2–3 cards per unit before switching; a recall card every 3–5 lessons (every 2 when more than 30 are due). Recall picks, in order: wrong answers from 5–10 cards ago, due items, the unit's own recall questions once its facts were seen ≥3 cards earlier, same-session lag items, then flag/capital/map questions for countries just studied. A soft daily goal (default 30 new cards) shows one "goal reached" card; the feed never stops.
- **Mastery map**: per country, mean FSRS retrievability over all items tagged with that country. Not seen / weak < 0.5 / shaky < 0.75 / good / mastered (> 0.9 and mean stability > 21 days).
- **Review log**: every answer is stored in the `log` table (item, time, rating, elapsed days, answer time) so FSRS weights can be optimised later.
- **Backup**: Settings → Back up progress builds a JSON file (items + log + settings) and opens the iOS share sheet. Restore replaces everything.

## iPhone notes

Standalone display, `viewport-fit=cover` with safe-area padding, `100dvh`, scroll-snap feed, translucent status bar, 44 pt tap targets, dark/light following the system (overridable in Settings). Safari and the Home Screen app have separate storage, so the app shows install instructions in Safari first. `navigator.storage.persist()` is requested at launch. Service-worker updates show a "new version" banner (`registerType: 'prompt'`).

## Not done yet / ideas

- Optional cloud sync of the backup (private Gist) and push notifications for the daily challenge.
- FSRS parameter optimisation from the review log once there are a few hundred reviews.
- City populations are 2010s Natural Earth metro figures; refresh when the data thread finishes.
- Haptics (iOS has no vibration API; the `<input switch>` trick could be added as an enhancement).
