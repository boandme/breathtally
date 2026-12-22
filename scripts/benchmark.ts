// Runs the full pipeline on synthetic clips the quality model never saw (seeds 100001+).
// Writes lib/benchmark-results.json, which /api/benchmark and the Method page display.
// Run: npm run benchmark
import { writeFileSync } from "node:fs";
import { analyzeClip } from "../lib/pipeline";
import { randomCondition } from "../lib/synth";

const N = Number(process.env.N ?? 120);
type Row = { seed: number; trueBpm: number; est: number; accepted: boolean; err: number };
function run(difficulty: "mixed" | "clean", base: number): Row[] {
  const rows: Row[] = [];
  for (let i = 1; i <= N; i++) {
    const seed = base + i;
    const { clip, analysis } = analyzeClip(randomCondition(seed, difficulty));
    rows.push({ seed, trueBpm: clip.trueBpm, est: analysis.bpmSpectral, accepted: analysis.ok, err: Math.abs(analysis.bpmSpectral - clip.trueBpm) });
  }
  return rows;
}
const r1 = (v: number) => Math.round(v * 10) / 10;
function summarise(rows: Row[]) {
  const acc = rows.filter((r) => r.accepted);
  const rej = rows.filter((r) => !r.accepted);
  const mae = (rs: Row[]) => (rs.length ? r1(rs.reduce((s, r) => s + r.err, 0) / rs.length) : null);
  const within = (rs: Row[], t: number) => (rs.length ? Math.round((100 * rs.filter((r) => r.err <= t).length) / rs.length) : null);
  return {
    clips: rows.length,
    acceptedPct: Math.round((100 * acc.length) / rows.length),
    maeAllBpm: mae(rows),
    maeAcceptedBpm: mae(acc),
    within3AcceptedPct: within(acc, 3),
    within5AcceptedPct: within(acc, 5),
    maeRejectedBpm: mae(rej),
    within3RejectedPct: within(rej, 3),
  };
}
const mixed = run("mixed", 100000);
const clean = run("clean", 200000);
const out = {
  generatedAt: new Date().toISOString().slice(0, 10),
  note: "Synthetic clips with known breathing rate (20-80 breaths/min), rendered and analysed by the same code the app uses. Not real patients.",
  clean: summarise(clean),
  mixed: summarise(mixed),
};
writeFileSync("lib/benchmark-results.json", JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out, null, 2));
