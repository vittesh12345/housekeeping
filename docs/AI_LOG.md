# AI Log

## Tools I used

Claude (Opus 5.6, in the Claude side panel for Chrome) read the brief, chose the track, profiled the data, designed the rules, wrote the code, tests and documents, tested the app in a browser, and set up GitHub and Vercel with me signing in and approving access.

_Add any other tool you use from here on._

## Three prompts that mattered

1. "do this challenge in this GitHub repo and tell me when you're done" (typos fixed). This produced the first complete version.
2. _Yours to add as you change the product._
3. _Yours to add as you change the product._

## Where the AI was wrong

- **Combining look-alikes.** Its first version treated "these 2 of 10 are the same house" as "and the other 8 are not". The tests passed, because none covered a partial merge. It showed up when the open-question count fell too far in a browser run. The rule was changed and a test added.
- **Source ranking.** A plain "county beats legacy" order would suggest $341,000 for 4347 Ash Ave. The clean reference file says $322,000. The county row also claims 45,000 square feet, so rows with an impossible value now rank lower.
- **Trends from one row.** The first quality table reported "down 55 points" for a source that had sent a single row.
- **Listing dates.** A second file from the same source moved "first listed" dates later, though the rule says to keep the earliest. The tests only covered dates within one file. It showed up in the week 2 preview on the live site.

## How the work was verified

- **Against known answers.** The messy file is cleaned and compared with the challenge's clean file: 478 of 480 values match, 0 are wrong, 2 are waiting for a person.
- **Automated tests** for each rule, including the edges: a price of exactly $10,000, impossible dates, a ZIP from the wrong state, two people answering the same question at once.
- **A browser run** of the whole flow on a production build with a real Postgres server, then a restart to confirm the data was still there.
- **On the live site:** the sample was imported and accepted, one price was approved, and the answer survived a redeploy.
- **Bad input:** wrong columns, the same file twice, and a 12,000-row file.

## What I did without AI

_Yours to write, honestly. What did you decide, check or change yourself? What would you not trust AI with on a team?_

## Full history

_Paste the share link to the Claude conversation, plus an export for any other tool._
