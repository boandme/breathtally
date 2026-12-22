import { describe, expect, it } from "vitest";
import { analyzeSignal } from "@/lib/analyze";
import { mulberry32 } from "@/lib/synth";
import { analyzeClip } from "@/lib/pipeline";
import { buildReport, InputError, validateInput } from "@/lib/report";

describe("end-to-end on synthetic clips", () => {
  for (const rate of [25, 45, 65]) {
    it(`recovers ${rate} breaths/min within 2 and accepts it`, () => {
      const { clip, analysis } = analyzeClip({ rateBpm: rate, seconds: 30, seed: rate });
      expect(analysis.ok).toBe(true);
      expect(Math.abs((analysis.bpm ?? 0) - clip.trueBpm)).toBeLessThan(2);
    });
  }

  it("refuses a clip with no breathing and heavy camera shake", () => {
    const { analysis } = analyzeClip({ rateBpm: 40, amplitude: 0, jitter: 1.5, bursts: 3, noise: 10, seconds: 30, seed: 3 });
    expect(analysis.ok).toBe(false);
    expect(analysis.bpm).toBeNull();
    expect(analysis.reasons.length).toBeGreaterThan(0);
  });
});

describe("analyzeSignal", () => {
  it("refuses white noise", () => {
    const r = mulberry32(1);
    const noise = Array.from({ length: 450 }, () => r() - 0.5);
    expect(analyzeSignal(noise, 15, 0.05).ok).toBe(false);
  });
  it("refuses recordings shorter than 15 s", () => {
    const a = analyzeSignal(Array.from({ length: 100 }, (_, i) => Math.sin(i / 3)), 15);
    expect(a.ok).toBe(false);
    expect(a.reasons[0]).toMatch(/too short/);
  });
});

describe("report", () => {
  it("validates input", () => {
    expect(() => validateInput({ signal: "x", fs: 15, ageBand: "2to12m" })).toThrow(InputError);
    expect(() => validateInput({ signal: [1, 2, 3], fs: 15, ageBand: "adult" })).toThrow(InputError);
    expect(() => validateInput({ signal: [1, 2, 3], fs: -1, ageBand: "2to12m" })).toThrow(InputError);
  });
  it("combines video, taps and the reference cut-off", () => {
    const fs = 15;
    const signal = Array.from({ length: 30 * fs }, (_, i) => Math.sin((2 * Math.PI * 52 * i) / 60 / fs));
    const taps = Array.from({ length: 26 }, (_, i) => 0.5 + (i * 60) / 52);
    const rep = buildReport({ signal, fs, explained: 0.9, taps, ageBand: "2to12m" });
    expect(rep.verdict.kind).toBe("agree");
    expect(rep.reference?.relation).toBe("at-or-above");
    expect(rep.reference?.cutoff).toBe(50);
  });
});

describe("refusal reasons", () => {
  it("names specific causes from the model rather than a generic message", () => {
    const { analysis } = analyzeClip({ rateBpm: 38, amplitude: 0.012, jitter: 1.6, bursts: 5, noise: 8, seconds: 30, seed: 77 });
    expect(analysis.ok).toBe(false);
    expect(analysis.reasons.length).toBeGreaterThan(0);
    expect(analysis.reasons[0]).not.toMatch(/too low to give/);
  });
});
