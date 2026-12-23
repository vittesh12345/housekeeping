import { PROBLEMS } from "@/lib/core/rules";
import { TREND_ROWS, type ProblemCount, type SourceQuality } from "@/lib/core/report";
import type { House } from "@/lib/core/types";

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export function Strip({ houses }: { houses: House[] }) {
  const parts = [
    { cls: "ready", n: houses.filter((h) => h.status === "ready" && !h.gaps.length).length, label: "ready" },
    { cls: "gaps", n: houses.filter((h) => h.status === "ready" && h.gaps.length).length, label: "ready, with a known gap" },
    { cls: "held", n: houses.filter((h) => h.status === "held").length, label: "held for a decision" },
    { cls: "out", n: houses.filter((h) => h.status === "rejected").length, label: "rejected" },
  ].filter((p) => p.n);
  return (
    <div className="lead">
      <div className="strip" aria-hidden="true">{parts.map((p) => <i key={p.cls} className={p.cls} style={{ flex: p.n }} />)}</div>
      <ul className="key">
        {parts.map((p) => (
          <li key={p.cls}><b className={p.cls === "held" ? "c-person" : p.cls === "out" ? "soft" : "c-ready"}>{p.n}</b>{p.cls === "gaps" ? <mark>{p.label}</mark> : p.label}</li>
        ))}
      </ul>
    </div>
  );
}

const Num = ({ n, cls = "" }: { n: number; cls?: string }) => <td className={`n ${n ? cls : "zero"}`}>{n}</td>;

export function ProblemTable({ counts }: { counts: ProblemCount[] }) {
  const groups = [
    ["substance", "Missing or untrue"], ["matching", "Found by comparing records"], ["style", "Style only"],
  ] as const;
  const total = (rows: ProblemCount[], k: "found" | "fixed" | "gap" | "review") => rows.reduce((s, r) => s + r[k], 0);
  const settled = (r: ProblemCount) => r.decided + r.rejected;
  return (
    <table className="counts">
      <thead><tr><th>Problem</th><th className="n">Before</th><th className="n">Fixed</th><th className="n">Decided</th><th className="n">Gap</th><th className="n">Open</th></tr></thead>
      {groups.map(([group, title]) => {
        const rows = counts.filter((c) => PROBLEMS[c.type].group === group);
        return rows.length > 0 && (
          <tbody key={group}>
            <tr><th colSpan={6} style={{ paddingTop: 20, color: "var(--ink)", fontSize: "1rem" }}>{title}</th></tr>
            {rows.map((c) => (
              <tr key={c.type}>
                <td>{PROBLEMS[c.type].label}</td>
                <td className="n">{c.found}</td><Num n={c.fixed} cls="c-system" /><Num n={settled(c)} />
                <td className={`n ${c.gap ? "" : "zero"}`}>{c.gap ? <mark>{c.gap}</mark> : 0}</td><Num n={c.review} cls="c-person" />
              </tr>
            ))}
          </tbody>
        );
      })}
      <tfoot>
        <tr><th style={{ color: "var(--ink)" }}>All problems</th>
          <th className="n">{total(counts, "found")}</th><th className="n">{total(counts, "fixed")}</th>
          <th className="n">{counts.reduce((s, c) => s + settled(c), 0)}</th>
          <th className="n">{total(counts, "gap")}</th><th className="n">{total(counts, "review")}</th></tr>
      </tfoot>
    </table>
  );
}

const percent = (p: { rows: number; sound: number }) => Math.round((100 * p.sound) / p.rows);

export function SourceTable({ quality }: { quality: SourceQuality[] }) {
  return (
    <table>
      <thead><tr><th>Source</th><th className="n">Rows</th><th className="n">Arrived sound</th><th className="n">Since last file</th></tr></thead>
      <tbody>
        {quality.map(({ source, points }) => {
          const last = points[points.length - 1];
          const previous = points[points.length - 2];
          const change = previous ? percent(last) - percent(previous) : null;
          return (
            <tr key={source}>
              <td>{source}</td><td className="n">{last.rows}</td><td className="n"><strong>{percent(last)}%</strong></td>
              <td className="n">{change === null ? <span className="soft">first file</span>
                : Math.min(last.rows, previous.rows) < TREND_ROWS ? <span className="soft">too few rows</span>
                : change === 0 ? "no change"
                : <span className={change > 0 ? "c-ready" : "c-person"}>{change > 0 ? "up" : "down"} {Math.abs(change)} pts</span>}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
