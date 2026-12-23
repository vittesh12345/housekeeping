import { respond } from "@/lib/http";
import { moveImport } from "@/lib/store";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return respond(async () => {
    const { action } = await request.json();
    await moveImport(Number(id) || 0, String(action));
  });
}
