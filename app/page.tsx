import Link from "next/link";
import { ImportActions } from "@/components/import-actions";
import { plural, ProblemTable, SourceTable, Strip } from "@/components/report";
import { Upload } from "@/components/upload";
import { countProblems, sourceQuality } from "@/lib/core/report";
import { listImports, loadSnapshot } from "@/lib/store";

const WEEK_1 = { file: "sample-messy-properties.csv", label: "Use the sample file" };
const WEEK_2 = { file: "sample-week-2.csv", label: "Use the week 2 sample" };
const STATUS = { waiting: "Waiting for you", accepted: "In use", discarded: "Discarded", rolled_back: "Rolled back" };

export default async function Overview() {
  const [imports, snapshot] = await Promise.all([listImports(), loadSnapshot()]);
  const accepted = imports.filter((i) => i.status === "accepted");
  const waiting = imports.filter((i) => i.status === "waiting");
  const inPlay = (file: string) => [...accepted, ...waiting].some((i) => i.filename === file);
  const { houses, items, findings, rows } = snapshot;

  const waitingNotice = waiting.map((i) => (
    <section className="sheet ask" key={i.id}>
      <h2>{i.filename} is waiting</h2>
      <p>It has been checked, and nothing in clean data has changed yet.</p>
      <div><Link className="btn main" href={`/imports/${i.id}`}>See what it would do</Link></div>
    </section>
  ));

  return (
    <>
      {accepted.length === 0 ? (
        <section className="lead">
          <h1>Import a messy property file and get back data you can trust.</h1>
          <p>Each file is checked before it touches anything. You see what was fixed, what is still missing, and which questions need a person. Every change keeps its reason.</p>
          <Upload sample={waiting.length === 0 ? WEEK_1 : undefined} />
          <p className="small soft">The sample has 187 rows from five sources, with duplicates, wrong prices and misspelled cities.</p>
        </section>
      ) : (
        <>
          <section className="lead">
            <h1>{plural(rows.length, "row")} came in, describing {plural(houses.length, "house")}. {plural(houses.filter((h) => h.status === "ready").length, "is", "are")} ready to use.</h1>
            <Strip houses={houses} />
            <div className="row">
              {items.length > 0 && <Link className="btn main" href="/review">Answer {plural(items.length, "open question")}</Link>}
              <a className="btn" href="/api/export">Export clean data</a>
              <a href="/api/export?file=history">Export change history</a>
            </div>
          </section>
          {waitingNotice}
          <div className="split">
            <section className="sheet">
              <h2>What was wrong, and where it went</h2>
              <ProblemTable counts={countProblems(findings)} />
            </section>
            <div className="lead" style={{ gap: 28 }}>
              <section className="sheet">
                <h2>Which source to push back on</h2>
                <p className="small soft">Sound means nothing in the row was missing or impossible when it arrived. Style problems don&rsquo;t count. Worst first.</p>
                <SourceTable quality={sourceQuality(rows, accepted)} />
              </section>
              <section className="sheet"><h2>Import another file</h2><Upload sample={inPlay(WEEK_1.file) && !inPlay(WEEK_2.file) ? WEEK_2 : undefined} /></section>
            </div>
          </div>
        </>
      )}
      {accepted.length === 0 && waitingNotice}
      {imports.length > 0 && (
        <section className="sheet">
          <h2>Import history</h2>
          <table className="stack">
            <thead><tr><th>File</th><th>Rows</th><th>Arrived</th><th>Status</th><th /></tr></thead>
            <tbody>
              {[...imports].reverse().map((i) => (
                <tr key={i.id}>
                  <td><Link href={`/imports/${i.id}`}>{i.filename}</Link></td>
                  <td>{plural(i.rowCount, "row")}</td>
                  <td>{i.createdAt.slice(0, 10)}</td>
                  <td className={i.status === "waiting" ? "c-person" : ""}>{STATUS[i.status]}</td>
                  <td>{i.status !== "waiting" && <ImportActions id={i.id} status={i.status} compact />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
