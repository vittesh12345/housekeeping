"use client";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { useAction } from "./use-action";

export function Upload({ sample }: { sample?: { file: string; label: string } }) {
  const { send, error, busy } = useAction();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    const body = new FormData();
    body.set("file", file);
    const result = await send("/api/imports", { method: "POST", body });
    if (result) router.push(`/imports/${result.id}`);
    if (input.current) input.current.value = "";
  }
  async function uploadSample(name: string) {
    const blob = await (await fetch(`/${name}`)).blob();
    await upload(new File([blob], name, { type: "text/csv" }));
  }

  return (
    <div className="lead">
      <div className="row">
        <button className="btn main" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Checking the file…" : "Import a CSV"}
        </button>
        {sample && <button className="btn" disabled={busy} onClick={() => uploadSample(sample.file)}>{sample.label}</button>}
        <input ref={input} type="file" accept=".csv,text/csv" hidden aria-label="CSV file"
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
