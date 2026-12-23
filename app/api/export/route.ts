import { auditCsv, cleanCsv } from "@/lib/core/export";
import { loadSnapshot } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const audit = new URL(request.url).searchParams.get("file") === "history";
  const snapshot = await loadSnapshot();
  const name = `${audit ? "change-history" : "clean-properties"}-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response(audit ? auditCsv(snapshot) : cleanCsv(snapshot), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}"` },
  });
}
