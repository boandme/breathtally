import { describe, expect, it } from "vitest";
import { nextStep } from "@/lib/next-step";
import type { Report } from "@/lib/report";
import { AGE_BANDS, compareToCutoff, crossCheck, IMCI_SOURCE, type AgeBand } from "@/lib/imci";

function report(video: number | null, taps: number | null, band: AgeBand = "2to12m"): Report {
  const verdict = crossCheck(video, taps);
  const used = verdict.kind === "agree" || verdict.kind === "video-only" || verdict.kind === "tap-only" ? verdict.bpm : null;
  return {
    analysis: { bpm: video, ok: video != null, quality: 0.9, reasons: [] } as unknown as Report["analysis"],
    tap: { bpm: taps, taps: 20, spanS: 30 },
    verdict,
    reference: used != null ? { ...compareToCutoff(used, band), bpmUsed: used } : null,
    ageLabel: AGE_BANDS.find((a) => a.id === band)!.label,
    source: IMCI_SOURCE,
  };
}
const when = new Date("2026-12-24T10:05:00Z");

describe("nextStep", () => {
  it("asks for a recount when the counts disagree", () => {
    const s = nextStep(report(60, 40), 60, when);
    expect(s.action).toBe("recount");
    expect(s.record).toBeNull();
  });
  it("asks for a full minute when a short count is near the cut-off", () => {
    const s = nextStep(report(48, 47), 30, when);
    expect(s.title).toMatch(/full minute/);
  });
  it("records a clear result after a full count near the cut-off when both agree", () => {
    const s = nextStep(report(48, 47), 60, when);
    expect(s.action).toBe("record");
    expect(s.title).toMatch(/not fast/);
  });
  it("records fast breathing with a copyable line", () => {
    const s = nextStep(report(58, 57), 60, when);
    expect(s.title).toBe("Record: fast breathing for this age");
    expect(s.record).toBe("2026-12-24 10:05 UTC · 2 months up to 12 months · 57.5/min over 60 s · taps 57, video 58 · at or above cut-off 50: fast breathing");
  });
  it("does not record a tap-only count that is near the cut-off", () => {
    expect(nextStep(report(null, 52), 60, when).action).toBe("recount");
    expect(nextStep(report(null, 30), 60, when).record).toMatch(/taps only/);
  });
  it("asks for taps when only the video counted", () => {
    expect(nextStep(report(35, null), 60, when).action).toBe("recount");
  });
});
