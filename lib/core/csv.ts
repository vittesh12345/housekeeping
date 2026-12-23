import Papa from "papaparse";
import { FIELDS } from "./types";

/** Other spellings of our columns that feeds are likely to use. */
const HEADER_ALIASES: Record<string, string> = {
  street: "address", street_address: "address", property_address: "address",
  town: "city", st: "state", zip_code: "zip", zipcode: "zip", postal_code: "zip",
  type: "property_type", bedrooms: "beds", bed: "beds", bathrooms: "baths", bath: "baths",
  square_feet: "sqft", square_footage: "sqft", sq_ft: "sqft", living_area: "sqft",
  year: "year_built", lot: "lot_sqft", lot_size: "lot_sqft",
  price: "list_price", asking_price: "list_price", arv: "arv_estimate", repairs: "repair_estimate",
  rent: "rent_estimate_monthly", rent_estimate: "rent_estimate_monthly", dom: "days_listed",
  days_on_market: "days_listed", list_date: "listed_date", date_listed: "listed_date",
};

const REQUIRED = ["address", "city", "state", "list_price"];
export const MAX_ROWS = 20_000;

/** Holds a structural complaint about a row, so it can be set aside with a reason. */
export const ROW_ERROR = "_error";

export class ImportError extends Error {}

function columnName(header: string): string {
  const name = header.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  return HEADER_ALIASES[name] ?? name;
}

export function parseFile(text: string): Record<string, string>[] {
  const { data } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: "greedy" });
  const [header, ...lines] = data;
  if (!header) throw new ImportError("This file is empty.");

  const columns = header.map(columnName);
  const missing = REQUIRED.filter((c) => !columns.includes(c));
  if (missing.length) {
    throw new ImportError(
      `This file has no ${missing.join(", ")} column. It needs at least ${REQUIRED.join(", ")}. Nothing was imported.`,
    );
  }
  const repeated = FIELDS.find((f) => columns.indexOf(f) !== columns.lastIndexOf(f));
  if (repeated) throw new ImportError(`Two columns both mean ${repeated}. Remove one and import again.`);
  if (!lines.length) throw new ImportError("This file has a header but no rows.");
  if (lines.length > MAX_ROWS) {
    throw new ImportError(`This file has ${lines.length} rows. The limit is ${MAX_ROWS}; split it and import each part.`);
  }

  return lines.map((cells) => {
    const row: Record<string, string> = {};
    columns.forEach((c, i) => { row[c] = cells[i] ?? ""; });
    if (cells.length !== columns.length) {
      row[ROW_ERROR] = `Row has ${cells.length} columns, the header has ${columns.length}, so its values can't be lined up.`;
    }
    return row;
  });
}
