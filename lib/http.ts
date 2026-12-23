import { NextResponse } from "next/server";
import { UserError } from "./store";

/** Runs a route and turns failures into a message a person can act on. */
export async function respond(work: () => Promise<unknown>): Promise<NextResponse> {
  try {
    return NextResponse.json((await work()) ?? { ok: true });
  } catch (e) {
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "The server couldn't finish that. Nothing was changed. Try again." }, { status: 500 });
  }
}
