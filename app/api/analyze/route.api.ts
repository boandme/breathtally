import { buildReport, InputError, validateInput } from "@/lib/report";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Request body is not valid JSON." }, { status: 400 });
  }
  try {
    const input = validateInput(body);
    return Response.json(buildReport(input));
  } catch (e) {
    if (e instanceof InputError) return Response.json({ error: e.message }, { status: 400 });
    return Response.json({ error: "Analysis failed." }, { status: 500 });
  }
}
