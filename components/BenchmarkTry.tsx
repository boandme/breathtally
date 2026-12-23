"use client";
import { useState } from "react";
import { apiFetch } from "@/lib/api-client";

interface ClipResult { seed: number; trueBpm: number; estimateBpm: number | null; accepted: boolean; reasons?: string[]; error?: string }

/** Runs one unseen synthetic clip through the full pipeline and shows the estimate next to the known answer. */
export function BenchmarkTry() {
  const [seed, setSeed] = useState("4242");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<ClipResult | null>(null);
  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const d: ClipResult = await apiFetch(`/api/benchmark?seed=${encodeURIComponent(seed)}`)
      .then((x) => x.json())
      .catch(() => ({ error: "The clip could not be run." }));
    setR(d);
    setBusy(false);
  }
  return (
    <form onSubmit={run} className="mt-3 flex flex-wrap items-center gap-3 text-sm">
      <label htmlFor="seed">Run one clip live, seed</label>
      <input id="seed" inputMode="numeric" value={seed} onChange={(e) => setSeed(e.target.value)} className="w-28 rounded border border-line bg-white px-2 py-1" />
      <button disabled={busy} className="rounded border border-line bg-white px-3 py-1 font-medium">{busy ? "Running…" : "Run"}</button>
      <span aria-live="polite" className="basis-full text-muted">
        {r && (r.error ?? (r.accepted && r.estimateBpm != null
          ? `True rate ${r.trueBpm}, estimated ${r.estimateBpm.toFixed(1)} breaths per minute.`
          : `True rate ${r.trueBpm}. BreathTally refused to answer${r.reasons?.length ? `: ${r.reasons.join(" ")}` : "."}`))}
      </span>
    </form>
  );
}
