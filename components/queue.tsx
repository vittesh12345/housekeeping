"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { show, showRaw } from "@/lib/core/format";
import type { FieldItem, Value } from "@/lib/core/types";
import { useAction } from "./use-action";

export interface HouseCard { key: string; address: string; place: string; facts: string; sources: string }
export interface LookalikeCard { key: string; why: string; houses: HouseCard[] }
export type FieldCard = FieldItem & { address: string; place: string };

export function Queue({ fields, lookalikes }: { fields: FieldCard[]; lookalikes: LookalikeCard[] }) {
  const [name, setName] = useState("");
  useEffect(() => { try { setName(localStorage.getItem("reviewer") ?? ""); } catch { /* private mode */ } }, []);
  const save = (value: string) => {
    setName(value);
    try { localStorage.setItem("reviewer", value); } catch { /* still works for this visit */ }
  };
  return (
    <>
      <label className="row">Deciding as <input type="text" value={name} placeholder="Your name" autoComplete="name" maxLength={60} onChange={(e) => save(e.target.value)} /></label>
      {fields.length > 0 && (
        <section className="queue" aria-labelledby="held">
          <h2 id="held">Holding a house back ({fields.length})</h2>
          {fields.map((f) => <FieldQuestion key={f.key} item={f} reviewer={name} />)}
        </section>
      )}
      {lookalikes.length > 0 && (
        <section className="queue" aria-labelledby="twins">
          <h2 id="twins">Could be the same house ({lookalikes.length})</h2>
          <p>These don&rsquo;t hold anything back. Until you decide, the export marks them as possible duplicates.</p>
          {lookalikes.map((l) => <LookalikeQuestion key={l.key} item={l} reviewer={name} />)}
        </section>
      )}
    </>
  );
}

function useDecision(itemKey: string, reviewer: string) {
  const { post, error, busy } = useAction();
  const [note, setNote] = useState("");
  return {
    error, busy, note, setNote,
    decide: (payload: object) => post("/api/decisions", { itemKey, payload, reviewer, note }),
  };
}

function FieldQuestion({ item, reviewer }: { item: FieldCard; reviewer: string }) {
  const { decide, error, busy, note, setNote } = useDecision(item.key, reviewer);
  const [editing, setEditing] = useState(!item.suggestion);
  const [value, setValue] = useState("");
  const say = (v: Value) => show(item.field, v);
  return (
    <article className="sheet ask">
      <div>
        <h3>{item.title}</h3>
        <p><Link href={`/houses/${item.houseKey}`}>{item.address}</Link>, {item.place}</p>
      </div>
      <p>{item.why}</p>
      {item.candidates.length > 1 && (
        <table className="cands"><tbody>
          {item.candidates.map((c) => (
            <tr key={`${c.importId}-${c.rowNo}`}><td>{c.source}</td><td className="soft">{c.recordId}</td>
              <td className="n">{c.valid ? <strong>{say(c.value)}</strong> : <s>{showRaw(c.raw)}</s>}</td></tr>
          ))}
        </tbody></table>
      )}
      {item.suggestion && <p>Suggested: <strong>{say(item.suggestion.value)}</strong>. {item.suggestion.why}</p>}
      {editing && (
        <form className="row" onSubmit={(e) => { e.preventDefault(); decide({ action: "edit", value }); }}>
          <input type="text" inputMode="decimal" aria-label="Correct value" placeholder="Correct value" value={value} onChange={(e) => setValue(e.target.value)} style={{ width: 170 }} />
          <button className="btn main" disabled={busy || !value.trim()}>Save value</button>
        </form>
      )}
      <input type="text" aria-label="Note" placeholder="Note for the record (optional)" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      <div className="row">
        {item.suggestion && <button className={editing ? "btn" : "btn main"} disabled={busy} onClick={() => decide({ action: "approve" })}>Approve {say(item.suggestion.value)}</button>}
        {!editing && <button className="btn" disabled={busy} onClick={() => setEditing(true)}>Edit</button>}
        <button className="btn" disabled={busy} onClick={() => decide({ action: "reject" })}>Reject house</button>
        {item.field !== "list_price" && <button className="link" disabled={busy} onClick={() => decide({ action: "blank" })}>Leave blank</button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </article>
  );
}

function LookalikeQuestion({ item, reviewer }: { item: LookalikeCard; reviewer: string }) {
  const { decide, error, busy, note, setNote } = useDecision(item.key, reviewer);
  const [same, setSame] = useState<string[]>([]);
  const [into, setInto] = useState("");
  const toggle = (key: string) => {
    const next = same.includes(key) ? same.filter((k) => k !== key) : [...same, key];
    setSame(next);
    if (!next.includes(into)) setInto(next[0] ?? "");
  };
  const target = item.houses.find((h) => h.key === into);
  return (
    <article className="sheet ask">
      <div><h3>{item.houses.length} addresses in {item.houses[0].place}, one set of building facts</h3></div>
      <p>{item.why}</p>
      <fieldset className="members">
        <legend className="small soft">Tick the ones that are the same house</legend>
        {item.houses.map((h) => (
          <div key={h.key}>
            <label><input type="checkbox" checked={same.includes(h.key)} onChange={() => toggle(h.key)} />
              <span><strong>{h.address}</strong><br /><span className="small soft">{h.facts}. {h.sources}</span></span></label>
            {same.length > 1 && same.includes(h.key) && (
              <label className="small"><input type="radio" name={`into-${item.key}`} checked={into === h.key} onChange={() => setInto(h.key)} />Right address</label>
            )}
          </div>
        ))}
      </fieldset>
      <input type="text" aria-label="Note" placeholder="Note for the record (optional)" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      <div className="row">
        {same.length > 1 && target
          ? <button className="btn main" disabled={busy} onClick={() => decide({ action: "merge", same, into })}>Combine {same.length} into {target.address}</button>
          : <button className="btn main" disabled={busy || same.length > 0} onClick={() => decide({ action: "separate" })}>Keep all separate</button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </article>
  );
}

export function UndoButton({ id }: { id: number }) {
  const { send, error, busy } = useAction();
  return (
    <>
      <button className="link" disabled={busy} onClick={() => send(`/api/decisions/${id}`, { method: "DELETE" })}>Undo</button>
      {error && <span className="error" role="alert">{error}</span>}
    </>
  );
}
