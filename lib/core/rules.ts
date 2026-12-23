import type { Field, ProblemType } from "./types";

/**
 * Every threshold and precedence order in one place. The Rules page renders
 * this object, so what the screen says and what the code does cannot drift.
 */
export const RULES = {
  price: { min: 10_000, max: 5_000_000 },
  sqft: { min: 300, max: 15_000 },
  /** Two sources may differ by this much before a person has to choose. */
  priceTolerance: 0.03,
  sqftTolerance: 0.05,
  /** Facts about the building: the county measured it. */
  factSources: ["County Records", "Partner Feed", "Agent Spreadsheet", "Legacy System", "Manual Entry"],
  /** Facts about the listing: whoever is closest to the market knows first. */
  marketSources: ["Partner Feed", "Agent Spreadsheet", "Manual Entry", "County Records", "Legacy System"],
};

export const MARKET_FIELDS: Field[] = [
  "list_price", "arv_estimate", "repair_estimate", "rent_estimate_monthly", "days_listed", "status",
];

export const CITIES: Record<string, string> = {
  "Fort Worth": "TX", Dallas: "TX", Houston: "TX", Atlanta: "GA",
  "Kansas City": "MO", Memphis: "TN", Indianapolis: "IN",
};

export const PROPERTY_TYPES = ["Single Family", "Duplex", "Townhouse"];
export const STATUSES = ["New", "Active", "Pending"];

export const SOURCE_NAMES: Record<string, string> = {
  "county records": "County Records", county: "County Records",
  "partner feed": "Partner Feed", partner: "Partner Feed",
  "agent spreadsheet": "Agent Spreadsheet", "agent listing": "Agent Spreadsheet", agent: "Agent Spreadsheet",
  legacy: "Legacy System", "legacy system": "Legacy System",
  "manual entry": "Manual Entry", manual: "Manual Entry",
};

export const STREET_SUFFIXES: Record<string, string> = {
  street: "St", str: "St", st: "St", avenue: "Ave", av: "Ave", ave: "Ave",
  boulevard: "Blvd", blvd: "Blvd", lane: "Ln", ln: "Ln", drive: "Dr", dr: "Dr",
  court: "Ct", ct: "Ct", road: "Rd", rd: "Rd", place: "Pl", pl: "Pl",
  circle: "Cir", cir: "Cir", terrace: "Ter", ter: "Ter", parkway: "Pkwy", pkwy: "Pkwy",
};

/** First three ZIP digits by state, as inclusive ranges. */
export const ZIP_RANGES: Record<string, [number, number][]> = {
  AL: [[350, 369]], AK: [[995, 999]], AZ: [[850, 865]], AR: [[716, 729]], CA: [[900, 961]],
  CO: [[800, 816]], CT: [[60, 69]], DE: [[197, 199]], DC: [[200, 205]], FL: [[320, 349]],
  GA: [[300, 319], [398, 399]], HI: [[967, 968]], ID: [[832, 838]], IL: [[600, 629]],
  IN: [[460, 479]], IA: [[500, 528]], KS: [[660, 679]], KY: [[400, 427]], LA: [[700, 714]],
  ME: [[39, 49]], MD: [[206, 219]], MA: [[10, 27], [55, 55]], MI: [[480, 499]], MN: [[550, 567]],
  MS: [[386, 397]], MO: [[630, 658]], MT: [[590, 599]], NE: [[680, 693]], NV: [[889, 898]],
  NH: [[30, 38]], NJ: [[70, 89]], NM: [[870, 884]], NY: [[5, 5], [63, 63], [100, 149]],
  NC: [[270, 289]], ND: [[580, 588]], OH: [[430, 459]], OK: [[730, 749]], OR: [[970, 979]],
  PA: [[150, 196]], RI: [[28, 29]], SC: [[290, 299]], SD: [[570, 577]], TN: [[370, 385]],
  TX: [[750, 799], [885, 885]], UT: [[840, 847]], VT: [[50, 59]], VA: [[201, 201], [220, 246]],
  WA: [[980, 994]], WV: [[247, 268]], WI: [[530, 549]], WY: [[820, 831]],
};

