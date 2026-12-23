import Link from "next/link";
import { notFound } from "next/navigation";
import { ImportActions } from "@/components/import-actions";
import { plural, ProblemTable, SourceTable, Strip } from "@/components/report";
import { compare, countProblems, sourceQuality } from "@/lib/core/report";
import { listImports, loadSnapshot } from "@/lib/store";

const SHOWN = 12;

export default async function ImportPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const imports = await listImports();
  const record = imports.find((i) => i.id === id);
  if (!record) notFound();

  const after = await loadSnapshot(id);
  const effect = record.status === "waiting" ? compare(await loadSnapshot(), after) : null;
  const houses = after.houses.filter((h) => h.rows.some((r) => r.importId === id));
  const questions = after.items.filter((i) => i.importIds.includes(id)).length;
  const refused = after.rows.filter((r) => r.importId === id && r.rejected);
  const inPlay = imports.filter((i) => i.status === "accepted" || i.id === id);

  return (
    <>
      <section className="lead">
        <p><Link href="/">Overview</Link></p>
        <h1>{record.filename}: {plural(record.rowCount, "row")}, {plural(houses.length, "house")}, {plural(questions, "question")} for a person</h1>
        <Strip houses={houses} />
      </section>

      <section className={`sheet ${record.status === "waiting" ? "ask" : ""}`}>
        {effect ? (
          <>
            <h2>If you accept it</h2>
            <p>
              {plural(effect.added, "new house")} will be added
              {effect.changes.length ? `, ${plural(effect.changes.length, "existing value")} will change` : ", and no existing values will change"}
              {effect.newlyHeld.length ? `, and ${plural(effect.newlyHeld.length, "house")} that ${effect.newlyHeld.length === 1 ? "is" : "are"} ready today will be held for review` : ""}.
            </p>
            {effect.changes.length > 0 && (
              <table className="stack">
                <thead><tr><th>House</th><th>Field</th><th>Change</th></tr></thead>
                <tbody>
                  {effect.changes.slice(0, SHOWN).map((c) => (
                    <tr key={c.key + c.field}><td>{c.address}</td><td>{c.field}</td><td className="redline"><s>{c.from}</s><ins>{c.to}</ins></td></tr>
                  ))}
                </tbody>
              </table>
            )}
            {effect.changes.length > SHOWN && <p className="soft">And {effect.changes.length - SHOWN} more.</p>}
            {effect.newlyHeld.length > 0 && <p>Would be held: {effect.newlyHeld.slice(0, SHOWN).map((h) => h.address).join(", ")}{effect.newlyHeld.length > SHOWN ? ", and others" : ""}.</p>}
            <p className="small soft">You can roll an accepted import back at any time. The original file is kept either way.</p>
          </>
        ) : record.status === "accepted" ? (
          <>
            <h2>In use</h2>
            <p>{questions ? "Its rows are part of clean data, except the houses held for a decision." : "Its rows are part of clean data."}</p>
            {questions > 0 && <div><Link className="btn main" href="/review">Answer open questions</Link></div>}
          </>
        ) : (
          <><h2>Not in use</h2><p>This report shows what the file would add. None of it is in clean data.</p></>
        )}
        <div><ImportActions id={id} status={record.status} /></div>
      </section>

      <div className="split">
        <section className="sheet"><h2>What was wrong, and where it went</h2><ProblemTable counts={countProblems(after.findings, id)} /></section>
        <section className="sheet">
          <h2>How each source did</h2>
          <p className="small soft">Share of rows that arrived with nothing missing and nothing impossible.</p>
          <SourceTable quality={sourceQuality(after.rows, inPlay).filter((q) => q.points.some((p) => p.importId === id))} />
        </section>
      </div>

      {refused.length > 0 && (
        <section className="sheet">
          <h2>{plural(refused.length, "row")} set aside</h2>
          <table className="stack">
            <thead><tr><th>Record</th><th>Why</th></tr></thead>
            <tbody>{refused.slice(0, 100).map((r) => <tr key={r.rowNo}><td>{r.recordId}, line {r.rowNo + 1}</td><td>{r.rejected}</td></tr>)}</tbody>
          </table>
        </section>
      )}
    </>
  );
}
