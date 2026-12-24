# Decision Log

## The user and the problem, in my own words

A data manager gets property files from five sources that contradict each other. Success is a meeting that doesn't start with an argument: anyone can open a house, see its price, and see where that price came from.

## Five decisions I made

1. **Decision (product):** Three outcomes, not two: fixed, known gap, or ask a person. / **Options:** Fix or flag everything; reject bad rows; three outcomes. / **Why:** Flagging all 496 problems in the sample would bury the ones that matter. Missing beds can't be decided from a desk, so it is exported with a label. A wrong price can cost money, so it stops the house. That leaves 24 blocking questions.

2. **Decision (domain):** The winning source depends on the field, and a row with an impossible value loses to a sound row. / **Options:** One ranking for everything; majority vote; newest wins; ranking by field. / **Why:** The county measured the building, but the partner feed hears about a price change first. The second half came from the data: at 4347 Ash Ave the county says $341,000 and also 45,000 square feet. A row with one typo is weaker evidence for everything else in it.

3. **Decision (product):** Same address merges automatically. Different address never does. / **Options:** Match on file ID; match on building facts; match on address and ask about the rest. / **Why:** IDs are reused (20 of them cover several addresses). Matching on facts would collapse 120 addresses to 30, which may be right or may destroy 90 real houses. Look-alikes don't block the export, but they are labelled in it.

4. **Decision (technical):** Store raw rows and decisions only, and calculate the rest. / **Options:** Update clean records in place with a separate audit table; recalculate from the source. / **Why:** With updates in place, rollback has to reverse every edit and the audit trail can disagree with the data. Here rollback is the same calculation without that file. The cost is speed on big files.

5. **Decision (hosting):** Vercel with Neon Postgres. / **Options:** Render or Fly with SQLite on disk; Vercel with Postgres. / **Why:** Data has to survive a redeploy, and a file on a free host's disk usually doesn't. The app refuses to start on Vercel without a database rather than quietly losing data.

## Assumptions

- **Price limits of $10,000 to $5,000,000.** A luxury or land business would need other limits. A person can overrule them in review.
- **A 3% price gap is rounding or timing; more is a real disagreement.** If the business negotiates on 1%, lower it and expect more questions.
- **A newer file from the same source replaces its older values.** If a feed resends old data, this is wrong and the preview is the safety net.
- **Dates.** `02-04-2026` is ambiguous, but all 25 clear dash dates in the sample are day-first and all 19 clear slash dates are month-first, so the file answers it. With mixed evidence the date is dropped, not guessed.
- **Source quality** is the share of rows that arrived with nothing missing or impossible. Style problems don't count, because they cost nothing to repair. It measures the feed, not our cleanup.

## What I cut

- **Logins and roles.** The floor asks for no login wall. Real use needs them first.
- **Editing the rules on screen.** The Rules page shows them; changing them safely needs its own preview.
- **AI matching.** Exact facts found every look-alike group in the sample, and a person can check the reason. A model's score would be harder to argue with.
- **Address lookup against a postal service.** It would close most ZIP gaps, but adds a paid dependency.

## What broke

- **Combining look-alikes closed too much.** Combining 2 of 10 addresses silently marked the other 8 as separate houses. Found by clicking through the flow in a browser, where the open count fell further than it should have. Now the rest stay open, with a test.
- **The problem table was clipped on phones.** Found in screenshots at 375 pixels wide.
- **A one-row delivery showed as "down 55 points".** Found with the week 2 file. Trends now need five rows in both files.
- **Deployment:** The first deployment went out before the database existed, so every page showed "This page couldn't load". That was the guard working: the app refuses to run on Vercel without `DATABASE_URL`. Connecting a Neon database and redeploying fixed it. To check persistence, a decision was saved on the live site, the app was redeployed, and the decision was still there.

## Hosting and cost

Vercel and Neon free tiers, $0 a month. Vercel's free plan is for non-commercial use, so a real company would pay for a plan. With 1,000 people tomorrow, the first thing to break is recalculating on every page load; the fix is to cache the result until an import or decision changes it. The second is having no logins.

## If I had one more week

1. **Logins and roles**, because an audit trail is only as good as the names in it.
2. **Cache the calculated result**, because it removes the main limit on file size and users.
3. **Edit rules on screen with a preview** of which houses would change, because the people who know the right price limits don't write code.
