import { cleanRow, inferDateOrders } from "./normalize";
import { applyMerges, findLookalikes, groupByAddress, mergeAliases, shortHash, validValues, type Group } from "./match";
import { FIELD_LABELS, MARKET_FIELDS, PROBLEMS, RULES } from "./rules";
import { show, showRaw } from "./format";
import {
  FIELDS, type Candidate, type CleanRow, type Decision, type Field, type FieldItem, type Finding,
  type HistoryEntry, type House, type ImportInfo, type LookalikeItem, type Outcome, type RawRow,
  type ReviewItem, type Snapshot, type Suggestion, type Value,
} from "./types";

/** A wrong value in one of these is worth stopping a house for. Elsewhere it becomes a known gap. */
const STOPS_THE_HOUSE: Field[] = ["list_price", "sqft", "zip"];
const IDENTITY: Field[] = ["address", "city", "state"];

interface Resolution {
  value: Value;
  outcome: Outcome;
  /** Where the value came from, in words. */
  how: string;
  item?: FieldItem;
  conflict?: boolean;
  decision?: Decision;
}

const unique = <T,>(xs: T[]) => [...new Set(xs)];
const importsOf = (rows: CleanRow[]) => unique(rows.map((r) => r.importId));

/** A row that already contains an impossible price or size is weaker evidence for everything else. */
const isShaky = (r: CleanRow) => r.cells.list_price.state === "invalid" || r.cells.sqft.state === "invalid";

/** Best evidence first: sound rows, then source rank for this kind of field, then newest. */
function rankRows(rows: CleanRow[], field: Field): CleanRow[] {
  const order = MARKET_FIELDS.includes(field) ? RULES.marketSources : RULES.factSources;
  const rank = (r: CleanRow) => (order.indexOf(r.source) + order.length + 1) % (order.length + 1);
  return [...rows].sort((a, b) =>
    Number(isShaky(a)) - Number(isShaky(b)) || rank(a) - rank(b) || b.importId - a.importId || a.rowNo - b.rowNo);
}

/**
 * A source's newer import replaces its own older value, but only if the newer value is usable.
 * Listing dates are the exception: the first one is the earliest ever seen, so none are dropped.
 */
function currentRows(rows: CleanRow[], field: Field): CleanRow[] {
  if (field === "listed_date") return rows;
  const newest = new Map<string, number>();
  for (const r of rows) {
    if (r.cells[field].value !== null) newest.set(r.source, Math.max(newest.get(r.source) ?? 0, r.importId));
  }
  return rows.filter((r) => r.source === "Unknown Source" || r.importId >= (newest.get(r.source) ?? 0));
}

function needsPerson(field: Field, values: Value[]): boolean {
  if (field === "zip") return true;
  const tolerance = field === "list_price" ? RULES.priceTolerance : field === "sqft" ? RULES.sqftTolerance : null;
  if (tolerance === null) return false;
  const nums = values as number[];
  return (Math.max(...nums) - Math.min(...nums)) / Math.min(...nums) > tolerance;
}

function suggestFromLookalikes(field: Field, group: Group, twins: Group[]): Suggestion | undefined {
  const votes = new Map<Value, number>();
  for (const twin of twins) for (const v of validValues(twin, field)) votes.set(v, (votes.get(v) ?? 0) + 1);
  const ranked = [...votes].sort((a, b) => b[1] - a[1]);
  if (!ranked.length || (ranked[1] && ranked[1][1] === ranked[0][1])) return undefined;
  const [value, count] = ranked[0];
  const listings = count === 1 ? "1 look-alike listing says" : `${count} look-alike listings say`;
  if (field !== "zip") return { value, why: `${listings} ${show(field, value)}.` };
  // A ZIP belongs to the address, so a look-alike only counts if it completes the digits we did receive.
  const partial = group.rows.map((r) => r.cells.zip.raw.trim()).find((z) => /^\d{3,4}$/.test(z));
  return partial && String(value).startsWith(partial)
    ? { value, why: `${listings} ${value}, which starts with the ${partial} we received.` }
    : undefined;
}

