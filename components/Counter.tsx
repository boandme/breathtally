"use client";
import { apiFetch } from "@/lib/api-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ClipCanvas, type ClipCanvasHandle } from "./ClipCanvas";
import { Notice } from "./Notice";
import { Waveform } from "./Waveform";
import { AGE_BANDS, AGREEMENT_BPM, type AgeBand } from "@/lib/imci";
import { extractMotion, rgbaToGrey, sampleRoi, TARGET_FPS, type Roi } from "@/lib/motion";
import { buildReport, type Report } from "@/lib/report";
import { nextStep } from "@/lib/next-step";
import { mulberry32, SynthClip, type SynthConfig } from "@/lib/synth";

type Source = "demo" | "camera" | "file";
type Phase = "setup" | "recording" | "analyzing" | "result";

const DEFAULT_ROI: Roi = { x: 0.25, y: 0.3, w: 0.5, h: 0.45 };

function demoConfig(seed: number): Partial<SynthConfig> {
  const r = mulberry32(seed);
  return { seed, rateBpm: 26 + Math.round(r() * 38), seconds: 60, noise: 3 + r() * 3, amplitude: 0.03 + r() * 0.015 };
}

export function Counter({ initialSource }: { initialSource?: Source }) {
  const [source, setSource] = useState<Source>(initialSource ?? "demo");
  const [age, setAge] = useState<AgeBand | null>(initialSource === "demo" ? "2to12m" : null);
  const [duration, setDuration] = useState(initialSource === "demo" ? 30 : 60);
  const [roi, setRoi] = useState<Roi>(initialSource === "demo" || !initialSource ? SynthClip.roi() : DEFAULT_ROI);
  const [phase, setPhase] = useState<Phase>("setup");
  const [error, setError] = useState<string | null>(null);
  const [demoSeed, setDemoSeed] = useState(21);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [taps, setTaps] = useState<number[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [demoTruth, setDemoTruth] = useState<number | null>(null);
  const [usedFallback, setUsedFallback] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const clipRef = useRef<ClipCanvasHandle>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frames = useRef<Float32Array[]>([]);
  const times = useRef<number[]>([]);
  const t0 = useRef(0);
  const tapsRef = useRef<number[]>([]);
  const phaseRef = useRef<Phase>("setup");
  phaseRef.current = phase;
  const work = useRef<HTMLCanvasElement | null>(null);

  const demoCfg = demoConfig(demoSeed);

  // stop camera on unmount
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  const startCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);
    } catch {
      setError("The camera could not be opened. Check that this site may use the camera, or open a recorded video instead.");
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  };

  const chooseSource = (s: Source) => {
    if (s !== "camera") stopCamera();
    setSource(s);
    setError(null);
    setRoi(s === "demo" ? SynthClip.roi() : DEFAULT_ROI);
    if (s === "demo") setDuration(30);
  };

  // --- sampling -------------------------------------------------------------
  const grab = useCallback(
    (el: HTMLVideoElement | HTMLCanvasElement) => {
      const w = el instanceof HTMLVideoElement ? el.videoWidth : el.width;
      const h = el instanceof HTMLVideoElement ? el.videoHeight : el.height;
      if (!w || !h) return;
      if (!work.current) {
        work.current = document.createElement("canvas");
        work.current.width = 96;
        work.current.height = 96;
      }
      const ctx = work.current.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(el, roi.x * w, roi.y * h, roi.w * w, roi.h * h, 0, 0, 96, 96);
      const grey = rgbaToGrey(ctx.getImageData(0, 0, 96, 96).data);
      frames.current.push(sampleRoi(grey, 96, 96, { x: 0, y: 0, w: 1, h: 1 }));
      times.current.push(performance.now());
    },
    [roi],
  );

  const finish = useCallback(async () => {
    if (phaseRef.current !== "recording") return;
    setPhase("analyzing");
    if (source === "file") videoRef.current?.pause();
    const fr = frames.current;
    const ts = times.current;
    if (fr.length < 10) {
      setError("Too few video frames were captured. Try again and keep this tab in front.");
      setPhase("setup");
      return;
    }
    const fs = (fr.length - 1) / ((ts[ts.length - 1] - ts[0]) / 1000);
    const motion = extractMotion(fr, fs);
    const payload = { signal: motion.signal.map((v) => Math.round(v * 1000) / 1000), fs, explained: motion.explained, taps: tapsRef.current, ageBand: age! };
    let rep: Report;
    try {
      const res = await apiFetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!res.ok) throw new Error((await res.json()).error ?? "Server error");
      rep = await res.json();
      setUsedFallback(false);
    } catch {
      rep = buildReport(payload); // same code, run locally when the network is unavailable
      setUsedFallback(true);
    }
    setReport(rep);
    setDemoTruth(source === "demo" ? new SynthClip({ ...demoCfg, seconds: Math.min(60, Math.round(payload.signal.length / fs)) }).trueBpm : null);
    setPhase("result");
  }, [age, source, demoCfg]);

  // recording clock + video sampling
  useEffect(() => {
    if (phase !== "recording") return;
    const iv = setInterval(() => {
      const t = (performance.now() - t0.current) / 1000;
      setElapsed(t);
      if (source !== "demo" && videoRef.current) grab(videoRef.current);
      const ended = source === "file" && videoRef.current?.ended;
      if (t >= duration || ended) finish();
    }, 1000 / TARGET_FPS);
    return () => clearInterval(iv);
  }, [phase, source, duration, grab, finish]);

  const tap = useCallback(() => {
    if (phaseRef.current !== "recording") return;
    const t = (performance.now() - t0.current) / 1000;
    tapsRef.current = [...tapsRef.current, t];
    setTaps(tapsRef.current);
  }, []);

  useEffect(() => {
    if (phase !== "recording") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        if (!e.repeat) tap();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, tap]);

  const start = async () => {
    setError(null);
    if (!age) {
      setError("Choose the child's age first. The fast-breathing cut-off depends on it.");
      return;
    }
    if (source === "camera" && !cameraOn) {
      setError("Turn the camera on first.");
      return;
    }
    if (source === "file") {
      if (!fileUrl || !videoRef.current) {
        setError("Choose a video file first.");
        return;
      }
      videoRef.current.currentTime = 0;
      try {
        await videoRef.current.play();
      } catch {
        setError("This video could not be played in the browser. Try an MP4 or WebM file.");
        return;
      }
    }
    frames.current = [];
    times.current = [];
    tapsRef.current = [];
    setTaps([]);
    setReport(null);
    setElapsed(0);
    if (source === "demo") clipRef.current?.restart();
    t0.current = performance.now();
    setPhase("recording");
  };

  const reset = () => {
    setPhase("setup");
    setReport(null);
    setError(null);
  };

  // --- box drawing ------------------------------------------------------------
  const drag = useRef<{ x: number; y: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const rel = (e: React.PointerEvent) => {
    const r = stageRef.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const onDown = (e: React.PointerEvent) => {
    if (phase !== "setup") return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = rel(e);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const p = rel(e),
      a = drag.current;
    const box = { x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) };
    if (box.w > 0.05 && box.h > 0.05) setRoi(box);
  };
  const onUp = () => (drag.current = null);

  const recording = phase === "recording";
  const hasMedia = source === "demo" || (source === "camera" && cameraOn) || (source === "file" && fileUrl);

  return (
    <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr]">
      {/* left: media + box */}
      <section aria-label="Video" className="space-y-3">
        <div
          ref={stageRef}
          className={`relative overflow-hidden rounded-2xl border border-line bg-ink/90 ${phase === "setup" ? "cursor-crosshair touch-none" : ""}`}
          style={{ aspectRatio: "4 / 3" }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
        >
          {source === "demo" && (
            <ClipCanvas
              ref={clipRef}
              config={demoCfg}
              label="Simulated infant breathing, used as a demo video"
              className="absolute inset-0 h-full w-full"
              onFrame={(_, __) => {
                if (phaseRef.current === "recording" && clipRef.current?.canvas) grab(clipRef.current.canvas);
              }}
            />
          )}
          <video
            ref={videoRef}
            src={source === "file" ? fileUrl ?? undefined : undefined}
            playsInline
            muted
            className={`absolute inset-0 h-full w-full object-fill ${source === "demo" ? "hidden" : ""}`}
            aria-label={source === "camera" ? "Live camera" : "Recorded video"}
          />
          {!hasMedia && (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-white/80">
              {source === "camera" ? "Turn the camera on to frame the child." : "Choose a video of the child's chest and belly."}
            </div>
          )}
          {hasMedia && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute rounded-md border-2 ${recording ? "border-[#f2a900]" : "border-dashed border-white"} shadow-[0_0_0_9999px_rgba(11,31,42,0.35)]`}
              style={{ left: `${roi.x * 100}%`, top: `${roi.y * 100}%`, width: `${roi.w * 100}%`, height: `${roi.h * 100}%` }}
            />
          )}
          {source === "demo" && <span className="absolute left-2 top-2 rounded bg-ink/75 px-2 py-0.5 text-xs font-medium text-white">Simulated clip</span>}
          {recording && (
            <span className="absolute right-2 top-2 flex items-center gap-2 rounded bg-alert px-2 py-0.5 text-xs font-semibold text-white">
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> Counting
            </span>
          )}
        </div>
        {phase === "setup" && hasMedia && (
          <p className="text-sm text-muted">Drag on the video to draw the box over the chest and belly. Leave out the face and hands if you can.</p>
        )}
        {phase === "setup" && hasMedia && (
          <details className="text-sm">
            <summary className="cursor-pointer text-brand-dark">Adjust the box with sliders</summary>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {(["x", "y", "w", "h"] as const).map((k) => (
                <label key={k} className="flex flex-col gap-1">
                  <span>{{ x: "Left edge", y: "Top edge", w: "Width", h: "Height" }[k]}: {Math.round(roi[k] * 100)}%</span>
                  <input
                    type="range"
                    min={k === "w" || k === "h" ? 5 : 0}
                    max={95}
                    value={Math.round(roi[k] * 100)}
                    onChange={(e) => setRoi({ ...roi, [k]: Number(e.target.value) / 100 })}
                  />
                </label>
              ))}
            </div>
          </details>
        )}
      </section>

      {/* right: controls */}
      <section aria-label="Count" className="space-y-5">
        {phase === "setup" && (
          <>
            <fieldset>
              <legend className="mb-2 font-semibold">1. Video source</legend>
              <div className="grid grid-cols-3 gap-2" role="radiogroup">
                {([
                  ["demo", "Demo clip"],
                  ["camera", "Camera"],
                  ["file", "Video file"],
                ] as const).map(([id, label]) => (
                  <label key={id} className={`cursor-pointer rounded-lg border px-3 py-2 text-center text-sm font-medium ${source === id ? "border-brand bg-brand-soft text-brand-dark" : "border-line bg-white"}`}>
                    <input type="radio" name="source" className="sr-only" checked={source === id} onChange={() => chooseSource(id)} />
                    {label}
                  </label>
                ))}
              </div>
              {source === "demo" && (
                <p className="mt-2 text-sm text-muted">
                  A simulated infant with a hidden breathing rate. You will see the true rate after counting.{" "}
                  <button type="button" className="underline text-brand-dark" onClick={() => setDemoSeed((s) => s + 1)}>Use a different clip</button>
                </p>
              )}
              {source === "camera" && (
                <div className="mt-2">
                  {cameraOn ? (
                    <button type="button" onClick={stopCamera} className="rounded-lg border border-line bg-white px-3 py-2 text-sm">Turn camera off</button>
                  ) : (
                    <button type="button" onClick={startCamera} className="rounded-lg bg-ink px-3 py-2 text-sm font-medium text-white">Turn camera on</button>
                  )}
                  <p className="mt-2 text-sm text-muted">Hold the phone still (rest it on something) about an arm&rsquo;s length above the child.</p>
                </div>
              )}
              {source === "file" && (
                <label className="mt-2 block text-sm">
                  <span className="mb-1 block text-muted">Choose a clip (at least 15 seconds) of the child lying still:</span>
                  <input
                    type="file"
                    accept="video/*"
                    className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-ink file:px-3 file:py-2 file:text-white"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (fileUrl) URL.revokeObjectURL(fileUrl);
                      setFileUrl(f ? URL.createObjectURL(f) : null);
                    }}
                  />
                </label>
              )}
            </fieldset>

            <fieldset>
              <legend className="mb-2 font-semibold">2. Child&rsquo;s age</legend>
              <div className="grid gap-2">
                {AGE_BANDS.map((b) => (
                  <label key={b.id} className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-sm ${age === b.id ? "border-brand bg-brand-soft" : "border-line bg-white"}`}>
                    <span className="flex items-center gap-2">
                      <input type="radio" name="age" checked={age === b.id} onChange={() => setAge(b.id)} className="accent-[#0e6b62]" />
                      {b.label}
                    </span>
                    <span className="tabular text-muted">cut-off {b.cutoff}/min</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 font-semibold">3. How long to count</legend>
              <div className="flex gap-2">
                {[30, 60].map((d) => (
                  <label key={d} className={`cursor-pointer rounded-lg border px-4 py-2 text-sm font-medium ${duration === d ? "border-brand bg-brand-soft text-brand-dark" : "border-line bg-white"}`}>
                    <input type="radio" name="duration" className="sr-only" checked={duration === d} onChange={() => setDuration(d)} />
                    {d} seconds
                  </label>
                ))}
              </div>
              <p className="mt-2 text-sm text-muted">WHO guidance counts for a full minute. 30 seconds is fine for practice.</p>
            </fieldset>

            {error && <p role="alert" className="rounded-lg bg-alert-soft px-3 py-2 text-sm text-alert">{error}</p>}

            <button type="button" onClick={start} className="w-full rounded-xl bg-brand px-5 py-4 text-lg font-semibold text-white hover:bg-brand-dark">
              Start counting
            </button>
            <Notice compact />
          </>
        )}

        {recording && (
          <div className="space-y-4">
            <div>
              <div className="flex items-baseline justify-between">
                <p className="font-semibold">Tap once for every breath you see</p>
                <p className="tabular text-muted" aria-live="off">{Math.min(duration, elapsed).toFixed(0)} / {duration} s</p>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={duration} aria-valuenow={Math.round(elapsed)} aria-label="Time counted">
                <div className="h-full bg-brand transition-[width]" style={{ width: `${Math.min(100, (elapsed / duration) * 100)}%` }} />
              </div>
            </div>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                tap();
              }}
              onKeyDown={(e) => e.preventDefault()}
              className="flex h-48 w-full select-none flex-col items-center justify-center rounded-2xl bg-ink text-white active:scale-[0.99] active:bg-brand-dark"
            >
              <span className="tabular text-6xl font-bold">{taps.length}</span>
              <span className="mt-2 text-white/80">Breath (or press Space)</span>
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={finish} disabled={elapsed < 15} className="flex-1 rounded-lg border border-line bg-white px-4 py-2 font-medium disabled:opacity-50">
                {elapsed < 15 ? `Finish (after 15 s)` : "Finish now"}
              </button>
              <button type="button" onClick={reset} className="rounded-lg px-4 py-2 text-muted hover:underline">Cancel</button>
            </div>
          </div>
        )}

        {phase === "analyzing" && <p role="status" className="rounded-xl bg-white p-6 text-center">Analysing the motion signal&hellip;</p>}

        {phase === "result" && report && (
          <Result report={report} demoTruth={demoTruth} fallback={usedFallback} onAgain={start} onReset={reset} />
        )}
      </section>

      {phase === "result" && report && report.analysis.filtered.length > 0 && (
        <section aria-label="Waveform" className="rounded-2xl border border-line bg-white p-4 lg:col-span-2">
          <h2 className="mb-2 font-semibold">What was counted</h2>
          <Waveform filtered={report.analysis.filtered} fs={report.analysis.filtered.length / report.analysis.features.seconds} onsets={report.analysis.onsetTimes} taps={taps} />
        </section>
      )}
    </div>
  );
}

