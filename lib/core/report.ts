import { FIELD_LABELS, PROBLEMS } from "./rules";
import { show } from "./format";
import { FIELDS, type CleanRow, type Finding, type ImportInfo, type Outcome, type ProblemType, type Snapshot } from "./types";

export type ProblemCount = { type: ProblemType; found: number } & Record<Outcome, number>;

/** Before and after, by problem type. `found` always equals the sum of the outcomes. */
export function countProblems(findings: Finding[], importId?: number): ProblemCount[] {
  const table = new Map<ProblemType, ProblemCount>();
  for (const f of findings) {
    if (importId !== undefined && !f.importIds.includes(importId)) continue;
    const row = table.get(f.type) ?? { type: f.type, found: 0, fixed: 0, gap: 0, review: 0, decided: 0, rejected: 0 };
    row.found++;
    row[f.outcome]++;
    table.set(f.type, row);
  }
  const order = Object.keys(PROBLEMS);
  return [...table.values()].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
}

/** True when nothing in the row was missing or untrue. Style problems don't count against it. */
export function arrivedSound(row: CleanRow): boolean {
  return !row.rejected && FIELDS.every((f) => {
    const { problem } = row.cells[f];
    return !problem || PROBLEMS[problem].group === "style";
  });
}

export interface SourceQuality {
  source: string;
  /** One entry per import that carried this source, oldest first. */
  points: { importId: number; filename: string; rows: number; sound: number }[];
}

/**
 * The number a manager tracks: the share of a source's rows that arrived with
 * nothing missing and nothing impossible. It measures the feed, not our cleanup.
 */
export function sourceQuality(rows: CleanRow[], imports: ImportInfo[]): SourceQuality[] {
  return [...new Set(rows.map((r) => r.source))].map((source) => ({
    source,
    points: imports.flatMap((i) => {
      const own = rows.filter((r) => r.source === source && r.importId === i.id);
      return own.length ? [{ importId: i.id, filename: i.filename, rows: own.length, sound: own.filter(arrivedSound).length }] : [];
    }),
  })).sort((a, b) => share(a) - share(b));
}

/** Below this, one bad row swings the score too far to call it a trend. */
export const TREND_ROWS = 5;

export const share = (q: SourceQuality) => {
  const last = q.points[q.points.length - 1];
  return last.sound / last.rows;
};

export interface ImportEffect {
  added: number;
  /** Prices first, routine day counts last. */
  changes: { key: string; address: string; field: string; from: string; to: string }[];
  /** Houses that were ready and would stop being ready. */
  newlyHeld: { key: string; address: string }[];
}

const ROUTINE = [FIELD_LABELS.listed_date, FIELD_LABELS.days_listed];
const weight = (field: string) => (field === FIELD_LABELS.list_price ? 0 : 1 + ROUTINE.indexOf(field) + 1);

/** What accepting a waiting import would do to data people already rely on. */
export function compare(before: Snapshot, after: Snapshot): ImportEffect {
  const old = new Map(before.houses.map((h) => [h.key, h]));
  const effect: ImportEffect = { added: 0, changes: [], newlyHeld: [] };
  for (const house of after.houses) {
    const was = old.get(house.key);
    if (!was) { effect.added++; continue; }
    const address = String(house.values.address);
    if (was.status === "ready" && house.status === "held") effect.newlyHeld.push({ key: house.key, address });
    for (const f of FIELDS) {
      if (was.values[f] !== house.values[f] && house.values[f] !== null) {
        effect.changes.push({ key: house.key, address, field: FIELD_LABELS[f], from: show(f, was.values[f]), to: show(f, house.values[f]) });
      }
    }
  }
  effect.changes.sort((a, b) => weight(a.field) - weight(b.field));
  return effect;
}
