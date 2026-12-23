import Link from "next/link";
import { notFound } from "next/navigation";
import { show } from "@/lib/core/format";
import { FIELD_LABELS } from "@/lib/core/rules";
import { FIELDS, type Field } from "@/lib/core/types";
import { loadSnapshot } from "@/lib/store";

export default async function HousePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const { houses, items } = await loadSnapshot();
  const house = houses.find((h) => h.key === key);
  if (!house) notFound();
  const v = house.values;
  const waiting = new Set(items.flatMap((i) => (i.kind === "field" && i.houseKey === key ? [i.field] : [])));
  const status = {
    ready: <span className="c-ready">Ready to use.</span>,
    held: <span className="c-person">Held until someone answers {waiting.size === 1 ? "a question" : `${waiting.size} questions`}.</span>,
    rejected: <span className="soft">Rejected. Not in clean data.</span>,
  }[house.status];
  return (
    <>
      <section className="lead">
        <p><Link href="/houses">Houses</Link></p>
        <h1>{v.address}, {v.city}, {v.state} {v.zip}</h1>
        <p>{status} {house.lookalikeKey && "Other addresses share its building facts, so it may be a duplicate."} {(house.status === "held" || house.lookalikeKey) && <Link href="/review">Go to review</Link>}</p>
      </section>
      <section className="sheet">
        <h2>Clean record</h2>
        <dl className="facts">
          {FIELDS.filter((f) => !["address", "city", "state"].includes(f)).map((f) => (
            <div key={f}><dt>{FIELD_LABELS[f]}</dt>
              <dd>{waiting.has(f) ? <span className="c-person">needs a decision</span> : v[f] === null ? <mark>known gap</mark> : show(f, v[f])}</dd></div>
          ))}
        </dl>
      </section>
      <section className="sheet">
        <h2>How it got this way</h2>
        <ol className="timeline">
          {house.history.map((e, i) => (
            <li key={i} className={e.actor}>
              <span><strong>{e.who}</strong>{e.field && <span className="soft"> {FIELD_LABELS[e.field as Field]}</span>}</span>
              {e.to !== undefined && <span className={`redline ${e.actor}`}><s>{e.from}</s><ins>{e.to}</ins></span>}
              <span>{e.text}</span>
              {e.at !== house.history[i - 1]?.at && <time className="small soft" dateTime={e.at}>{e.at.slice(0, 16).replace("T", " ")} UTC</time>}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
