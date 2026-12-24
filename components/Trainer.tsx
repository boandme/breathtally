"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ClipCanvas, type ClipCanvasHandle } from "./ClipCanvas";
import { AGE_BANDS, compareToCutoff, tapRate } from "@/lib/imci";
import { mulberry32, SynthClip } from "@/lib/synth";

const ROUND_S = 30;
type Round = { seed: number; band: (typeof AGE_BANDS)[number]; truth: number; yours: number | null; correctClass: boolean | null };

function scenario(seed: number) {
  const r = mulberry32(seed * 31 + 5);
  const band = AGE_BANDS[Math.floor(r() * AGE_BANDS.length)];
  // rates cluster around the cut-off, where counting errors change the classification
  const rate = band.cutoff + (r() * 2 - 1) * 12;
  return { band, cfg: { seed, rateBpm: rate, seconds: 60, amplitude: 0.035 + r() * 0.015, noise: 3 } };
}

export function Trainer() {
  const [seed, setSeed] = useState(101);
  const [state, setState] = useState<"ready" | "counting" | "done">("ready");
  const [taps, setTaps] = useState<number[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [history, setHistory] = useState<Round[]>([]);
  const clipRef = useRef<ClipCanvasHandle>(null);
  const t0 = useRef(0);
  const tapsRef = useRef<number[]>([]);
  const stateRef = useRef(state);
  stateRef.current = state;
  const sc = scenario(seed);

  useEffect(() => {
    try {
      const h = JSON.parse(localStorage.getItem("bt-practice") ?? "[]");
      if (Array.isArray(h)) setHistory(h.slice(0, 20));
    } catch {}
  }, []);

  const end = useCallback(() => {
    // use only the first ROUND_S seconds of the clip for the truth
    const clip = new SynthClip({ ...sc.cfg, seconds: ROUND_S });
    const yours = tapRate(tapsRef.current).bpm;
    const correctClass = yours == null ? null : compareToCutoff(yours, sc.band.id).relation === compareToCutoff(clip.trueBpm, sc.band.id).relation;
    const round: Round = { seed, band: sc.band, truth: Math.round(clip.trueBpm * 10) / 10, yours, correctClass };
    setHistory((h) => {
      const next = [round, ...h].slice(0, 20);
      try {
        localStorage.setItem("bt-practice", JSON.stringify(next));
      } catch {}
      return next;
    });
    setState("done");
  }, [sc, seed]);

  useEffect(() => {
    if (state !== "counting") return;
    const iv = setInterval(() => {
      const t = (performance.now() - t0.current) / 1000;
      setElapsed(t);
      if (t >= ROUND_S) end();
    }, 100);
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === "Space" || e.code === "Enter") && !e.repeat) {
        e.preventDefault();
        tap();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearInterval(iv);
      window.removeEventListener("keydown", onKey);
    };
  }, [state, end]);

  const tap = () => {
    if (stateRef.current !== "counting") return;
    tapsRef.current = [...tapsRef.current, (performance.now() - t0.current) / 1000];
    setTaps(tapsRef.current);
  };

  const begin = () => {
    tapsRef.current = [];
    setTaps([]);
    setElapsed(0);
    clipRef.current?.restart();
    t0.current = performance.now();
    setState("counting");
  };

  const last = state === "done" ? history[0] : null;
  const scored = history.filter((h) => h.yours != null);
  const mae = scored.length ? scored.reduce((s, h) => s + Math.abs((h.yours ?? 0) - h.truth), 0) / scored.length : null;
  const classOk = scored.filter((h) => h.correctClass).length;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr]">
      <div className="space-y-3">
        <div className="relative overflow-hidden rounded-2xl border border-line" style={{ aspectRatio: "4 / 3" }}>
          <ClipCanvas ref={clipRef} config={sc.cfg} label="Simulated infant breathing for counting practice" className="absolute inset-0 h-full w-full" />
          <span className="absolute left-2 top-2 rounded bg-ink/75 px-2 py-0.5 text-xs font-medium text-white">Simulated clip · {sc.band.label}</span>
        </div>
        <p className="text-sm text-muted">The rate is hidden until you finish. Rates are chosen close to the WHO cut-off for the age shown, where small counting errors matter most.</p>
      </div>
      <div className="space-y-5">
        {state === "ready" && (
          <div className="space-y-3">
            <h2 className="text-xl font-semibold">Round: {sc.band.label}</h2>
            <p className="text-muted">Watch the belly and chest. Tap once per breath for {ROUND_S} seconds.</p>
            <button type="button" onClick={begin} className="w-full rounded-xl bg-brand px-5 py-4 text-lg font-semibold text-white hover:bg-brand-dark">Start the {ROUND_S}-second round</button>
          </div>
        )}
        {state === "counting" && (
          <div className="space-y-3">
            <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Round progress" aria-valuemin={0} aria-valuemax={ROUND_S} aria-valuenow={Math.round(elapsed)}>
              <div className="h-full bg-brand" style={{ width: `${Math.min(100, (elapsed / ROUND_S) * 100)}%` }} />
            </div>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                tap();
              }}
              onKeyDown={(e) => e.preventDefault()}
              className="flex h-48 w-full select-none flex-col items-center justify-center rounded-2xl bg-ink text-white active:bg-brand-dark"
            >
              <span className="tabular text-6xl font-bold">{taps.length}</span>
              <span className="mt-2 text-white/80">Breath (or press Space)</span>
            </button>
          </div>
        )}
        {state === "done" && last && (
          <div className="space-y-3" aria-live="polite">
            <dl className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-line bg-white p-4">
                <dt className="text-sm text-muted">Your rate</dt>
                <dd className="tabular text-3xl font-bold">{last.yours ?? "\u2013"}</dd>
              </div>
              <div className="rounded-xl border border-line bg-white p-4">
                <dt className="text-sm text-muted">True rate</dt>
                <dd className="tabular text-3xl font-bold">{last.truth}</dd>
              </div>
            </dl>
            {last.yours != null ? (
              <p className={`rounded-xl p-4 ${last.correctClass ? "bg-brand-soft text-brand-dark" : "bg-alert-soft text-alert"}`}>
                Off by <strong className="tabular">{Math.abs(last.yours - last.truth).toFixed(1)}</strong> breaths/min.{" "}
                {last.correctClass
                  ? `Your count lands on the same side of the ${last.band.cutoff}/min cut-off as the truth.`
                  : `Your count lands on the wrong side of the ${last.band.cutoff}/min cut-off.`}
              </p>
            ) : (
              <p className="rounded-xl bg-warn-soft p-4 text-warn">Tap at least 3 times to get a rate.</p>
            )}
            <button type="button" onClick={() => { setSeed((s) => s + 1); setState("ready"); }} className="w-full rounded-xl bg-brand px-5 py-3 font-semibold text-white hover:bg-brand-dark">Next clip</button>
          </div>
        )}
        <section aria-labelledby="hist" className="rounded-2xl border border-line bg-white p-4">
          <h2 id="hist" className="font-semibold">Your practice</h2>
          {scored.length === 0 ? (
            <p className="mt-1 text-sm text-muted">No rounds yet. Results stay in this browser.</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted">
                {scored.length} {scored.length === 1 ? "round" : "rounds"} · average error <span className="tabular">{mae!.toFixed(1)}</span> /min · correct side of the cut-off {classOk} of {scored.length}
              </p>
              <table className="mt-3 w-full text-sm">
                <thead><tr className="text-left text-muted"><th className="py-1 font-normal">Age</th><th className="font-normal">True</th><th className="font-normal">Yours</th><th className="font-normal">Cut-off side</th></tr></thead>
                <tbody>
                  {history.slice(0, 6).map((h, i) => (
                    <tr key={i} className="tabular border-t border-line">
                      <td className="py-1">{h.band.label}</td>
                      <td>{h.truth}</td>
                      <td>{h.yours ?? "\u2013"}</td>
                      <td>{h.correctClass == null ? "\u2013" : h.correctClass ? "correct" : "wrong"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
