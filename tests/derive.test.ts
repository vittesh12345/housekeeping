import { describe, expect, it } from "vitest";
import { checkDecision } from "@/lib/core/decide";
import { auditCsv, cleanCsv } from "@/lib/core/export";
import { compare, countProblems, sourceQuality } from "@/lib/core/report";
import { decision, fieldItems, lookalikes, run, runCsv, type Row } from "./helpers";

describe("one house from many rows", () => {
  it("matches on address, ignoring style and the file's unreliable IDs", () => {
    const s = run([[{ id: "P1" }, { id: "P9", address: "10 OAK STREET", city: "dallas " }, { id: "P1", address: "99 Elm Ct", year_built: "1950" }]]);
    expect(s.houses.map((h) => h.rows.length).sort()).toEqual([1, 2]);
    expect(s.findings.filter((f) => f.type === "id_reused").map((f) => f.from)).toEqual(["P1"]);
  });
  it("keeps the same street in two cities apart", () => {
    expect(run([[{}, { city: "Houston", zip: "77098" }]]).houses).toHaveLength(2);
  });
  it("fills a blank or impossible value from another record and says where it came from", () => {
    const s = run([[{ zip: "", list_price: "12" }, { source: "LEGACY" }]]);
    expect(s.houses[0]).toMatchObject({ status: "ready", values: { zip: "75236", list_price: 200000 } });
    expect(s.findings.find((f) => f.type === "price_implausible")).toMatchObject({ outcome: "fixed", from: "12", to: "$200,000" });
    expect(s.houses[0].history.some((e) => e.from === "12" && e.text.includes("Legacy System (R2)"))).toBe(true);
  });
});

describe("what blocks a house and what doesn't", () => {
  it("lets a missing ZIP through as a known gap, but holds a wrong one", () => {
    expect(run([[{ zip: "" }]]).houses[0]).toMatchObject({ status: "ready", gaps: ["zip"] });
    expect(run([[{ zip: "7523" }]]).houses[0].status).toBe("held");
  });
  it("holds a house whose only price is missing or impossible", () => {
    expect(run([[{ list_price: "" }]]).houses[0].status).toBe("held");
    expect(run([[{ list_price: "9999999" }]]).houses[0].status).toBe("held");
  });
  it("sets a row aside when it can't be tied to a house", () => {
    const s = run([[{ address: "" }, {}]]);
    expect(s.houses).toHaveLength(1);
    expect(s.findings.filter((f) => f.type === "row_rejected")).toHaveLength(1);
  });
});

describe("when sources disagree", () => {
  it("settles a price gap of 3% or less by source rank", () => {
    const s = run([[{ source: "county_records", list_price: "206000" }, { source: "Partner Feed", list_price: "200000" }]]);
    expect(s.houses[0]).toMatchObject({ status: "ready", values: { list_price: 200000 } });
  });
  it("asks a person above 3%", () => {
    const s = run([[{ source: "county_records", list_price: "206001" }, { source: "Partner Feed", list_price: "200000" }]]);
    expect(fieldItems(s)).toMatchObject([{ field: "list_price", suggestion: { value: 200000 } }]);
  });
  it("trusts the county for building facts and the feed for listing facts", () => {
    const s = run([[{ source: "county_records", beds: "4", status: "New" }, { source: "Partner Feed", beds: "3", status: "Pending" }]]);
    expect(s.houses[0].values).toMatchObject({ beds: 4, status: "Pending" });
  });
  it("trusts a sound row over a higher-ranked row that holds an impossible value", () => {
    const s = run([[{ source: "county_records", list_price: "341000", sqft: "45000" }, { source: "LEGACY", list_price: "322000" }]]);
    expect(fieldItems(s)[0].suggestion?.value).toBe(322000);
  });
  it("never picks a ZIP on its own", () => {
    expect(fieldItems(run([[{}, { zip: "75224" }]]))[0].field).toBe("zip");
  });
});

describe("look-alikes", () => {
  const twin: Row = { address: "77 Birch Rd" };
  it("asks about different addresses with the same building facts, and never merges them alone", () => {
    const s = run([[{}, twin]]);
    expect(s.houses).toHaveLength(2);
    expect(lookalikes(s)).toHaveLength(1);
    expect(s.houses.every((h) => h.status === "ready")).toBe(true);
  });
  it("catches a mistyped street name", () => {
    const s = run([[{ address: "10 Hickory Ln" }, { address: "10 Hickry Ln", arv_estimate: "1", rent_estimate_monthly: "1" }]]);
    expect(lookalikes(s)).toHaveLength(1);
  });
  it("leaves unrelated houses alone", () => {
    expect(run([[{}, { address: "11 Oak St", year_built: "1999", lot_sqft: "4000", sqft: "1100" }]]).items).toHaveLength(0);
  });
  it("combines, then uses the combined evidence to settle an open question", () => {
    const files: Row[][] = [[{ list_price: "12" }, twin]];
    const open = run(files);
    const { key, members } = lookalikes(open)[0];
    const into = open.houses.find((h) => h.values.address === "77 Birch Rd")!.key;
    const s = run(files, [decision(key, { action: "merge", members, same: members, into })]);
    expect(s.houses).toHaveLength(1);
    expect(s.houses[0]).toMatchObject({ status: "ready", values: { address: "77 Birch Rd", list_price: 200000 } });
    expect(s.items).toHaveLength(0);
  });
  it("leaves the other addresses open when only some are combined", () => {
    const files: Row[][] = [[{}, twin, { address: "8 Pine Ct" }]];
    const { key, members } = lookalikes(run(files))[0];
    const s = run(files, [decision(key, { action: "merge", members, same: members.slice(0, 2), into: members[0] })]);
    expect(s.houses).toHaveLength(2);
    expect(lookalikes(s)[0].members).toEqual([members[0], members[2]]);
  });
  it("stays settled once kept separate, and reopens when a third address appears", () => {
    const { key, members } = lookalikes(run([[{}, twin]]))[0];
    const kept = decision(key, { action: "separate", members });
    expect(run([[{}, twin]], [kept]).items).toHaveLength(0);
    expect(lookalikes(run([[{}, twin, { address: "8 Pine Ct" }]], [kept]))).toHaveLength(1);
  });
});

