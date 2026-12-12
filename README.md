# NutriMind

NutriMind is a nutrition and wholefood reference app. The root serves the
nutrition guide, with linked libraries for food benefits, deficiencies,
vitamins &amp; minerals, diet types, herbs &amp; teas, adaptogens, and more.

## Run

1. `cd diet-plan`
2. `npm run dev`
3. Open `http://localhost:3000` (set `PORT` to override the default)

### Optional AI features

The Daily Meal Planner's two AI panels call the Anthropic Messages API. Set
`ANTHROPIC_API_KEY` before starting the server and the browser posts to
`/api/ai`, which adds the key server-side — the key never reaches the page.
Without it the panels ask each visitor for their own key, which is then held in
that browser's `localStorage` and sent directly to `api.anthropic.com`; the
panel says so, and a **Forget key** button clears it. Prefer the server key on
anything shared or public. `ANTHROPIC_BASE_URL` overrides the upstream host for
testing. Both panels use `claude-opus-5-5` at low effort; the model thinks before
it answers, so their token budgets leave room for that.

Because every request through `/api/ai` is paid for with the server's key, the
proxy only takes the planner's own requests: a POST from a page on the same site
(its `Origin` must match the host), carrying up to eight short text messages. It
allows each address `AI_HOURLY_LIMIT` requests an hour (default 20) and the whole
server `AI_DAILY_LIMIT` a day (default 200); past either, it answers 429. The
daily cap is the hard ceiling on spend, since a script can forge an `Origin`.

### Your own food lists

Every list in the planner belongs to the reader, and all three read the same way:
a row per entry with a marker, the name, and — while editing — a ✕. Morning and
Afternoon are tick boxes, because several things get packed; Night is a radio,
because it is one dinner. Each section carries one **Edit list** chip that reveals
the ✕s, a field for adding an entry, and **Reset to defaults**.

An entry is just a name. Tonight's dinner is chosen in the Night slot itself,
alongside `Surprise me`, `Carry over to tomorrow`, `Order out`, `Already full`
and `Clear`; only the week-filling controls sit in their own box below.

A browser that has never opened the planner is seeded once, from `FOOD_SEEDS` and
`DINNER_SEEDS` at the top of [`work-meals-app.js`](./work-meals-app.js). After that
the seeds are only reached by Reset, so a removed entry stays removed. Dinners added to
the seeds later join a saved list once, on the upgrade that introduced them, unless
one of the same name is already there. The live
lists are saved under `work-meals:v3` and travel with the sync below.

Dinners carry a little more than a name. `sides` are the optional extras a dinner
offers (rice, veggies) and `on` is what it starts with; `meats` is a choice between
two versions of the same dinner, which is how the hamburger switches between beef
and chicken. The chosen dinner shows those options inline on its own row. A dinner
you add by hand gets the rice and veggies toggles, both off. `Fill blank nights`
and `Replace week` draw from your dinner list and never repeat one two nights
running, and bulk cooking makes a single cook cover the days after it.

**Plan my week** fills empty, visible Morning, Afternoon and Night slots using
only your saved lists. Morning and Afternoon each get one entry, with no consecutive
repeat when the list offers another choice. Existing picks (including selected AI
ideas), packed leftovers and hidden slots are kept. Dinners use the bulk-cooking
and next-day lunch settings; leftover lunches fill only empty, visible afternoons.
Empty lists stay empty and the planner points to **Edit list** instead of adding foods.
**Fill blank nights** and **Replace week** remain dinner-only actions.

The afternoon starter list is Chicken sandwich, Quesadillas, Eggs, Pasta, Veggie
stir fry and Veggie shake. An unused, untouched older afternoon starter list updates
once; customized lists and lists with selected foods stay intact. **Reset to defaults**
in Afternoon also restores these six meals.

### Supplement calendar

`/supplements` is a separate calendar matrix with 7-, 14- and 28-day views.
It starts with Ashwagandha, Vitamin D, Zinc, Melatonin, Immune complex (Purana),
Calcium + magnesium and Biotin. All begin **Not scheduled**, with no assumed dose,
cycle or duration. Select a row name to edit the product, label dose, timing, notes,
start/end dates and review date. Supported schedules are daily, selected weekdays,
fixed courses, repeating on/off cycles, as needed, paused and not scheduled.