function resolveField(
  group: Group, field: Field, twins: Group[], decisionFor: (key: string) => Decision | undefined,
): Resolution {
  const rows = rankRows(currentRows(group.rows, field), field);
  const valid = rows.filter((r) => r.cells[field].value !== null);
  const values = unique(valid.map((r) => r.cells[field].value));
  const from = (r: CleanRow) => `${r.source} (${r.recordId})`;

  if (field === "listed_date" && values.length) {
    return { value: [...values].sort()[0], outcome: "fixed", how: "Earliest date on any record.", conflict: values.length > 1 };
  }
  if (values.length === 1) return { value: values[0], outcome: "fixed", how: `Taken from ${from(valid[0])}.` };

  const conflict = values.length > 1;
  const broken = rows.some((r) => r.cells[field].state === "invalid");
  const ask = conflict
    ? needsPerson(field, values)
    : STOPS_THE_HOUSE.includes(field) && (broken || field === "list_price");

  if (!ask) {
    if (!conflict) return { value: null, outcome: "gap", how: "No record has a usable value, so it is exported as a known gap." };
    const top = valid[0];
    const reason = valid.some((r) => isShaky(r) !== isShaky(top))
      ? "whose row has no impossible values" : `the highest-ranked source for this field`;
    return { value: values[0], outcome: "fixed", conflict, how: `Taken from ${from(top)}, ${reason}.` };
  }

  // The key covers the evidence. New evidence makes a new key, which reopens the question.
  const evidence = unique(rows.map((r) => `${r.cells[field].value ?? "bad"}:${r.cells[field].value ?? r.cells[field].raw}`)).sort();
  const key = `f-${shortHash([group.key, field, ...evidence].join("|"))}`;
  const decision = decisionFor(key);
  if (decision) {
    const p = decision.payload;
    const value = p.action === "approve" || p.action === "edit" ? p.value : null;
    return { value, outcome: "decided", how: `Decided by ${decision.reviewer}.`, conflict, decision };
  }

  const label = FIELD_LABELS[field];
  const candidates: Candidate[] = rows.map((r) => ({
    value: r.cells[field].value, raw: r.cells[field].raw, valid: r.cells[field].value !== null,
    source: r.source, recordId: r.recordId, importId: r.importId, rowNo: r.rowNo,
  }));
  let suggestion: Suggestion | undefined;
  let why: string;
  if (conflict) {
    const top = valid[0];
    const agree = valid.filter((r) => r.cells[field].value === values[0]).length;
    const shaky = valid.filter((r) => isShaky(r) && r.cells[field].value !== values[0]);
    why = field === "zip"
      ? "Records for this house carry different ZIPs."
      : `Records disagree by more than ${100 * (field === "sqft" ? RULES.sqftTolerance : RULES.priceTolerance)}%.`;
    suggestion = {
      value: values[0],
      why: `Given by ${agree} of ${valid.length} records, including ${top.source}.` +
        (shaky.length && !isShaky(top) ? ` The ${shaky[0].source} row also carries an impossible value, so it counts for less.` : ""),
    };
  } else {
    const bad = rows.find((r) => r.cells[field].state === "invalid");
    why = bad
      ? `Arrived as "${showRaw(bad.cells[field].raw)}". ${bad.cells[field].reason} No other record of this address has a usable value.`
      : "No record of this house has a price.";
    suggestion = suggestFromLookalikes(field, group, twins);
  }
  return {
    value: null, outcome: "review", how: "Waiting for a person.", conflict,
    item: {
      kind: "field", key, houseKey: group.key, field, candidates, suggestion, why,
      title: conflict ? `${label}: which one is right?` : `${label} can't be right`,
      importIds: importsOf(rows),
    },
  };
}

function rowFindings(row: CleanRow, key: string, resolved: Record<Field, Resolution>): Finding[] {
  const base = { importIds: [row.importId], rowNo: row.rowNo, recordId: row.recordId, houseKey: key };
  return FIELDS.flatMap((field): Finding[] => {
    const cell = row.cells[field];
    if (!cell.problem) return [];
    const common = { ...base, type: cell.problem, field, from: showRaw(cell.raw) };
    if (cell.state === "fixed") {
      return [{ ...common, outcome: "fixed", to: show(field, cell.value), reason: cell.reason! }];
    }
    const r = resolved[field];
    return [{
      ...common, outcome: r.outcome, to: r.value === null ? undefined : show(field, r.value),
      reason: `${cell.reason} ${r.how}`,
    }];
  });
}