function Result({ report, demoTruth, fallback, onAgain, onReset }: { report: Report; demoTruth: number | null; fallback: boolean; onAgain: () => void; onReset: () => void }) {
  const { analysis: a, tap, verdict: v, reference: ref } = report;
  const banner = (() => {
    switch (v.kind) {
      case "agree":
        return { tone: "ok", title: `Counts agree: ${v.bpm} breaths per minute`, body: `Your count and the video are ${v.gap} breaths/min apart (limit ${AGREEMENT_BPM}).` };
      case "disagree":
        return { tone: "warn", title: `Counts disagree by ${v.gap} breaths per minute`, body: "BreathTally shows no result when the two counts do not match." };
      case "video-only":
        return { tone: "warn", title: `Video estimate only: ${v.bpm} breaths per minute`, body: "You tapped fewer than 3 times, so there is no manual count to compare with. Count by eye before relying on this." };
      case "tap-only":
        return { tone: "warn", title: `Your count: ${v.bpm} breaths per minute`, body: "The video could not give a reliable number, so it cannot confirm your count." };
      default:
        return { tone: "warn", title: "No reliable count", body: "Neither the video nor the taps gave a usable count. Try again." };
    }
  })();
  const toneClass = banner.tone === "ok" ? "border-brand/40 bg-brand-soft text-brand-dark" : "border-warn/40 bg-warn-soft text-warn";
  return (
    <div className="space-y-4" aria-live="polite">
      <div className={`rounded-xl border p-4 ${toneClass}`}>
        <p className="text-lg font-bold">{banner.title}</p>
        <p className="mt-1 text-sm">{banner.body}</p>
      </div>
      {ref && (
        <div className={`rounded-xl border p-4 ${ref.relation === "at-or-above" ? "border-alert/40 bg-alert-soft" : "border-line bg-white"}`}>
          <p className="text-sm text-muted">WHO IMCI reference for {report.ageLabel.toLowerCase()}</p>
          <p className="mt-1 font-semibold">
            {ref.bpmUsed} /min is {ref.relation === "at-or-above" ? "at or above" : "below"} the fast-breathing cut-off of {ref.cutoff} /min.
          </p>
          <p className="mt-2 text-xs text-muted">
            Reference only. Fast breathing is one sign among several; follow your guideline. Source: <a className="underline" href={report.source.url}>{report.source.title}</a>.
          </p>
        </div>
      )}
      <NextStepCard report={report} />
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-line bg-white p-4">
          <dt className="text-sm text-muted">Video estimate</dt>
          <dd className="tabular mt-1 text-2xl font-bold">{a.bpm != null ? `${a.bpm}` : "No number"}</dd>
          <dd className="text-xs text-muted">signal quality {Math.round(a.quality * 100)}%</dd>
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <dt className="text-sm text-muted">Your tap count</dt>
          <dd className="tabular mt-1 text-2xl font-bold">{tap.bpm ?? "\u2013"}</dd>
          <dd className="text-xs text-muted">{tap.taps} taps over {tap.spanS.toFixed(0)} s</dd>
        </div>
      </dl>
      {!a.ok && a.reasons.length > 0 && (
        <div className="rounded-xl border border-line bg-white p-4 text-sm">
          <p className="font-semibold">Why the video gave no number</p>
          <ul className="mt-1 list-disc pl-5 text-muted">{a.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
      {a.ok && a.reasons.length > 0 && (
        <div className="rounded-xl border border-warn/30 bg-warn-soft p-4 text-sm text-warn">
          <ul className="list-disc pl-5">{a.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
      {demoTruth != null && (
        <p className="rounded-xl bg-ink px-4 py-3 text-sm text-white">
          Simulated clip: the true average rate was <strong className="tabular">{demoTruth.toFixed(1)}</strong> breaths per minute.
        </p>
      )}
      {fallback && <p className="text-xs text-muted">The server could not be reached, so the analysis ran on this device.</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onAgain} className="flex-1 rounded-lg bg-brand px-4 py-3 font-semibold text-white hover:bg-brand-dark">Count again</button>
        <button type="button" onClick={onReset} className="rounded-lg border border-line bg-white px-4 py-3 font-medium">Change setup</button>
      </div>
    </div>
  );
}

function NextStepCard({ report }: { report: Report }) {
  const step = nextStep(report, report.analysis.features.seconds);
  const [copied, setCopied] = useState(false);
  const recount = step.action === "recount";
  return (
    <div className={`rounded-xl border-2 p-4 ${recount ? "border-warn/50 bg-white" : "border-brand/50 bg-white"}`}>
      <p className={`text-xs font-semibold uppercase tracking-wide ${recount ? "text-warn" : "text-brand-dark"}`}>What to do now</p>
      <p className="mt-1 font-bold">{step.title}</p>
      <p className="mt-1 text-sm text-muted">{step.detail}</p>
      {step.record && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <code className="flex-1 rounded-md bg-paper px-2 py-1.5 text-xs text-ink">{step.record}</code>
          <button
            type="button"
            className="rounded-md border border-line px-3 py-1.5 text-sm font-medium hover:bg-paper"
            onClick={() => {
              navigator.clipboard?.writeText(step.record!).then(() => setCopied(true), () => setCopied(false));
            }}
          >
            {copied ? "Copied" : "Copy for the register"}
          </button>
        </div>
      )}
    </div>
  );
}
