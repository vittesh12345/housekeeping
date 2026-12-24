# Decision Log

## The user and the problem, in my own words

A data manager gets property files from five sources that contradict each other. Success is a meeting that doesn't start with an argument: anyone can open a house and see where its price came from.

## Five decisions I made

1. **Decision (product):** Three outcomes: fixed, known gap, or ask a person. / **Options:** Fix or flag everything; reject bad rows. / **Why:** Flagging all 496 problems would bury the ones that matter. Missing beds are exported with a label. A wrong price can cost money, so it stops the house.
2. **Decision (domain):** The winning source depends on the field, and a row with an impossible value loses to a sound row. / **Options:** One ranking for everything; majority vote; newest wins. / **Why:** The county measured the building, but the partner feed hears about a price change first. At 4347 Ash Ave the county's price sits beside 45,000 square feet, so its row is weaker evidence.
3. **Decision (product):** Same address merges automatically. Different address never does. / **Options:** Match on file ID; match on building facts. / **Why:** IDs are reused. Matching on facts would turn 120 addresses into 30, which may be right or may destroy 90 real houses. Look-alikes are labelled in the export.
4. **Decision (technical):** Store raw rows and decisions, and calculate the rest. / **Options:** Update clean records in place, with a separate audit table. / **Why:** Rollback becomes the same calculation without that file, and the history can't disagree with the data. The cost is speed on big files.
5. **Decision (hosting):** Vercel with Neon Postgres. / **Options:** Render or Fly with SQLite on disk. / **Why:** Data has to survive a redeploy, and a file on a free host's disk usually doesn't.

## Assumptions

- **Prices run from $10,000 to $5,000,000.** Luxury or land would need other limits.
- **A price gap of 3% or less is rounding or timing.** If the business negotiates on 1%, lower it and expect more questions.
- **A newer file from the same source is more right than its older one.** If a feed resends old data, the preview is the safety net.
- **Dates follow the file's own pattern.** `02-04-2026` is ambiguous, but every clear dash date in the sample is day-first. With mixed evidence the date is dropped.

## What I cut

- **Logins and roles.** The brief asks for no login wall. Real use needs them first.
- **Editing rules on screen.** Changing them safely needs its own preview.
- **AI matching.** Exact facts found every look-alike group, with a reason a person can check.
- **Postal address lookup.** It would close most ZIP gaps, but adds a paid service.

## What broke

- **Combining 2 of 10 look-alikes marked the other 8 as separate.** Found in a browser run, when the open count fell too far. Fixed, with a test.
- **A second file moved "first listed" dates later.** Found on the live site, in the week 2 preview. Older dates are now always kept, with a test.
- **The first deployment had no database,** so every page showed an error. The app refuses to run on Vercel without one, so nothing was lost. Connecting Neon and redeploying fixed it. A saved decision then survived another redeploy.

## Hosting and cost

Vercel and Neon free plans, $0 a month. Vercel's is for non-commercial use, so a company would pay. With 1,000 people tomorrow, recalculating on every page load breaks first. The fix is to cache the result.

## If I had one more week

1. **Logins and roles,** because an audit trail is only as good as the names in it.
2. **Caching,** because it removes the main limit on file size and users.
3. **Rules editable on screen, with a preview,** because the people who know the right limits don't write code.
