import fs from "node:fs";
import { parseFile } from "@/lib/core/csv";
import { derive } from "@/lib/core/derive";
import type { Decision, DecisionPayload, FieldItem, ImportInfo, LookalikeItem, RawRow, Snapshot } from "@/lib/core/types";

export const fixture = (name: string) => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

export const HOUSE = {
  record_id: "R1", id: "P1", address: "10 Oak St", city: "Dallas", state: "TX", zip: "75236",
  property_type: "Duplex", beds: "3", baths: "2", sqft: "1500", year_built: "1980", lot_sqft: "6000",
  list_price: "200000", arv_estimate: "300000", repair_estimate: "20000", rent_estimate_monthly: "1800",
  days_listed: "5", status: "Active", source: "Partner Feed", listed_date: "2026-05-01",
};
export type Row = Partial<typeof HOUSE> & Record<string, string>;

/** Each argument is one import file. */
export function run(files: Row[][], decisions: Decision[] = []): Snapshot {
  const imports: ImportInfo[] = files.map((_, i) => ({ id: i + 1, filename: `file${i + 1}.csv`, createdAt: `2026-12-${10 + i}T12:00:00.000Z` }));
  const raw: RawRow[] = files.flatMap((rows, i) =>
    rows.map((r, n) => ({ importId: i + 1, rowNo: n + 1, data: { ...HOUSE, record_id: `R${n + 1}`, ...r } })));
  return derive(raw, imports, decisions);
}

export function runCsv(text: string): Snapshot {
  const raw = parseFile(text).map((data, i) => ({ importId: 1, rowNo: i + 1, data }));
  return derive(raw, [{ id: 1, filename: "f.csv", createdAt: "2026-12-23T12:00:00.000Z" }], []);
}

export const decision = (itemKey: string, payload: DecisionPayload, id = 1): Decision =>
  ({ id, itemKey, payload, title: "Test.", reviewer: "Sam", note: "", createdAt: "2026-12-20T00:00:00.000Z" });

export const fieldItems = (s: Snapshot) => s.items.filter((i): i is FieldItem => i.kind === "field");
export const lookalikes = (s: Snapshot) => s.items.filter((i): i is LookalikeItem => i.kind === "lookalike");
