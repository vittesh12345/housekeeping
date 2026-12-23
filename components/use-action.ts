"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/** Sends a request, shows what went wrong if it fails, and refreshes the page data if it works. */
export function useAction() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();

  async function send(url: string, init: RequestInit): Promise<Record<string, unknown> | null> {
    setError("");
    setSending(true);
    try {
      const response = await fetch(url, init);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "That didn't go through. Try again.");
        return null;
      }
      startRefresh(() => router.refresh());
      return body;
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
      return null;
    } finally {
      setSending(false);
    }
  }
  const post = (url: string, body: unknown) =>
    send(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  return { send, post, error, busy: sending || refreshing };
}
