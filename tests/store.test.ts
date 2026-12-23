import { beforeAll, describe, expect, it } from "vitest";
import { fixture } from "./helpers";

process.env.LOCAL_DATA_DIR = "memory://";
let store: typeof import("@/lib/store");
beforeAll(async () => { store = await import("@/lib/store"); });

/** The whole workflow against a database: in memory by default, or DATABASE_URL if set. */
describe("import, review, undo, roll back", () => {
  let id: number;
  const text = fixture("messy-properties.csv") + `R9999,P1,1 Run ${Date.now()} St,Dallas,TX,75236,Duplex,1,1,900,1990,3000,90000,100000,1000,900,1,New,LEGACY,2026-01-01\n`;

  it("keeps a new file out of clean data until it is accepted", async () => {
    const before = (await store.loadSnapshot()).houses.length;
    id = await store.createImport("messy.csv", text);
    expect((await store.loadSnapshot()).houses.length).toBe(before);
    expect((await store.loadSnapshot(id)).houses.length).toBeGreaterThan(before);
    await store.moveImport(id, "accept");
    expect((await store.loadSnapshot()).rows.filter((r) => r.importId === id)).toHaveLength(188);
  });
  it("refuses the same file twice", async () => {
    await expect(store.createImport("again.csv", text)).rejects.toThrow(/already imported/);
  });
  it("saves one decision per question, with a name", async () => {
    const [item] = (await store.loadSnapshot()).items;
    await expect(store.decide(item.key, { action: "reject" }, " ", "")).rejects.toThrow(/name/);
    const results = await Promise.allSettled([1, 2].map(() => store.decide(item.key, { action: "reject" }, "Sam", "")));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await store.loadSnapshot()).items.some((i) => i.key === item.key)).toBe(false);
    const saved = (await store.listDecisions()).find((d) => d.itemKey === item.key)!;
    await store.undoDecision(saved.id);
    expect((await store.loadSnapshot()).items.some((i) => i.key === item.key)).toBe(true);
  });
  it("rolls back and restores without losing anything", async () => {
    const full = await store.loadSnapshot();
    await store.moveImport(id, "rollback");
    expect((await store.loadSnapshot()).rows.some((r) => r.importId === id)).toBe(false);
    await expect(store.moveImport(id, "discard")).rejects.toThrow(/moved on/);
    await store.moveImport(id, "accept");
    expect((await store.loadSnapshot()).houses).toEqual(full.houses);
    await store.moveImport(id, "rollback");
  });
});
