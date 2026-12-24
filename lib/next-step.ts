import type { Report } from "./report";

export type NextStep = {
  action: "recount" | "record";
  title: string;
  detail: string;
  /** One line a health worker can copy into a register. Only when the result is usable. */
  record: string | null;
};

/** Below this many seconds of counting, a near-cut-off result asks for a full one-minute count. */
export const FULL_COUNT_S = 55;

function fmt(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/**
 * Turn a report into one clear next action. Never gives treatment advice: the result either asks
 * for a recount (and says why) or tells the worker what to record and to continue their IMCI chart.
 */
export function nextStep(report: Report, countedS: number, when: Date = new Date()): NextStep {
  const { verdict: v, reference: ref, tap, analysis: a } = report;
  if (v.kind === "disagree")
    return { action: "recount", title: "Recount before you record anything", detail: `Your taps and the video are ${fmt(v.gap)} breaths/min apart. One of them missed breaths. Count again with the child calm and the whole belly in the box.`, record: null };
  if (v.kind === "none")
    return { action: "recount", title: "Recount", detail: "There is no usable count yet. Hold the phone still, frame the chest and belly, and tap once per breath.", record: null };
  if (v.kind === "video-only")
    return { action: "recount", title: "Count by eye as well", detail: "The video gave a number, but it has nothing to check it against. Count again and tap once per breath.", record: null };
  if (!ref) return { action: "recount", title: "Recount", detail: "There is no usable count yet.", record: null };

  if (ref.near && countedS < FULL_COUNT_S)
    return { action: "recount", title: "Count for a full minute", detail: `${fmt(ref.bpmUsed)}/min is within 5 breaths of the cut-off of ${ref.cutoff}, and you counted for ${Math.round(countedS)} seconds. WHO guidance counts breaths for one full minute; do that before you classify.`, record: null };
  if (ref.near && v.kind === "tap-only")
    return { action: "recount", title: "Recount once more", detail: `Your count is close to the cut-off of ${ref.cutoff} and the video could not confirm it. A second count decides which side it is on.`, record: null };

  const fast = ref.relation === "at-or-above";
  const parts = [
    when.toISOString().slice(0, 16).replace("T", " ") + " UTC",
    report.ageLabel,
    `${fmt(ref.bpmUsed)}/min over ${Math.round(countedS)} s`,
    v.kind === "agree" ? `taps ${fmt(tap.bpm!)}, video ${fmt(a.bpm!)}` : `taps only (video refused)`,
    fast ? `at or above cut-off ${ref.cutoff}: fast breathing` : `below cut-off ${ref.cutoff}: not fast breathing`,
  ];
  return {
    action: "record",
    title: fast ? "Record: fast breathing for this age" : "Record: not fast breathing for this age",
    detail: fast
      ? `${fmt(ref.bpmUsed)}/min is at or above ${ref.cutoff}. Write it down and continue the assessment in your IMCI chart (chest indrawing, danger signs) to classify the illness.`
      : `${fmt(ref.bpmUsed)}/min is below ${ref.cutoff}. Breathing rate is one sign among several: still look for chest indrawing and danger signs as your IMCI chart says.`,
    record: parts.join(" · "),
  };
}