function buildHistory(
  group: Group, resolved: Record<Field, Resolution>, findings: Finding[], decisions: Decision[],
  imports: Map<number, ImportInfo>, survivingAddress: string,
): HistoryEntry[] {
  const at = (id: number) => imports.get(id)!.createdAt;
  const latest = at(Math.max(...importsOf(group.rows)));
  const entries: HistoryEntry[] = [];
  for (const row of group.rows) {
    const own = findings.filter((f) => f.importIds[0] === row.importId && f.rowNo === row.rowNo);
    entries.push({
      actor: "file", who: row.source, at: at(row.importId),
      text: `Arrived as ${row.recordId}, line ${row.rowNo + 1} of ${imports.get(row.importId)!.filename}` +
        (row.cells.address.value === survivingAddress ? "" : `, listed as ${row.cells.address.value}`),
    });
    for (const f of own) {
      if (f.outcome !== "fixed") continue;
      entries.push({ actor: "system", who: PROBLEMS[f.type].label, at: at(row.importId), field: f.field, from: f.from, to: f.to, text: f.reason });
    }
  }
  if (group.rows.length > 1) {
    entries.push({ actor: "system", who: "Matching", at: latest, text: `${group.rows.length} rows combined into one house.` });
  }
  for (const field of FIELDS) {
    const r = resolved[field];
    if (r.conflict && r.outcome === "fixed") {
      const seen = unique(currentRows(group.rows, field).map((row) => row.cells[field].value).filter((v) => v !== null));
      entries.push({
        actor: "system", who: "Sources disagree", at: latest, field,
        from: seen.map((v) => show(field, v)).join(" / "), to: show(field, r.value), text: r.how,
      });
    }
    if (r.outcome === "gap") entries.push({ actor: "system", who: "Known gap", at: latest, field, text: r.how });
  }
  for (const d of decisions) {
    const p = d.payload;
    const field = FIELDS.find((f) => resolved[f].decision === d);
    const text = {
      approve: "Approved the suggested value.", edit: "Entered a value.", blank: "Left it blank on purpose.",
      reject: "Rejected this house. It is kept out of clean data.",
      separate: "Confirmed this is a separate house from its look-alikes.",
      merge: "Confirmed which look-alike addresses are one house.",
    }[p.action];
    const before = field && unique(group.rows.map((r) => showRaw(r.cells[field].raw))).join(" / ");
    entries.push({
      actor: "person", who: d.reviewer, at: d.createdAt, field, from: before,
      to: "value" in p ? show(field, p.value) : undefined, text: d.note ? `${text} "${d.note}"` : text,
    });
  }
  return entries;
}

/**
 * The whole product in one pure function: raw rows plus human decisions in,
 * clean houses out. Nothing derived is stored, so rolling back an import or
 * undoing a decision is just running this again without it.
 */
