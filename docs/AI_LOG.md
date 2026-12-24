# AI Log

## Tools I used

Claude (Opus 5.6, in the Claude side panel for Chrome) read the brief, chose the track, profiled the data, designed the rules, wrote the code, tests and documents, tested the app in a browser, set up GitHub and Vercel with me signing in and approving access, and made the walkthrough video from captures of the live site.

## Three prompts that mattered

1. "do this challenge in this GitHub repo and tell me when you're done" (typos fixed). This produced the first complete version.
2. "Yes do everything please". My answer when it asked to create a public repo, push the code and deploy. It turned a local build into a live product, and deploying is what exposed the missing database.
3. "u record the video and do everything else". It filmed the flow on the live site and finished this log. It would not fake my voice.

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

I wrote none of the code or documents by hand. I gave the task, approved the public repo and the deployment, signed in, passed the GitHub and Vercel security checks, accepted the hosting terms and created the database.

What this build suggests about AI on a team: its own tests passed while two of its rules were wrong. Tests written by the same AI that wrote the code are not enough, and someone has to use the product.

## Full history

_Paste the share link to the Claude conversation, plus an export for any other tool._