export const FIELD_LABELS: Record<Field, string> = {
  address: "Address", city: "City", state: "State", zip: "ZIP", property_type: "Type",
  beds: "Beds", baths: "Baths", sqft: "Square feet", year_built: "Year built",
  lot_sqft: "Lot (sq ft)", list_price: "List price", arv_estimate: "Value after repair (est.)",
  repair_estimate: "Repairs (est.)", rent_estimate_monthly: "Monthly rent (est.)",
  days_listed: "Days listed", status: "Status", listed_date: "First listed",
};

/**
 * `style` problems are cosmetic: repairing them can't lose information.
 * `substance` problems mean the file arrived with something missing or untrue.
 * `matching` problems only exist when records are compared with each other.
 */
export const PROBLEMS: Record<ProblemType, { label: string; group: "style" | "substance" | "matching"; does: string }> = {
  text_style: { label: "Casing or stray spaces", group: "style", does: "Trimmed and put in standard capitals." },
  source_label: { label: "Source name style", group: "style", does: "Mapped to one name per source." },
  address_suffix: { label: "Street suffix spelled out", group: "style", does: "Shortened to the postal form (Street to St)." },
  city_spelling: { label: "City misspelled", group: "style", does: "Corrected when it is within two letters of a known city in the same state." },
  number_format: { label: "Number written as text", group: "style", does: "Dollar signs, commas and units removed." },
  date_format: { label: "Date format", group: "style", does: "Rewritten as year-month-day. Day-first or month-first is read from the file's own unambiguous dates." },
  zip_plus4: { label: "ZIP+4 shortened", group: "style", does: "Kept the five-digit ZIP." },
  zip_missing: { label: "ZIP missing", group: "substance", does: "Copied from another record of the same address, otherwise exported as a known gap." },
  zip_invalid: { label: "ZIP wrong", group: "substance", does: "Replaced from another record of the same address, otherwise sent to review." },
  beds_missing: { label: "Beds missing", group: "substance", does: "Copied from another record of the same address, otherwise a known gap." },
  baths_missing: { label: "Baths missing", group: "substance", does: "Copied from another record of the same address, otherwise a known gap." },
  sqft_missing: { label: "Square feet missing", group: "substance", does: "Copied from another record of the same address, otherwise a known gap." },
  sqft_implausible: { label: "Square feet not believable", group: "substance", does: "Ignored if another record of the same address has a believable figure, otherwise sent to review." },
  price_missing: { label: "Price missing", group: "substance", does: "Copied from another record of the same address, otherwise sent to review." },
  price_implausible: { label: "Price not believable", group: "substance", does: "Ignored if another record of the same address has a believable price, otherwise sent to review." },
  date_invalid: { label: "Date impossible or in the future", group: "substance", does: "Ignored. Another record's date is used, otherwise a known gap." },
  other_missing: { label: "Other value missing", group: "substance", does: "Copied from another record of the same address, otherwise a known gap." },
  other_invalid: { label: "Other value unusable", group: "substance", does: "Ignored. Another record's value is used, otherwise a known gap." },
  duplicate_row: { label: "Same house, another row", group: "matching", does: "Rows with the same address, city and state become one house." },
  source_conflict: { label: "Sources disagree", group: "matching", does: `Small differences go to the higher-ranked source. Price gaps over ${100 * RULES.priceTolerance}%, square-foot gaps over ${100 * RULES.sqftTolerance}% and any ZIP clash go to review.` },
  date_disagreement: { label: "Listing dates differ", group: "matching", does: "The earliest date is kept as the first-listed date." },
  id_reused: { label: "ID used for several houses", group: "matching", does: "File IDs are never used for matching. Each house gets its own key from its address." },
  lookalike: { label: "Different address, same building facts", group: "matching", does: "Never merged automatically. A person decides whether it is one house." },
  row_rejected: { label: "Row unusable", group: "substance", does: "Set aside with the reason. Never reaches clean data." },
};
