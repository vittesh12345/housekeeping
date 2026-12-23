import { describe, expect, it } from "vitest";
import { ImportError, parseFile } from "@/lib/core/csv";
import { cleanAddress, cleanCity, cleanDate, cleanNumber, cleanSource, cleanZip, inferDateOrders } from "@/lib/core/normalize";

const none = inferDateOrders([]);

describe("addresses", () => {
  it.each([
    ["8302 ASH AVE", "8302 Ash Ave"], ["696 Poplar Lane", "696 Poplar Ln"], [" 10  oak  street. ", "10 Oak St"],
    ["12 5TH ST", "12 5th St"], ["10 Oak Street Unit 4", "10 Oak St Unit 4"],
  ])("%s becomes %s", (raw, clean) => expect(cleanAddress(raw).value).toBe(clean));

  it("doesn't treat a street called Court as a suffix twice", () => {
    expect(cleanAddress("5 Court Street").value).toBe("5 Court St");
  });
});

describe("cities", () => {
  it.each([["ATLANTA", "GA", "Atlanta"], ["Houston ", "TX", "Houston"], ["Kansas Cty", "MO", "Kansas City"], ["Ft Worth", "TX", "Fort Worth"], ["Ft. Worth", "TX", "Fort Worth"]])(
    "%s, %s becomes %s", (raw, state, clean) => expect(cleanCity(raw, state).value).toBe(clean));

  it("keeps a real city it hasn't seen before", () => {
    expect(cleanCity("Austin", "TX")).toMatchObject({ value: "Austin", state: "ok" });
  });
  it("won't correct a spelling to a city in another state", () => {
    expect(cleanCity("Kansas Cty", "TX").value).toBe("Kansas Cty");
  });
});

describe("ZIPs", () => {
  it("shortens ZIP+4", () => expect(cleanZip("75236-9363", "TX")).toMatchObject({ value: "75236", problem: "zip_plus4" }));
  it("treats missing and wrong as different problems", () => {
    expect(cleanZip("", "TX").problem).toBe("zip_missing");
    expect(cleanZip("7523", "TX").problem).toBe("zip_invalid");
  });
  it("rejects a real ZIP from the wrong state", () => expect(cleanZip("30361", "TX").state).toBe("invalid"));
  it("restores a lost leading zero only where ZIPs start with zero", () => {
    expect(cleanZip("2139", "MA").value).toBe("02139");
    expect(cleanZip("6414", "MO").value).toBeNull();
  });
});

describe("numbers", () => {
  it.each([["$144,000.0", 144000], ["156000.0", 156000]])("reads %s", (raw, n) => expect(cleanNumber(raw, "list_price").value).toBe(n));
  it("reads units", () => expect(cleanNumber("2,630 sqft", "sqft").value).toBe(2630));
  it.each(["12", "1200", "9999999", "-5", "call agent"])("refuses %s as a price", (raw) =>
    expect(cleanNumber(raw, "list_price")).toMatchObject({ value: null, state: "invalid", raw }));
  it.each([["10000", true], ["9999", false], ["5000000", true], ["5000001", false]])("price limit: %s", (raw, fine) =>
    expect(cleanNumber(raw, "list_price").value !== null).toBe(fine));
});

describe("dates", () => {
  it("uses the file's clear dates to read its ambiguous ones", () => {
    const orders = inferDateOrders(["17-11-2026", "02-04-2026", "5/25/2026"]);
    expect(cleanDate("02-04-2026", orders, "2026-12-23").value).toBe("2026-04-02");
    expect(cleanDate("2/4/2026", orders, "2026-12-23").value).toBe("2026-02-04");
  });
  it("won't guess when the file gives mixed evidence or none", () => {
    expect(cleanDate("02-04-2026", inferDateOrders(["17-11-2026", "11-17-2026"]), "2026-12-23").value).toBeNull();
    expect(cleanDate("02-04-2026", none, "2026-12-23").value).toBeNull();
    expect(cleanDate("04-04-2026", none, "2026-12-23").value).toBe("2026-04-04");
  });
  it("refuses impossible and future days", () => {
    expect(cleanDate("2026-02-30", none, "2026-12-23").value).toBeNull();
    expect(cleanDate("2026-12-24", none, "2026-12-23").value).toBeNull();
    expect(cleanDate("2026-12-23", none, "2026-12-23").value).toBe("2026-12-23");
  });
});

it("gives each source one name", () => {
  expect(["LEGACY", "county_records", "agent spreadsheet", "", "zillow feed"].map(cleanSource))
    .toEqual(["Legacy System", "County Records", "Agent Spreadsheet", "Unknown Source", "Zillow Feed"]);
});

describe("files", () => {
  it("accepts other column names, a byte-order mark and quoted commas", () => {
    const [row] = parseFile('\uFEFFStreet Address,Town,State,Zip Code,Price\n"10 Oak St, Unit 2",Dallas,TX,75236,"$200,000"\n');
    expect(row).toMatchObject({ address: "10 Oak St, Unit 2", city: "Dallas", zip: "75236", list_price: "$200,000" });
  });
  it.each([["", /empty/], ["a,b\n1,2\n", /no address, city, state, list_price/], ["address,city,state,price\n", /no rows/],
    ["address,city,state,price,list_price\n1,2,3,4,5\n", /both mean list_price/]])("explains why it refuses a file", (text, why) => {
    expect(() => parseFile(text)).toThrow(ImportError);
    expect(() => parseFile(text)).toThrow(why);
  });
});
