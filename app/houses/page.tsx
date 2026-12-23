import Link from "next/link";
import { plural } from "@/components/report";
import { show } from "@/lib/core/format";
import { FIELD_LABELS } from "@/lib/core/rules";
import type { Field, House } from "@/lib/core/types";
import { loadSnapshot } from "@/lib/store";

const SHOWN = 200;

/** A value that is waiting for a person shouldn't look the same as one nobody has. */
const cell = (h: House, f: Field) =>
  h.status === "held" && h.values[f] === null && !h.gaps.includes(f)
    ? <span className="c-person">undecided</span> : show(f, h.values[f]);

const FILTERS = { all: "All", ready: "Ready", gaps: "Known gaps", held: "Held", twins: "Possible duplicates", rejected: "Rejected" };

export default async function Houses({ searchParams }: { searchParams: Promise<{ q?: string; show?: string }> }) {
  const { q = "", show: filter = "all" } = await searchParams;
  const { houses } = await loadSnapshot();
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  const matches = houses.filter((h) => {
    const text = [h.values.address, h.values.city, h.values.state, h.values.zip, ...h.rows.map((r) => r.recordId)].join(" ").toLowerCase();
    const kept = filter === "gaps" ? h.gaps.length > 0 && h.status === "ready" : filter === "twins" ? !!h.lookalikeKey : filter === "all" || h.status === filter;
    return kept && words.every((w) => text.includes(w));
  });
  return (
    <>
      <h1>{plural(matches.length, "house")}</h1>
      <form className="row">
        <input type="search" name="q" defaultValue={q} placeholder="Address, city, ZIP or record" aria-label="Search houses" style={{ width: 300 }} />
        <select name="show" defaultValue={filter} aria-label="Show">{Object.entries(FILTERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <button className="btn">Search</button>
      </form>
      <section className="sheet">
        {matches.length === 0 ? <p>{houses.length ? "No house matches. Try fewer words or show all." : <><Link href="/">Import a file</Link> to see houses here.</>}</p> : (
          <table className="stack">
            <thead><tr><th>House</th><th className="n">Price</th><th className="n">Sq ft</th><th className="n">Rows</th><th className="after-n">Status</th></tr></thead>
            <tbody>
              {matches.slice(0, SHOWN).map((h) => (
                <tr key={h.key}>
                  <td><Link href={`/houses/${h.key}`}><strong>{h.values.address}</strong></Link><br /><span className="small soft">{h.values.city}, {h.values.state} {h.values.zip}</span></td>
                  <td className="n">{cell(h, "list_price")}</td>
                  <td className="n">{cell(h, "sqft")}{h.values.sqft !== null && <span className="only-small"> sq ft</span>}</td>
                  <td className="n">{h.rows.length}<span className="only-small"> {h.rows.length === 1 ? "row" : "rows"}</span></td>
                  <td className="after-n">
                    {h.status === "held" ? <span className="c-person">Held</span> : h.status === "rejected" ? <span className="soft">Rejected</span> : <span className="c-ready">Ready</span>}
                    {h.gaps.length > 0 && h.status !== "rejected" && <> <mark>no {h.gaps.map((g) => FIELD_LABELS[g].toLowerCase().replace("zip", "ZIP")).join(", ")}</mark></>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {matches.length > SHOWN && <p className="soft">Showing the first {SHOWN}. Search to narrow it down, or export for the full list.</p>}
      </section>
    </>
  );
}
