import { createHash } from "node:crypto";
import { editDistance } from "./normalize";
import type { CleanRow, Decision, Field, Value } from "./types";

export const shortHash = (s: string) => createHash("sha1").update(s).digest("hex").slice(0, 10);

/** Same address, city and state means same house. File IDs are ignored: they are reused across houses. */
export function houseKey(row: CleanRow): string {
  const { address, city, state } = row.cells;
  return shortHash([address, city, state].map((c) => String(c.value).toUpperCase()).join("|"));
}

/** The rows for one address, before anything is resolved. */
export interface Group {
  key: string;
  rows: CleanRow[];
}

export function groupByAddress(rows: CleanRow[]): Map<string, Group> {
  const groups = new Map<string, Group>();
  for (const row of rows) {
    if (row.rejected) continue;
    const key = houseKey(row);
    const group = groups.get(key) ?? { key, rows: [] };
    group.rows.push(row);
    groups.set(key, group);
  }
  return groups;
}

export function validValues(group: Group, field: Field): Value[] {
  return [...new Set(group.rows.map((r) => r.cells[field].value).filter((v) => v !== null))];
}

/** Follows "X was merged into Y, Y into Z" so every address resolves to its surviving one. */
export function mergeAliases(decisions: Decision[]): (key: string) => string {
  const alias = new Map<string, string>();
  for (const { payload } of decisions) {
    if (payload.action !== "merge") continue;
    for (const key of payload.same) if (key !== payload.into) alias.set(key, payload.into);
  }
  return (key) => {
    const seen = new Set<string>();
    while (alias.has(key) && !seen.has(key)) {
      seen.add(key);
      key = alias.get(key)!;
    }
    return key;
  };
}

export function applyMerges(groups: Map<string, Group>, resolve: (key: string) => string): Map<string, Group> {
  const merged = new Map<string, Group>();
  for (const group of groups.values()) {
    // If the surviving address is no longer in the data (its import was rolled back), leave this one alone.
    const target = groups.has(resolve(group.key)) ? resolve(group.key) : group.key;
    const into = merged.get(target) ?? { key: target, rows: [] };
    into.rows.push(...group.rows);
    merged.set(target, into);
  }
  return merged;
}

/**
 * Finds different addresses that appear to describe one building. Two ways in:
 *  - same city, year built and lot size, plus two of: square feet, value after repair, rent;
 *  - same house number with a street name one or two letters off, plus two matching facts.
 * The result is a question for a person, never a merge.
 */
export function findLookalikes(groups: Map<string, Group>): string[][] {
  const parent = new Map([...groups.keys()].map((k) => [k, k]));
  const root = (k: string): string => {
    while (parent.get(k) !== k) k = parent.get(k)!;
    return k;
  };
  const join = (a: string, b: string) => parent.set(root(a), root(b));

  const byFacts = new Map<string, string>();
  const byNumber = new Map<string, Group[]>();
  for (const group of groups.values()) {
    for (const { cells } of group.rows) {
      const place = `${cells.city.value}|${cells.state.value}`;
      const [year, lot] = [cells.year_built.value, cells.lot_sqft.value];
      if (year === null || lot === null) continue;
      const extras = (["sqft", "arv_estimate", "rent_estimate_monthly"] as const).map((f) => cells[f].value);
      for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
        if (extras[i] === null || extras[j] === null) continue;
        const facts = [place, year, lot, i, extras[i], j, extras[j]].join("|");
        const first = byFacts.get(facts);
        if (first) join(group.key, first);
        else byFacts.set(facts, group.key);
      }
    }
    const { address, city } = group.rows[0].cells;
    const bucket = `${city.value}|${String(address.value).split(" ")[0]}`;
    byNumber.set(bucket, [...(byNumber.get(bucket) ?? []), group]);
  }

  const facts: Field[] = ["year_built", "lot_sqft", "sqft", "zip"];
  for (const bucket of byNumber.values()) {
    bucket.forEach((a, i) => bucket.slice(i + 1).forEach((b) => {
      const [x, y] = [a, b].map((g) => String(g.rows[0].cells.address.value));
      if (editDistance(x, y) > 2) return;
      const shared = facts.filter((f) => validValues(a, f).some((v) => validValues(b, f).includes(v)));
      if (shared.length >= 2) join(a.key, b.key);
    }));
  }

  const clusters = new Map<string, string[]>();
  for (const key of groups.keys()) clusters.set(root(key), [...(clusters.get(root(key)) ?? []), key]);
  return [...clusters.values()].filter((c) => c.length > 1).map((c) => c.sort());
}
