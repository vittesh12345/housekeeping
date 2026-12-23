"use client";
import { useAction } from "./use-action";

export function ImportActions({ id, status, compact }: { id: number; status: string; compact?: boolean }) {
  const { post, error, busy } = useAction();
  const go = (action: string) => post(`/api/imports/${id}`, { action });
  const button = (action: string, label: string, main = false) => (
    <button className={compact ? "link" : main ? "btn main" : "btn"} disabled={busy} onClick={() => go(action)}>{label}</button>
  );
  return (
    <>
      {status === "waiting" && <div className="row">{button("accept", "Accept import", true)}{button("discard", "Discard")}</div>}
      {status === "accepted" && button("rollback", "Roll back")}
      {status === "rolled_back" && button("accept", "Restore")}
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
