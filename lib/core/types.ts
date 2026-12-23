/** The columns a clean house record carries, in export order. */
export const FIELDS = [
  "address", "city", "state", "zip", "property_type", "beds", "baths", "sqft",
  "year_built", "lot_sqft", "list_price", "arv_estimate", "repair_estimate",
  "rent_estimate_monthly", "days_listed", "status", "listed_date",
] as const;

export type Field = (typeof FIELDS)[number];
export type Value = string | number | null;

/** One line of an imported file, exactly as it arrived. Never edited. */
export interface RawRow {
  importId: number;
  rowNo: number;
  data: Record<string, string>;
}

export interface ImportInfo {
  id: number;
  filename: string;
  createdAt: string;
}

export type CellState = "ok" | "fixed" | "missing" | "invalid";

/** The result of checking one raw cell. */
export interface Cell {
  raw: string;
  value: Value;
  state: CellState;
  problem?: ProblemType;
  reason?: string;
}

export interface CleanRow {
  importId: number;
  rowNo: number;
  recordId: string;
  sourceId: string;
  source: string;
  cells: Record<Field, Cell>;
  /** Set when the row can't be tied to a house at all. */
  rejected?: string;
}

export type ProblemType =
  | "text_style" | "source_label" | "address_suffix" | "city_spelling" | "number_format"
  | "date_format" | "zip_plus4"
  | "zip_missing" | "zip_invalid" | "beds_missing" | "baths_missing" | "sqft_missing"
  | "sqft_implausible" | "price_missing" | "price_implausible"
  | "date_invalid" | "other_missing" | "other_invalid"
  | "duplicate_row" | "source_conflict" | "date_disagreement" | "id_reused" | "lookalike"
  | "row_rejected";

/** Where a problem ended up. Every problem found has exactly one outcome. */
export type Outcome = "fixed" | "gap" | "review" | "decided" | "rejected";

export interface Finding {
  type: ProblemType;
  outcome: Outcome;
  field?: Field | "source" | "id";
  houseKey?: string;
  importIds: number[];
  rowNo?: number;
  recordId?: string;
  from?: string;
  to?: string;
  reason: string;
}

export interface Candidate {
  value: Value;
  raw: string;
  valid: boolean;
  source: string;
  recordId: string;
  importId: number;
  rowNo: number;
}

export interface Suggestion {
  value: Value;
  why: string;
}

/** A question only a person should answer about one field of one house. */
export interface FieldItem {
  kind: "field";
  key: string;
  houseKey: string;
  field: Field;
  title: string;
  why: string;
  candidates: Candidate[];
  suggestion?: Suggestion;
  importIds: number[];
}

/** Several addresses whose records describe what looks like one building. */
export interface LookalikeItem {
  kind: "lookalike";
  key: string;
  members: string[];
  why: string;
  importIds: number[];
}

export type ReviewItem = FieldItem | LookalikeItem;

export type DecisionPayload =
  | { action: "approve" | "edit"; value: string | number }
  | { action: "blank" }
  | { action: "reject" }
  | { action: "separate"; members: string[] }
  | { action: "merge"; members: string[]; same: string[]; into: string };

export interface Decision {
  id: number;
  itemKey: string;
  title: string;
  payload: DecisionPayload;
  reviewer: string;
  note: string;
  createdAt: string;
}

export type HouseStatus = "ready" | "held" | "rejected";

export interface HistoryEntry {
  actor: "file" | "system" | "person";
  who: string;
  at: string;
  field?: string;
  from?: string;
  to?: string;
  text: string;
}

export interface House {
  key: string;
  values: Record<Field, Value>;
  status: HouseStatus;
  gaps: Field[];
  openItems: string[];
  lookalikeKey?: string;
  rows: CleanRow[];
  sources: string[];
  history: HistoryEntry[];
}

export interface Snapshot {
  houses: House[];
  items: ReviewItem[];
  findings: Finding[];
  rows: CleanRow[];
}
