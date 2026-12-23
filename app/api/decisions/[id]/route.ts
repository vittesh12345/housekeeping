import { respond } from "@/lib/http";
import { undoDecision } from "@/lib/store";

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return respond(() => undoDecision(Number(id) || 0));
}
