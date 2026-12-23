import Papa from "papaparse";
import { FIELD_LABELS } from "./rules";
import { FIELDS, type Snapshot } from "./types";

/** Excel runs cells that start with these. A listing file shouldn't be able to do that. */
const guard = (v: unknown) => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v ?? "");
const toCsv = (rows: Record<string, unknown>[], columns: string[]) =>
  Papa.unparse({ fields: columns, data: rows.map((r) => columns.map((c) => guard(r[c]))) });

/** Only houses with no open question about a price, size or ZIP, and none a person rejected. */
export function cleanCsv(snapshot: Snapshot): string {
  const rows = snapshot.houses.filter((h) => h.status === "ready").map((h) => ({
    house_id: h.key, ...h.values,
    known_gaps: h.gaps.join("; "),
    possible_duplicate: h.lookalikeKey ? "yes" : "no",
    sources: h.sources.join("; "),
    source_records: h.rows.map((r) => r.recordId).join("; "),
  }));
  return toCsv(rows, ["house_id", ...FIELDS, "known_gaps", "possible_duplicate", "sources", "source_records"]);
}

export function auditCsv(snapshot: Snapshot): string {
  const rows = snapshot.houses.flatMap((h) => h.history.map((e) => ({
    house_id: h.key, address: h.values.address, when: e.at, changed_by: e.actor, name: e.who,
    field: e.field ? FIELD_LABELS[e.field as keyof typeof FIELD_LABELS] : "", from: e.from, to: e.to, why: e.text,
  })));
  return toCsv(rows, ["house_id", "address", "when", "changed_by", "name", "field", "from", "to", "why"]);
}
