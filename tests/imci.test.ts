import { describe, expect, it } from "vitest";
import { compareToCutoff, crossCheck, cutoffFor, tapRate } from "@/lib/imci";

describe("WHO IMCI cut-offs", () => {
  it("uses 60 / 50 / 40", () => {
    expect(cutoffFor("under2m")).toBe(60);
    expect(cutoffFor("2to12m")).toBe(50);
    expect(cutoffFor("12mto5y")).toBe(40);
  });
  it("treats the cut-off itself as fast breathing (\"or more\")", () => {
    expect(compareToCutoff(50, "2to12m").relation).toBe("at-or-above");
    expect(compareToCutoff(49.9, "2to12m").relation).toBe("below");
    expect(compareToCutoff(47, "2to12m").near).toBe(true);
    expect(compareToCutoff(30, "2to12m").near).toBe(false);
  });
});

describe("tapRate", () => {
  it("computes rate from intervals", () => {
    const taps = Array.from({ length: 21 }, (_, i) => 1 + i * 1.5); // every 1.5 s = 40/min
    expect(tapRate(taps).bpm).toBe(40);
  });
  it("needs at least 3 taps", () => {
    expect(tapRate([1, 2]).bpm).toBeNull();
  });
});

describe("crossCheck", () => {
  it("agrees within 5 breaths/min and averages", () => {
    expect(crossCheck(44, 48)).toEqual({ kind: "agree", bpm: 46, gap: 4 });
  });
  it("asks for a recount beyond 5", () => {
    expect(crossCheck(44, 52).kind).toBe("disagree");
  });
  it("falls back to whichever count exists", () => {
    expect(crossCheck(null, 40)).toEqual({ kind: "tap-only", bpm: 40 });
    expect(crossCheck(40, null)).toEqual({ kind: "video-only", bpm: 40 });
    expect(crossCheck(null, null)).toEqual({ kind: "none" });
  });
});
