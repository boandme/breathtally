import { NextResponse } from "next/server";
import { buildReport, InputError, validateInput } from "@/lib/report";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Request body is not valid JSON." }, { status: 400 });
  }
  try {
    const input = validateInput(body);
    return NextResponse.json(buildReport(input));
  } catch (e) {
    if (e instanceof InputError) return NextResponse.json({ error: e.message }, { status: 400 });
    return NextResponse.json({ error: "Analysis failed." }, { status: 500 });
  }
}
