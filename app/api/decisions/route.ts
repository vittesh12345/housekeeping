import { respond } from "@/lib/http";
import { decide } from "@/lib/store";

export function POST(request: Request) {
  return respond(async () => {
    const body = await request.json();
    await decide(String(body.itemKey), body.payload, String(body.reviewer ?? ""), String(body.note ?? ""));
  });
}
