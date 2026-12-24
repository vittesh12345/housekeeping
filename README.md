# Housekeeping

For a property company whose five data feeds disagree: import a messy file, see what was fixed, answer the questions only a person can, and export data people trust.

**Live URL:** https://housekeeping-delta-henna.vercel.app
**Track:** 3, Messy Property Data
**Video walkthrough:** [watch it here](https://housekeeping-delta-henna.vercel.app/walkthrough.mp4) (3:50, captions, no sound). Made from captures of the live site.

## The problem

The same house arrives several times with different prices, misspelled cities and missing ZIPs. Because nobody can see what was changed or why, every team keeps its own spreadsheet. The fix isn't only cleaner data. It's data that can explain itself.

## What I built

1. **Import.** Click **Use the sample file**, or import any CSV. The file is checked but nothing in clean data changes yet.
2. **Preview.** See the problems by type, before and after, and what accepting would add, change or hold back. Then **Accept import**.
3. **Review.** Answer the open questions: approve the suggestion, edit it, or reject the house. Look-alike addresses can be combined or kept separate. Every answer can be undone.
4. **Export.** Download clean data, or the full change history.
5. Open any house to see how each value got there. Then try **Use the week 2 sample** to see the change preview and each source getting better or worse.

On the sample file: 187 rows become 120 addresses. 96 are ready (27 of them with a known gap such as missing beds), and 24 are held for a person.

## Key decisions

Full list in [docs/DECISION_LOG.md](docs/DECISION_LOG.md). The top three:

- **Fix what can be proved, record what can't be found, ask when a wrong guess costs money.** A missing ZIP is a known gap. A price of $12 stops the house.
- **Never merge different addresses automatically.** The sample's 120 addresses share only 30 sets of building facts. That may be 30 houses or 120, so a person decides.
- **Store only raw rows and human decisions.** Clean data is recalculated from them, so rollback, undo and history can't drift apart.

## Architecture

- **Next.js + TypeScript** for pages and API routes.
- **Postgres** (Neon in production). With no `DATABASE_URL`, local runs use an embedded Postgres in `./.data`.
- **Cost:** $0 a month on the free tiers of Vercel and Neon at this scale.

```
CSV -> raw_rows (never edited) --+
                                 +--> derive() --> houses, questions, history, export
       decisions (never deleted)-+
```

| Path | What's there |
| --- | --- |
| `lib/core/rules.ts` | Every threshold and source order. The Rules page renders this file. |
| `lib/core/normalize.ts` | Cleaning one cell at a time |
| `lib/core/match.ts` | Same house, and look-alikes |
| `lib/core/derive.ts` | Raw rows + decisions in, clean houses out. No database or clock. |
| `lib/store.ts` | Database reads and writes |

## Running locally

Needs Node 22 or newer.

```
npm install
npm run dev
```

Open http://localhost:3000. No environment variables are needed locally.

## Deploying

1. Push this repo to GitHub and import it at vercel.com/new.
2. In the Vercel project, open **Storage** and add a **Neon** Postgres database on the free plan. Connect it to the project and leave the connection name empty, so it sets `DATABASE_URL`.
3. Redeploy. Until then the site shows "This page couldn't load", because the first deployment has no database. Tables are created on the first request.

Any host that runs Node and any Postgres will work: set `DATABASE_URL`, then `npm run build` and `npm start`.

## Tests

```
npm test
```

They cover the cleaning rules, matching, source precedence, decisions, second imports, and the full import-to-rollback workflow against a database. The strongest one is `tests/reference.test.ts`: it cleans the messy file and compares it with the challenge's own clean file. Across 30 houses and 16 fields, 478 values match, 0 are wrong, and 2 are prices waiting for a person, both with the right suggestion.

To run the workflow test on a real server, set `DATABASE_URL` to an **empty test database**. It leaves rows behind.

## AI usage

See [docs/AI_LOG.md](docs/AI_LOG.md).

## Known limitations

- No login. Anyone with the link can import, decide and roll back, and reviewer names are taken on trust. Fine for a demo, not for real data.
- Everything is recalculated on each page load. A 12,000-row file took about 3 seconds in testing.
- CSV only, up to 4 MB and 20,000 rows.
- The city list covers the seven cities in the sample. Other cities are kept as typed, not spell-checked.
- Look-alikes are only found within one city, and need a year built and lot size (or a near-identical street address).
- Thresholds are visible on the Rules page but changed in code.
