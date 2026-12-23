import { describe, expect, it } from "vitest";
import { FIELDS } from "@/lib/core/types";
import { countProblems } from "@/lib/core/report";
import { fieldItems, fixture, lookalikes, runCsv } from "./helpers";

/**
 * The strongest check we have: the brief ships a clean file with 30 of the
 * same houses. Clean the messy file, then compare it with the clean one.
 */
const messy = runCsv(fixture("messy-properties.csv"));
const truth = runCsv(fixture("properties.csv"));

describe("the messy file against the clean reference", () => {
  const compared = truth.houses.flatMap((t) => {
    const ours = messy.houses.find((h) => h.key === t.key);
    return FIELDS.filter((f) => f !== "listed_date").map((f) => ({ house: t.values.address, f, ours: ours?.values[f] ?? null, truth: t.values[f] }));
  });

  it("gets no value wrong across 30 houses and 16 fields", () => {
    expect(compared).toHaveLength(480);
    expect(compared.filter((c) => c.ours !== null && c.ours !== c.truth)).toEqual([]);
  });
  it("leaves open only the two prices the sources fight over, and suggests the right answer for both", () => {
    const open = compared.filter((c) => c.ours === null);
    expect(open.map((c) => [c.house, c.f])).toEqual([["4347 Ash Ave", "list_price"], ["5244 Sycamore St", "list_price"]]);
    for (const { house, truth: price } of open) {
      const key = messy.houses.find((h) => h.values.address === house)!.key;
      expect(fieldItems(messy).find((i) => i.houseKey === key)?.suggestion?.value).toBe(price);
    }
  });
  it("turns 187 rows into 120 addresses and a queue a person can finish", () => {
    expect(messy.rows).toHaveLength(187);
    expect(messy.houses).toHaveLength(120);
    expect(messy.houses.filter((h) => h.status === "held")).toHaveLength(24);
    expect(fieldItems(messy)).toHaveLength(24);
    expect(lookalikes(messy)).toHaveLength(29);
  });
});

it("finds nothing wrong with the clean file except the date column it doesn't have", () => {
  expect(truth.items).toHaveLength(0);
  expect(countProblems(truth.findings).map((c) => [c.type, c.gap])).toEqual([["other_missing", 30]]);
});