The start date counts as course day 1; the optional end date is inclusive. Cycles
count calendar days from the start and do not move when a dose is skipped. Review
dates are visible reminders in the page, not background notifications. Each cell
records the day as taken or skipped, not individual doses. Future dates cannot be
marked taken. Tap a past/today cell to cycle taken → skipped → clear. Actual logs
survive schedule changes and archiving; archived rows can be restored.

The calendar saves to `nutrimind:supplements:v1` locally. With `DATABASE_URL`
configured, the existing private sync code connects to `/api/supplement-plan`,
which uses its own `supplement_plans` table and the revision checks used for meals.
The table is initialized on first sync (`migrations/002_create_supplement_plans.sql`).
Conflicts require choosing the synced copy or this device's copy; neither silently
replaces the other. Download backup exports the calendar as JSON.

### Checkmarks

[`/checkmarks`](./checkmarks.html) shows only what has been ticked: the foods
checked off for Morning and Afternoon and the dinner chosen for Night. It opens
on today; `/checkmarks?day=mon` opens one day and `/checkmarks?view=week` the
whole week. It reads the same plan as the calendar, synced copy first.

`GET /api/daily-meal-plan` sends the same list for the hub as `checkmarks`
(`{ day, label, slots: [{ id, icon, label, items }], count }`), with
`links.checkmarks` holding the page path for that day.

### Cross-device dinner-plan sync

The Daily Meal Planner remains offline-first: `work-meals:v3` in browser
`localStorage` is always updated immediately. To sync desktop and mobile, attach
a Postgres service and expose its `DATABASE_URL` to the NutriMind service. The
server creates the same `dinner_plans` table defined in
`migrations/001_create_dinner_plans.sql` with `CREATE TABLE IF NOT EXISTS`.

Enter the same private sync code (20-128 letters, numbers, `_` or `-`) on both
devices. The code itself is never stored in Postgres; a SHA-256 hash identifies
the row. On the first connection, an existing local plan is uploaded only when
no remote row exists. Later devices download that row. Revision checks reject
stale writes rather than silently overwriting a newer device, and the local copy
continues working when offline. Treat the sync code like a password.

Each browser remembers which synced revision its plan last matched
(`work-meals:sync-base`) and whether it has changed since (`work-meals:sync-dirty`),
so changes made offline, or in a tab closed before they synced, are never thrown
away. When the synced copy has not moved, they are sent up on the next visit or as
soon as the connection returns. When another device changed the plan too, the
planner shows **Keep this device's plan** and **Use the synced plan** and changes
nothing until one is chosen. The calendar and Checkmarks pages show the local copy
while it has unsynced changes.

Railway setup:

1. Add a Railway Postgres service to the NutriMind project.
2. Add `DATABASE_URL=${{Postgres.DATABASE_URL}}` (using the actual Postgres
   service name) to the NutriMind service.
3. Redeploy from the merged source, then enter one private code on desktop and
   the same code on mobile. No manual data import is required.

The connection to a remote database is encrypted, but its certificate is only
checked once you give the server the database's CA certificate in
`DATABASE_CA_CERT` (PEM; a one-line value with `\n` for line breaks works). Set it
where your host provides one, since without it a machine between the server and
the database could read the plans.

## Source

- `/` serves the nutrition guide ([`nutrition.html`](./nutrition.html)); [`server.js`](./server.js) maps each clean URL to its page.
- [`index.html`](./index.html) loads the Aegean Week planner from `apps/aegean-week`.
- [`apps/aegean-week`](./apps/aegean-week) contains the planner source, data, tests, and standalone app files.
- `npm test` at the root runs the planner test suite from `apps/aegean-week`.

## Search

The top-nav search returns **item-level** results — searching e.g. "pumpkin"
or "cucurbitin" links straight to that food's page (`/benefits/pumpkin-seeds`)
or scrolls to and highlights the matching card (`/deficiencies#i-vitamin-d`).

Results are served from `search-index.json`, generated from each card page's
data by `npm run build:search`. **Re-run it whenever you edit a card page's
data array** (the `DATA` / `FOODS` / `DIETS` / `ADAPTOGENS` lists in
benefits, deficiencies, allergies, diets, foodtypes, adaptogens,
functional-foods) so the search stays in sync.

## Notes

- The server only serves the site's own pages and assets; its code, tests, migrations, package files and anything under a dot-folder are 404s.
- If you want to run the planner from its own folder instead, use [`apps/aegean-week/server.js`](./apps/aegean-week/server.js) on port `30005`.
