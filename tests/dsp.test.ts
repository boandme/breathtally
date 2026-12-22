import { describe, expect, it } from "vitest";
import { bandpass, breathOnsets, periodogram, std } from "@/lib/dsp";

const sine = (bpm: number, seconds: number, fs: number, phase = 0) =>
  Array.from({ length: Math.round(seconds * fs) }, (_, i) => Math.sin((2 * Math.PI * bpm * i) / 60 / fs + phase));

describe("bandpass", () => {
  it("keeps a breathing-band sine and removes slow drift and fast noise", () => {
    const fs = 15;
    const x = sine(40, 30, fs).map((v, i) => v + 0.02 * i + 0.8 * Math.sin((2 * Math.PI * 5 * i) / fs));
    const y = bandpass(x, fs);
    const mid = Array.from(y.slice(60, -60));
    const ref = sine(40, 30, fs).slice(60, -60);
    const err = mid.map((v, i) => v - ref[i]);
    expect(std(err)).toBeLessThan(0.15);
  });
});

describe("periodogram", () => {
  it("peaks at the sine frequency", () => {
    const fs = 15;
    const s = periodogram(sine(48, 30, fs), fs, 0.2, 1.8);
    let k = 0;
    for (let i = 0; i < s.power.length; i++) if (s.power[i] > s.power[k]) k = i;
    expect(s.freqs[k] * 60).toBeCloseTo(48, 0);
  });
});

describe("breathOnsets", () => {
  it("finds one onset per cycle", () => {
    const fs = 15;
    const on = breathOnsets(sine(30, 30, fs, 1), fs, 1);
    expect(on.length).toBeGreaterThanOrEqual(14);
    expect(on.length).toBeLessThanOrEqual(15);
  });
  it("returns nothing for a flat signal", () => {
    expect(breathOnsets(new Array(100).fill(0), 15, 1)).toEqual([]);
  });
});
