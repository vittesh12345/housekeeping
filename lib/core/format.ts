import type { Field, Value } from "./types";

const MONEY = new Set<string>(["list_price", "arv_estimate", "repair_estimate", "rent_estimate_monthly"]);
const PLAIN = new Set<string>(["year_built", "beds", "baths"]);

export function show(field: Field | string | undefined, value: Value | undefined): string {
  if (value === null || value === undefined || value === "") return "blank";
  if (typeof value === "string" || PLAIN.has(field ?? "")) return String(value);
  return (MONEY.has(field ?? "") ? "$" : "") + value.toLocaleString("en-US");
}

/** Makes a blank or space-padded original visible, so "Dallas " doesn't look the same as "Dallas". */
export function showRaw(raw: string): string {
  if (raw.trim() === "") return "blank";
  return raw === raw.trim() ? raw : raw.replace(/^ +| +$/g, (s) => "␣".repeat(s.length));
}
