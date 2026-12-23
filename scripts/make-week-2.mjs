// Makes public/sample-week-2.csv: a later delivery of the same 30 houses from three
// sources, so the change preview and the week-to-week trend have something true to show.
// No randomness, so running it again gives the same file.
import fs from "node:fs";
import Papa from "papaparse";

const read = (f) => Papa.parse(fs.readFileSync(f, "utf8"), { header: true, skipEmptyLines: true }).data;
const houses = read("tests/fixtures/properties.csv");
const columns = Object.keys(read("tests/fixtures/messy-properties.csv")[0]);
const rows = [];
const add = (house, source, change = {}) => rows.push({
  ...house, list_price: Number(house.list_price), repair_estimate: Number(house.repair_estimate),
  rent_estimate_monthly: Number(house.rent_estimate_monthly), days_listed: Number(house.days_listed) + 7,
  source, listed_date: "2026-06-01", ...change, record_id: `W${String(rows.length + 1).padStart(4, "0")}`,
});

houses.forEach((h, i) => {
  // Partner Feed improved: complete rows, three price cuts, some sales moving to Pending.
  const price = Number(h.list_price);
  add(h, "Partner Feed", {
    list_price: i % 10 === 3 ? Math.round((price * 0.95) / 1000) * 1000 : price,
    status: i % 7 === 0 ? "Pending" : h.status,
  });
  // Legacy got worse: most rows lose something.
  if (i % 2 === 0) add(h, "LEGACY", { zip: i % 4 === 0 ? "" : h.zip.slice(0, 4), beds: i % 6 === 0 ? "" : h.beds, sqft: i % 10 === 0 ? 45000 : h.sqft });
});
add(houses[0], "county_records", {
  id: "P200", address: "4410 Larkspur Way", city: "Austin", zip: "78704", year_built: 1998, lot_sqft: 7300, sqft: 1640,
  list_price: 389000, arv_estimate: 452000, repair_estimate: 24000, rent_estimate_monthly: 2650, days_listed: 3, status: "New",
});
add(houses[1], "manual entry", { address: "", list_price: 150000 });
fs.writeFileSync("public/sample-week-2.csv", Papa.unparse({ fields: columns, data: rows }) + "\n");
console.log(`${rows.length} rows`);
