"use client";
import { useRef, useState } from "react";
import { ClipCanvas } from "./ClipCanvas";
import { SynthClip } from "@/lib/synth";

const N = 90;

export function HeroDemo() {
  const [trace, setTrace] = useState<number[]>([]);
  const buf = useRef<number[]>([]);
  const roi = SynthClip.roi();
  return (
    <figure className="rounded-2xl border border-line bg-white p-3 shadow-sm">
      <div className="relative overflow-hidden rounded-xl">
        <ClipCanvas
          config={{ rateBpm: 52, seconds: 30, seed: 11, noise: 2 }}
          label="Simulated video of an infant lying on a blanket, breathing"
          className="block h-auto w-full [image-rendering:auto]"
          onFrame={(i, clip) => {
            // Start with a full trace so the first screen already shows the rhythm.
            // The clip loops, so the frames before the first one are the end of the clip.
            if (buf.current.length === 0)
              buf.current = Array.from({ length: N - 1 }, (_, k) => clip.breath((i - (N - 1) + k + clip.frames) % clip.frames));
            buf.current = [...buf.current.slice(-(N - 1)), clip.breath(i)];
            setTrace(buf.current);
          }}
        />
        <div
          aria-hidden="true"
          className="absolute rounded-md border-2 border-dashed border-white shadow-[0_0_0_9999px_rgba(11,31,42,0.25)]"
          style={{ left: `${roi.x * 100}%`, top: `${roi.y * 100}%`, width: `${roi.w * 100}%`, height: `${roi.h * 100}%` }}
        />
        <span className="absolute left-2 top-2 rounded bg-ink/75 px-2 py-0.5 text-xs font-medium text-white">Simulated clip</span>
      </div>
      <svg viewBox={`0 0 ${N} 30`} className="mt-3 h-14 w-full" aria-hidden="true" preserveAspectRatio="none">
        <polyline
          fill="none"
          stroke="#0e6b62"
          strokeWidth="1.4"
          vectorEffect="non-scaling-stroke"
          points={trace.map((v, i) => `${i},${15 - v * 11}`).join(" ")}
        />
      </svg>
      <figcaption className="flex items-center justify-between text-sm text-muted">
        <span>Simulated breathing motion (true rate)</span>
        <span className="tabular font-medium text-ink">52 breaths/min</span>
      </figcaption>
    </figure>
  );
}
