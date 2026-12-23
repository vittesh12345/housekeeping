import { FIELD_LABELS, MARKET_FIELDS, PROBLEMS, RULES } from "@/lib/core/rules";

const GROUPS = { style: "Fixed on sight", substance: "Missing or untrue values", matching: "Comparing records" } as const;

export default function Rules() {
  const usd = (n: number) => `$${n.toLocaleString("en-US")}`;
  const num = (n: number) => n.toLocaleString("en-US");
  return (
    <>
      <section className="lead">
        <h1>The rules, in plain words</h1>
        <p>This page is drawn from the same settings the checks run on. The system fixes what it can prove, records what it can&rsquo;t find, and asks when a wrong guess would cost money.</p>
      </section>
      <div className="split">
        <section className="sheet">
          <h2>What counts as believable</h2>
          <dl className="facts">
            <div><dt>List price</dt><dd>{usd(RULES.price.min)} to {usd(RULES.price.max)}</dd></div>
            <div><dt>Square feet</dt><dd>{num(RULES.sqft.min)} to {num(RULES.sqft.max)}</dd></div>
            <div><dt>Price gap a person must settle</dt><dd>over {100 * RULES.priceTolerance}%</dd></div>
            <div><dt>Size gap a person must settle</dt><dd>over {100 * RULES.sqftTolerance}%</dd></div>
          </dl>
          <p className="small soft">A person can overrule these limits in review. A ZIP must have five digits and belong to the state.</p>
        </section>
        <section className="sheet">
          <h2>Which source wins</h2>
          <p>A row that also holds an impossible price or size always loses to a sound row. After that, the order depends on the field.</p>
          <h3>Building facts</h3>
          <p>{RULES.factSources.join(", then ")}. The county measured the building.</p>
          <h3>Listing facts</h3>
          <p>{RULES.marketSources.join(", then ")}. Whoever is closest to the listing hears first.</p>
          <p className="small soft">Listing facts: {MARKET_FIELDS.map((f) => FIELD_LABELS[f].toLowerCase()).join(", ")}. A newer file from one source replaces that source&rsquo;s older value.</p>
        </section>
      </div>
      {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((group) => (
        <section className="sheet" key={group}>
          <h2>{GROUPS[group]}</h2>
          <table className="stack"><tbody>
            {Object.values(PROBLEMS).filter((p) => p.group === group).map((p) => (
              <tr key={p.label}><td style={{ width: "34%" }}><strong>{p.label}</strong></td><td>{p.does}</td></tr>
            ))}
          </tbody></table>
        </section>
      ))}
    </>
  );
}
