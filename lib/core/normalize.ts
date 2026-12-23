import { CITIES, PROPERTY_TYPES, RULES, SOURCE_NAMES, STATUSES, STREET_SUFFIXES, ZIP_RANGES } from "./rules";
import { ROW_ERROR } from "./csv";
import type { Cell, CleanRow, Field, ProblemType, RawRow, Value } from "./types";

const ok = (raw: string, value: Value): Cell => ({ raw, value, state: "ok" });
const fixed = (raw: string, value: Value, problem: ProblemType, reason: string): Cell =>
  ({ raw, value, state: "fixed", problem, reason });
const missing = (raw: string, problem: ProblemType, reason = "Arrived blank."): Cell =>
  ({ raw, value: null, state: "missing", problem, reason });
const invalid = (raw: string, problem: ProblemType, reason: string): Cell =>
  ({ raw, value: null, state: "invalid", problem, reason });

const BLANKS = new Set(["", "n/a", "na", "null", "none", "unknown", "-", "?"]);
const isBlank = (raw: string) => BLANKS.has(raw.trim().toLowerCase());

const titleCase = (s: string) =>
  s.toLowerCase().replace(/[a-z0-9']+/g, (w) => (/^\d/.test(w) ? w : w[0].toUpperCase() + w.slice(1)));
const squash = (s: string) => s.trim().replace(/\s+/g, " ");

export function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

export function cleanAddress(raw: string): Cell {
  if (isBlank(raw)) return missing(raw, "other_missing");
  const styled = titleCase(squash(raw.replace(/[.,]/g, " ")));
  const words = styled.split(" ");
  // The suffix is the last word, or sits just before a unit ("Oak Street Unit 4").
  const unitAt = words.findIndex((w, i) => i > 1 && /^(unit|apt|suite|ste|#.*)$/i.test(w));
  const at = (unitAt === -1 ? words.length : unitAt) - 1;
  const suffix = STREET_SUFFIXES[words[at].toLowerCase()];
  const suffixChanged = at > 0 && suffix !== undefined && suffix !== words[at];
  if (suffixChanged) words[at] = suffix;
  const value = words.join(" ");
  if (value === raw) return ok(raw, value);
  return suffixChanged
    ? fixed(raw, value, "address_suffix", "Street suffix shortened to its postal form.")
    : fixed(raw, value, "text_style", "Casing and spacing standardized.");
}

export function cleanCity(raw: string, state: string): Cell {
  if (isBlank(raw)) return missing(raw, "other_missing");
  const styled = titleCase(squash(raw.replace(/\./g, " "))).replace(/^Ft /, "Fort ").replace(/^Mt /, "Mount ");
  const known = Object.keys(CITIES);
  if (!known.includes(styled)) {
    const allowed = styled.length >= 7 ? 2 : 1;
    const near = known.filter((c) => CITIES[c] === state && editDistance(c, styled) <= allowed);
    if (near.length === 1) {
      return fixed(raw, near[0], "city_spelling", `Closest known city in ${state} is ${near[0]}.`);
    }
  }
  if (styled === raw) return ok(raw, styled);
  if (/^f[t]\b/i.test(raw.trim())) return fixed(raw, styled, "city_spelling", "Abbreviation spelled out.");
  return fixed(raw, styled, "text_style", "Casing and spacing standardized.");
}

export function cleanState(raw: string): Cell {
  if (isBlank(raw)) return missing(raw, "other_missing");
  const value = raw.trim().toUpperCase();
  if (!ZIP_RANGES[value]) return invalid(raw, "other_invalid", `${raw.trim()} is not a US state code.`);
  return value === raw ? ok(raw, value) : fixed(raw, value, "text_style", "Casing and spacing standardized.");
}

export function cleanZip(raw: string, state: string): Cell {
  if (isBlank(raw)) return missing(raw, "zip_missing");
  const text = raw.trim().replace(/\.0$/, "");
  const plus4 = /^(\d{5})-?\d{4}$/.exec(text);
  let zip = plus4 ? plus4[1] : text;
  const inState = (z: string) =>
    !ZIP_RANGES[state] || ZIP_RANGES[state].some(([lo, hi]) => +z.slice(0, 3) >= lo && +z.slice(0, 3) <= hi);

  // Spreadsheets drop leading zeros. Only believe that where the state's ZIPs start with 0.
  let restored = false;
  if (/^\d{4}$/.test(zip) && ZIP_RANGES[state]?.some(([lo]) => lo < 100) && inState(`0${zip}`)) {
    zip = `0${zip}`;
    restored = true;
  }
  if (!/^\d{5}$/.test(zip)) {
    return invalid(raw, "zip_invalid", /^\d+$/.test(zip) ? `Has ${zip.length} digits, a ZIP has 5.` : "Not a ZIP code.");
  }
  if (!inState(zip)) return invalid(raw, "zip_invalid", `${zip} is not in ${state}.`);
  if (restored) return fixed(raw, zip, "number_format", "Leading zero restored.");
  if (plus4) return fixed(raw, zip, "zip_plus4", "Kept the five-digit ZIP.");
  return zip === raw ? ok(raw, zip) : fixed(raw, zip, "text_style", "Spacing removed.");
}

/** Reads "$144,000.0" or "2,630 sqft". Returns null for anything that isn't one plain number. */
function readNumber(raw: string): number | null {
  const text = raw.trim().replace(/[$,]/g, "").replace(/\s*(sq\.?\s*ft\.?|sqft|sf|usd)$/i, "");
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
}

interface NumberRule {
  min: number;
  max: number;
  missing: ProblemType;
  implausible: ProblemType;
  step?: number;
  money?: boolean;
}

const thisYear = new Date().getFullYear();
const NUMBER_RULES: Partial<Record<Field, NumberRule>> = {
  list_price: { ...RULES.price, missing: "price_missing", implausible: "price_implausible", money: true },
  sqft: { ...RULES.sqft, missing: "sqft_missing", implausible: "sqft_implausible" },
  beds: { min: 0, max: 20, missing: "beds_missing", implausible: "other_invalid", step: 1 },
  baths: { min: 0.5, max: 20, missing: "baths_missing", implausible: "other_invalid", step: 0.5 },
  year_built: { min: 1700, max: thisYear + 2, missing: "other_missing", implausible: "other_invalid", step: 1 },
  lot_sqft: { min: 200, max: 50_000_000, missing: "other_missing", implausible: "other_invalid" },
  arv_estimate: { ...RULES.price, missing: "other_missing", implausible: "other_invalid", money: true },
  repair_estimate: { min: 0, max: 5_000_000, missing: "other_missing", implausible: "other_invalid", money: true },
  rent_estimate_monthly: { min: 100, max: 100_000, missing: "other_missing", implausible: "other_invalid", money: true },
  days_listed: { min: 0, max: 5_000, missing: "other_missing", implausible: "other_invalid", step: 1 },
};

export function cleanNumber(raw: string, field: Field): Cell {
  const rule = NUMBER_RULES[field]!;
  if (isBlank(raw)) return missing(raw, rule.missing);
  const value = readNumber(raw);
  if (value === null) return invalid(raw, rule.implausible, "Not a number.");
  const show = (n: number) => (rule.money ? "$" : "") + n.toLocaleString("en-US");
  if (value < rule.min) return invalid(raw, rule.implausible, `Below the ${show(rule.min)} minimum.`);
  if (value > rule.max) return invalid(raw, rule.implausible, `Above the ${show(rule.max)} maximum.`);
  if (rule.step && value % rule.step !== 0) return invalid(raw, rule.implausible, `Not a multiple of ${rule.step}.`);
  // "156000.0" is the same number, not a problem worth reporting.
  return /^\d+(\.\d+)?$/.test(raw.trim())
    ? ok(raw, value)
    : fixed(raw, value, "number_format", "Symbols and units removed.");
}

function cleanCategory(raw: string, allowed: string[]): Cell {
  if (isBlank(raw)) return missing(raw, "other_missing");
  const value = allowed.find((a) => a.toLowerCase() === squash(raw.replace(/[_-]/g, " ")).toLowerCase());
  if (!value) return invalid(raw, "other_invalid", `Expected one of: ${allowed.join(", ")}.`);
  return value === raw ? ok(raw, value) : fixed(raw, value, "text_style", "Casing and spacing standardized.");
}

export type DateOrder = "day-first" | "month-first" | "unclear";
export type DateOrders = Record<"-" | "/", { order: DateOrder; dayFirst: number; monthFirst: number }>;

const SHORT_DATE = /^(\d{1,2})([-/])(\d{1,2})\2(\d{4})$/;

/**
 * 02-04-2026 could be February or April. The file usually answers this itself:
 * if every unambiguous dash date is day-first, the ambiguous ones are too.
 * Mixed evidence means we don't guess.
 */
export function inferDateOrders(dates: string[]): DateOrders {
  const orders: DateOrders = {
    "-": { order: "unclear", dayFirst: 0, monthFirst: 0 },
    "/": { order: "unclear", dayFirst: 0, monthFirst: 0 },
  };
  for (const text of dates) {
    const m = SHORT_DATE.exec(text.trim());
    if (!m) continue;
    const o = orders[m[2] as "-" | "/"];
    if (+m[1] > 12 && +m[3] <= 12) o.dayFirst++;
    if (+m[3] > 12 && +m[1] <= 12) o.monthFirst++;
  }
  for (const o of Object.values(orders)) {
    if (o.dayFirst && !o.monthFirst) o.order = "day-first";
    if (o.monthFirst && !o.dayFirst) o.order = "month-first";
  }
  return orders;
}

/** `asOf` is the day the file arrived, so a verdict never changes as time passes. */
export function cleanDate(raw: string, orders: DateOrders, asOf: string): Cell {
  if (isBlank(raw)) return missing(raw, "other_missing");
  const text = raw.trim();
  let y: number, m: number, d: number;
  let how = "Rewritten as year-month-day.";
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(text);
  const short = SHORT_DATE.exec(text);
  if (iso) {
    [y, m, d] = [+iso[1], +iso[2], +iso[3]];
  } else if (short) {
    const [a, b] = [+short[1], +short[3]];
    y = +short[4];
    const evidence = orders[short[2] as "-" | "/"];
    const order = a > 12 ? "day-first" : b > 12 ? "month-first" : a === b ? "day-first" : evidence.order;
    if (order === "unclear") return invalid(raw, "date_invalid", "Could be day-first or month-first, and the file doesn't settle it.");
    [d, m] = order === "day-first" ? [a, b] : [b, a];
    if (a <= 12 && b <= 12 && a !== b) {
      how = `Read as ${order}, like all ${Math.max(evidence.dayFirst, evidence.monthFirst)} clear dates in this format in the file.`;
    }
  } else {
    return invalid(raw, "date_invalid", "Not a date.");
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return invalid(raw, "date_invalid", "No such day.");
  const value = date.toISOString().slice(0, 10);
  if (value > asOf) return invalid(raw, "date_invalid", `${value} is after the file arrived (${asOf}).`);
  return value === raw ? ok(raw, value) : fixed(raw, value, "date_format", how);
}

export function cleanSource(raw: string): string {
  const name = squash(raw.replace(/[_-]/g, " "));
  return SOURCE_NAMES[name.toLowerCase()] ?? (name ? titleCase(name) : "Unknown Source");
}

export function cleanRow(row: RawRow, orders: DateOrders, asOf: string): CleanRow {
  const get = (name: string) => row.data[name] ?? "";
  let state = cleanState(get("state"));
  const city = cleanCity(get("city"), String(state.value ?? ""));
  if (state.value === null && CITIES[String(city.value)]) {
    state = fixed(get("state"), CITIES[String(city.value)], "other_missing", `${city.value} is in ${CITIES[String(city.value)]}.`);
  }
  const num = (f: Field) => cleanNumber(get(f), f);
  const cells: Record<Field, Cell> = {
    address: cleanAddress(get("address")),
    city,
    state,
    zip: cleanZip(get("zip"), String(state.value ?? "")),
    property_type: cleanCategory(get("property_type"), PROPERTY_TYPES),
    beds: num("beds"), baths: num("baths"), sqft: num("sqft"), year_built: num("year_built"),
    lot_sqft: num("lot_sqft"), list_price: num("list_price"), arv_estimate: num("arv_estimate"),
    repair_estimate: num("repair_estimate"), rent_estimate_monthly: num("rent_estimate_monthly"),
    days_listed: num("days_listed"),
    status: cleanCategory(get("status"), STATUSES),
    listed_date: cleanDate(get("listed_date"), orders, asOf),
  };
  const unidentified = (["address", "city", "state"] as const).filter((f) => cells[f].value === null);
  return {
    importId: row.importId,
    rowNo: row.rowNo,
    recordId: get("record_id") || `row ${row.rowNo}`,
    sourceId: get("id").trim(),
    source: cleanSource(get("source")),
    cells,
    rejected: get(ROW_ERROR)
      || (unidentified.length ? `No usable ${unidentified.join(" or ")}, so it can't be tied to a house.` : undefined),
  };
}
