import Link from "next/link";
import { Queue, UndoButton, type HouseCard } from "@/components/queue";
import { plural } from "@/components/report";
import { show } from "@/lib/core/format";
import type { House } from "@/lib/core/types";
import { listDecisions, loadSnapshot } from "@/lib/store";

function card(h: House): HouseCard {
  const v = h.values;
  const facts = [
    `ZIP ${show("zip", v.zip)}`, `${show("sqft", v.sqft)} sq ft`, `${show("beds", v.beds)} bed`,
    `${show("baths", v.baths)} bath`, show("list_price", v.list_price),
  ];
  return { key: h.key, address: String(v.address), place: `${v.city}, ${v.state}`, facts: facts.join(", "), sources: h.sources.join(", ") };
}

export default async function Review() {
  const [{ houses, items }, decisions] = await Promise.all([loadSnapshot(), listDecisions()]);
  const byKey = new Map(houses.map((h) => [h.key, h]));
  const fields = items.flatMap((i) => {
    if (i.kind !== "field") return [];
    const { address, place } = card(byKey.get(i.houseKey)!);
    return [{ ...i, address, place }];
  });
  const lookalikes = items.flatMap((i) =>
    i.kind === "lookalike" ? [{ key: i.key, why: i.why, houses: i.members.map((m) => card(byKey.get(m)!)) }] : []);

  return (
    <>
      <section className="lead">
        <h1>{items.length ? `${plural(items.length, "question")} only a person should answer` : "Nothing needs a decision"}</h1>
        {items.length
          ? <p>The records don&rsquo;t settle these on their own. Your answer is saved with your name, and new evidence reopens the question.</p>
          : <p>{houses.length ? <>Clean data is ready to <a href="/api/export">export</a>.</> : <><Link href="/">Import a file</Link> to get started.</>}</p>}
      </section>
      <Queue fields={fields} lookalikes={lookalikes} />
      {decisions.length > 0 && (
        <section className="sheet">
          <h2>Decided ({decisions.length})</h2>
          <table className="stack">
            <thead><tr><th>Decision</th><th>By</th><th /></tr></thead>
            <tbody>
              {[...decisions].reverse().map((d) => (
                <tr key={d.id}><td>{d.title}{d.note && <span className="soft"> &ldquo;{d.note}&rdquo;</span>}</td>
                  <td>{d.reviewer}, {d.createdAt.slice(0, 10)}</td><td><UndoButton id={d.id} /></td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
