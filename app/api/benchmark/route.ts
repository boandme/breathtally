import { NextResponse } from "next/server";
import results from "@/lib/benchmark-results.json";
import { analyzeClip } from "@/lib/pipeline";
import { randomCondition } from "@/lib/synth";

export const runtime = "nodejs";

// GET /api/benchmark            -> stored results of `npm run benchmark`
// GET /api/benchmark?seed=12345 -> run one synthetic clip live through the full pipeline
export function GET(req: Request) {
  const seedParam = new URL(req.url).searchParams.get("seed");
  if (seedParam == null) return NextResponse.json(results);
  const seed = Number(seedParam);
  if (!Number.isInteger(seed) || seed < 1 || seed > 1e9) {
    return NextResponse.json({ error: "seed must be an integer between 1 and 1e9." }, { status: 400 });
  }
  const cond = randomCondition(seed);
  const { clip, analysis } = analyzeClip({ ...cond, seconds: Math.min(cond.seconds ?? 30, 30) });
  return NextResponse.json({
    seed,
    condition: clip.cfg,
    trueBpm: Math.round(clip.trueBpm * 10) / 10,
    estimateBpm: analysis.bpm,
    accepted: analysis.ok,
    quality: analysis.quality,
    reasons: analysis.reasons,
  });
}
