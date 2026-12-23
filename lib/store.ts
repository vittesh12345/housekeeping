import { createHash } from "node:crypto";
import { database } from "./db";
import { ImportError, parseFile } from "./core/csv";
import { derive } from "./core/derive";
import { checkDecision } from "./core/decide";
import type { Decision, ImportInfo, RawRow, Snapshot } from "./core/types";

export type ImportStatus = "waiting" | "accepted" | "discarded" | "rolled_back";
export interface ImportRecord extends ImportInfo {
  status: ImportStatus;
  rowCount: number;
}

/** A problem the person can act on. Routes turn it into a readable message. */
export class UserError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

const iso = (d: unknown) => new Date(d as string).toISOString();
const isDuplicateKey = (e: unknown) => (e as { code?: string }).code === "23505";

export async function listImports(): Promise<ImportRecord[]> {
  const db = await database();
  const rows = await db.query(
    `select i.*, (select count(*)::int from raw_rows r where r.import_id = i.id) as row_count
     from imports i order by i.id`);
  return rows.map((r) => ({
    id: r.id as number, filename: r.filename as string, status: r.status as ImportStatus,
    rowCount: r.row_count as number, createdAt: iso(r.created_at),
  }));
}

export async function listDecisions(): Promise<Decision[]> {
  const db = await database();
  const rows = await db.query("select * from decisions where undone_at is null order by id");
  return rows.map((r) => ({
    id: r.id as number, itemKey: r.item_key as string, title: r.title as string,
    payload: r.payload as Decision["payload"], reviewer: r.reviewer as string, note: r.note as string,
    createdAt: iso(r.created_at),
  }));
}

/** Clean data as it stands, or as it would stand if `withWaiting` were accepted. */
export async function loadSnapshot(withWaiting?: number): Promise<Snapshot> {
  const imports = (await listImports()).filter((i) => i.status === "accepted" || i.id === withWaiting);
  const db = await database();
  const rows = await db.query("select import_id, row_no, data from raw_rows where import_id = any($1::int[]) order by import_id, row_no",
    [imports.map((i) => i.id)]);
  const raw = rows.map((r): RawRow => ({
    importId: r.import_id as number, rowNo: r.row_no as number, data: r.data as Record<string, string>,
  }));
  return derive(raw, imports, await listDecisions());
}

/** Stores the file untouched and leaves it waiting. Clean data doesn't change until someone accepts it. */
export async function createImport(filename: string, text: string): Promise<number> {
  let rows: Record<string, string>[];
  try {
    rows = parseFile(text);
  } catch (e) {
    throw e instanceof ImportError ? new UserError(e.message) : e;
  }
  const db = await database();
  const sha = createHash("sha256").update(text).digest("hex");
  try {
    // One statement, so a failure can't leave an import with half its rows.
    const [{ id }] = await db.query<{ id: number }>(
      `with i as (insert into imports (filename, sha256, status) values ($1, $2, 'waiting') returning id),
            r as (insert into raw_rows (import_id, row_no, data)
                  select i.id, t.n, t.data from i, jsonb_array_elements($3::jsonb) with ordinality as t(data, n))
       select id from i`,
      [filename.slice(0, 200), sha, JSON.stringify(rows)]);
    return id;
  } catch (e) {
    if (isDuplicateKey(e)) throw new UserError("This exact file is already imported, so nothing was added.", 409);
    throw e;
  }
}

const TRANSITIONS: Record<string, { from: ImportStatus[]; to: ImportStatus }> = {
  accept: { from: ["waiting", "rolled_back"], to: "accepted" },
  discard: { from: ["waiting"], to: "discarded" },
  rollback: { from: ["accepted"], to: "rolled_back" },
};

export async function moveImport(id: number, action: string): Promise<void> {
  const step = TRANSITIONS[action];
  if (!step) throw new UserError("Unknown action.");
  const db = await database();
  try {
    const done = await db.query("update imports set status = $1 where id = $2 and status = any($3::text[]) returning id",
      [step.to, id, step.from]);
    if (!done.length) throw new UserError("This import has already moved on. Reload to see where it stands.", 409);
  } catch (e) {
    if (isDuplicateKey(e)) throw new UserError("Another copy of this file is already in use.", 409);
    throw e;
  }
}

export async function decide(itemKey: string, payload: unknown, reviewer: string, note: string): Promise<void> {
  const name = reviewer.trim().slice(0, 60);
  if (!name) throw new UserError("Add your name first, so the record shows who decided.");
  const snapshot = await loadSnapshot();
  const checked = checkDecision(snapshot, itemKey, payload);
  if ("error" in checked) throw new UserError(checked.error, checked.gone ? 409 : 400);
  const db = await database();
  try {
    await db.query("insert into decisions (item_key, title, payload, reviewer, note) values ($1, $2, $3::jsonb, $4, $5)",
      [itemKey, checked.title, JSON.stringify(checked.payload), name, note.trim().slice(0, 500)]);
  } catch (e) {
    if (isDuplicateKey(e)) throw new UserError("Someone else just decided this one. Reload to see their answer.", 409);
    throw e;
  }
}

/** Decisions are never deleted. Undoing one keeps the row and reopens the question. */
export async function undoDecision(id: number): Promise<void> {
  const db = await database();
  const done = await db.query("update decisions set undone_at = now() where id = $1 and undone_at is null returning id", [id]);
  if (!done.length) throw new UserError("This decision was already undone.", 409);
}