describe("decisions", () => {
  const files: Row[][] = [[{ list_price: "12" }]];
  const key = fieldItems(run(files))[0].key;

  it("applies an answer and records who gave it", () => {
    const [house] = run(files, [decision(key, { action: "edit", value: 210000 })]).houses;
    expect(house).toMatchObject({ status: "ready", values: { list_price: 210000 } });
    expect(house.history.at(-1)).toMatchObject({ actor: "person", who: "Sam", from: "12", to: "$210,000" });
  });
  it("keeps a rejected house out of the export", () => {
    const s = run(files, [decision(key, { action: "reject" })]);
    expect(s.houses[0].status).toBe("rejected");
    expect(cleanCsv(s).trim().split("\n")).toHaveLength(1);
  });
  it("reopens when a new price arrives that disagrees with the old evidence", () => {
    const two: Row[][] = [[{ source: "LEGACY", list_price: "300000" }, { source: "county_records" }]];
    const answered = decision(fieldItems(run(two))[0].key, { action: "approve", value: 200000 });
    expect(run(two, [answered]).items).toHaveLength(0);
    expect(run([...two, [{ source: "Partner Feed", list_price: "250000" }]], [answered]).items).toHaveLength(1);
  });
  it("checks what people type", () => {
    const s = run(files);
    expect(checkDecision(s, key, { action: "edit", value: "$6,500,000" })).toMatchObject({ payload: { value: 6500000 } });
    for (const bad of [{ action: "edit", value: "cheap" }, { action: "edit", value: "-1" }, { action: "blank" }, { action: "approve" }, null]) {
      expect(checkDecision(s, key, bad)).toHaveProperty("error");
    }
    expect(checkDecision(s, "f-gone", { action: "reject" })).toMatchObject({ gone: true });
    const zip = run([[{ zip: "7523" }]]);
    expect(checkDecision(zip, zip.items[0].key, { action: "edit", value: "30361" })).toHaveProperty("error");
  });
});

describe("a second import", () => {
  it("replaces the same source's older price instead of calling it a conflict", () => {
    const s = run([[{}], [{ list_price: "150000" }]]);
    expect(s.houses[0]).toMatchObject({ status: "ready", values: { list_price: 150000 } });
  });
  it("never moves the first-listed date later, but does move it earlier", () => {
    const listed = (next: string) => run([[{ listed_date: "2026-05-01" }], [{ listed_date: next }]]).houses[0].values.listed_date;
    expect(listed("2026-06-01")).toBe("2026-05-01");
    expect(listed("2026-04-01")).toBe("2026-04-01");
  });
  it("can't replace a good price with an impossible one", () => {
    expect(run([[{}], [{ list_price: "12" }]]).houses[0].values.list_price).toBe(200000);
  });
  it("is previewed: what it adds, changes and would hold", () => {
    const before = run([[{}]]);
    const after = run([[{}], [{ status: "Pending" }, { address: "5 New Rd", year_built: "2001" }, { source: "LEGACY", list_price: "400000" }]]);
    const effect = compare(before, after);
    expect(effect.added).toBe(1);
    expect(effect.changes).toMatchObject([{ field: "Status", from: "Active", to: "Pending" }]);
    const cut = compare(before, run([[{}], [{ days_listed: "12", list_price: "190000" }]]));
    expect(cut.changes.map((c) => c.field)).toEqual(["List price", "Days listed"]);
    expect(effect.newlyHeld).toMatchObject([{ address: "10 Oak St" }]);
  });
});

it("scores a source on what arrived missing or impossible, not on style", () => {
  const s = run([[{ city: "DALLAS " }, { zip: "" }]]);
  expect(sourceQuality(s.rows, [{ id: 1, filename: "f", createdAt: "" }])[0].points[0]).toMatchObject({ rows: 2, sound: 1 });
});

it("stops an exported cell from running as a spreadsheet formula", () => {
  expect(auditCsv(run([[{ address: "=HYPERLINK(1) Oak St" }]]))).not.toMatch(/(^|,)"?=/m);
});

it("reports every problem with exactly one outcome", () => {
  const s = run([[{ zip: "" }, { zip: "7" }, { list_price: "12", address: "3 Elm Ct" }, { address: "" }]]);
  for (const c of countProblems(s.findings)) expect(c.fixed + c.gap + c.review + c.decided + c.rejected).toBe(c.found);
});

it("has no trouble with an empty database or a header-only import", () => {
  expect(run([])).toMatchObject({ houses: [], items: [] });
  expect(() => runCsv("address,city,state,price\n")).toThrow();
});