export function derive(rawRows: RawRow[], imports: ImportInfo[], decisions: Decision[]): Snapshot {
  const importById = new Map(imports.map((i) => [i.id, i]));
  const rows = imports.flatMap((info) => {
    const own = rawRows.filter((r) => r.importId === info.id);
    const orders = inferDateOrders(own.map((r) => r.data.listed_date ?? ""));
    return own.map((r) => cleanRow(r, orders, info.createdAt.slice(0, 10)));
  });

  const addressGroups = groupByAddress(rows);
  const addressOf = (key: string) => String(addressGroups.get(key)!.rows[0].cells.address.value);
  const resolveKey = mergeAliases(decisions);
  const groups = applyMerges(addressGroups, resolveKey);
  const findings: Finding[] = [];
  const items: ReviewItem[] = [];

  // Look-alikes first: they supply suggestions for the field questions below.
  // Only "keep separate" closes a group. Combining some addresses leaves the rest open,
  // because it says nothing about them.
  const settled = decisions.flatMap((d) =>
    d.payload.action === "separate" || d.payload.action === "merge"
      ? [{ decision: d, members: new Set(d.payload.members.map(resolveKey)) }] : []);
  const clusterOf = new Map<string, LookalikeItem>();
  for (const members of findLookalikes(groups)) {
    if (settled.some((s) => s.decision.payload.action === "separate" && members.every((m) => s.members.has(m)))) continue;
    const memberRows = members.flatMap((m) => groups.get(m)!.rows);
    const { year_built: year, lot_sqft: lot } = memberRows[0].cells;
    const item: LookalikeItem = {
      kind: "lookalike", key: `l-${shortHash(members.join("|"))}`, members,
      importIds: importsOf(memberRows),
      why: `Built ${show("year_built", year.value)} on a ${show("lot_sqft", lot.value)} sq ft lot, with the same size, value or rent. Unrelated houses rarely match on all of these.`,
    };
    items.push(item);
    members.forEach((m) => clusterOf.set(m, item));
    findings.push({
      type: "lookalike", outcome: "review", importIds: item.importIds,
      from: members.map(addressOf).join(" / "), reason: item.why,
    });
  }
  for (const { decision } of settled) {
    const p = decision.payload as { action: string; members: string[]; same?: string[]; into?: string };
    const present = p.members.filter((m) => addressGroups.has(m));
    if (present.length < 2) continue;
    findings.push({
      type: "lookalike", outcome: "decided", importIds: importsOf(present.flatMap((m) => addressGroups.get(m)!.rows)),
      from: present.map(addressOf).join(" / "), reason: `${decision.title} Decided by ${decision.reviewer}.`,
    });
  }

  const byKey = new Map(decisions.map((d) => [d.itemKey, d]));
  const houses: House[] = [];
  for (const group of groups.values()) {
    const survivor = addressGroups.get(group.key)!.rows[0];
    const cluster = clusterOf.get(group.key);
    const twins = (cluster?.members ?? []).filter((m) => m !== group.key).map((m) => groups.get(m)!);
    const resolved = Object.fromEntries(FIELDS.map((field) => [
      field,
      IDENTITY.includes(field)
        ? { value: survivor.cells[field].value, outcome: "fixed", how: "" }
        : resolveField(group, field, twins, (key) => byKey.get(key)),
    ])) as Record<Field, Resolution>;

    const own = group.rows.flatMap((r) => rowFindings(r, group.key, resolved));
    const conflicts = FIELDS.filter((f) => resolved[f].conflict).map((field): Finding => ({
      type: field === "listed_date" ? "date_disagreement" : "source_conflict",
      outcome: resolved[field].outcome, field, houseKey: group.key, importIds: importsOf(group.rows),
      from: unique(currentRows(group.rows, field).map((r) => r.cells[field].value).filter((v) => v !== null))
        .map((v) => show(field, v)).join(" / "),
      to: resolved[field].value === null ? undefined : show(field, resolved[field].value),
      reason: resolved[field].how,
    }));
    const repeats = group.rows.slice(1).map((r): Finding => ({
      type: "duplicate_row", outcome: "fixed", houseKey: group.key, importIds: [r.importId],
      rowNo: r.rowNo, recordId: r.recordId, reason: `Same house as ${group.rows[0].recordId}.`,
    }));
    findings.push(...own, ...conflicts, ...repeats);

    const open = FIELDS.flatMap((f) => resolved[f].item ?? []);
    items.push(...open);
    const used = [
      ...FIELDS.flatMap((f) => resolved[f].decision ?? []),
      ...settled.filter((s) => s.members.has(group.key)).map((s) => s.decision),
    ];
    const rejected = used.some((d) => d.payload.action === "reject");
    houses.push({
      key: group.key,
      values: Object.fromEntries(FIELDS.map((f) => [f, resolved[f].value])) as Record<Field, Value>,
      status: rejected ? "rejected" : open.length ? "held" : "ready",
      gaps: FIELDS.filter((f) => resolved[f].value === null && resolved[f].outcome !== "review"),
      openItems: open.map((i) => i.key),
      lookalikeKey: cluster?.key,
      rows: group.rows,
      sources: unique(group.rows.map((r) => r.source)),
      history: buildHistory(group, resolved, own, used, importById, String(survivor.cells.address.value)),
    });
  }

  for (const row of rows) {
    if (!row.rejected) continue;
    const label = { rowNo: row.rowNo, recordId: row.recordId, importIds: [row.importId] };
    findings.push({ ...label, type: "row_rejected", outcome: "rejected", from: showRaw(row.cells.address.raw), reason: row.rejected });
  }

  const addressesById = new Map<string, Set<string>>();
  for (const group of addressGroups.values()) {
    for (const r of group.rows) {
      if (r.sourceId) addressesById.set(r.sourceId, (addressesById.get(r.sourceId) ?? new Set()).add(group.key));
    }
  }
  for (const [id, keys] of addressesById) {
    if (keys.size < 2) continue;
    findings.push({
      type: "id_reused", outcome: "fixed", field: "id", from: id,
      importIds: importsOf([...keys].flatMap((k) => addressGroups.get(k)!.rows.filter((r) => r.sourceId === id))),
      reason: `${id} is on ${keys.size} different addresses, so it was not used for matching.`,
    });
  }

  houses.sort((a, b) => String(a.values.address).localeCompare(String(b.values.address), "en", { numeric: true }));
  return { houses, items: sortItems(items), findings, rows };
}

/** Questions that block a house come first, then the biggest look-alike groups. */
function sortItems(items: ReviewItem[]): ReviewItem[] {
  const weight = (i: ReviewItem) =>
    i.kind === "lookalike" ? 100 - Math.min(i.members.length, 50) : STOPS_THE_HOUSE.indexOf(i.field) * 10 + (i.suggestion ? 0 : 1);
  return [...items].sort((a, b) => weight(a) - weight(b) || a.key.localeCompare(b.key));
}
