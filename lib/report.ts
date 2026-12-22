import { analyzeSignal, type Analysis } from "./analyze";
import { AGE_BANDS, compareToCutoff, crossCheck, IMCI_SOURCE, tapRate, type AgeBand, type Verdict } from "./imci";

export type ReportInput = {
  signal: number[];
  fs: number;
  explained?: number;
  taps?: number[];
  ageBand: AgeBand;
};

export type Report = {
  analysis: Analysis;
  tap: { bpm: number | null; taps: number; spanS: number };
  verdict: Verdict;
  reference: { cutoff: number; relation: "at-or-above" | "below"; near: boolean; bpmUsed: number } | null;
  ageLabel: string;
  source: typeof IMCI_SOURCE;
};

export class InputError extends Error {}

export function validateInput(body: unknown): ReportInput {
  if (!body || typeof body !== "object") throw new InputError("Body must be a JSON object.");
  const b = body as Record<string, unknown>;
  const signal = b.signal;
  if (!Array.isArray(signal) || signal.length < 2 || signal.length > 20000 || !signal.every((v) => typeof v === "number" && Number.isFinite(v)))
    throw new InputError("signal must be an array of 2 to 20000 finite numbers.");
  const fs = Number(b.fs);
  if (!Number.isFinite(fs) || fs <= 0) throw new InputError("fs must be a positive number (frames per second).");
  const ageBand = b.ageBand as AgeBand;
  if (!AGE_BANDS.some((a) => a.id === ageBand)) throw new InputError(`ageBand must be one of: ${AGE_BANDS.map((a) => a.id).join(", ")}.`);
  const taps = b.taps ?? [];
  if (!Array.isArray(taps) || taps.length > 1000 || !taps.every((v) => typeof v === "number" && Number.isFinite(v)))
    throw new InputError("taps must be an array of tap times in seconds.");
  const explained = b.explained == null ? 0.5 : Number(b.explained);
  if (!Number.isFinite(explained) || explained < 0 || explained > 1) throw new InputError("explained must be between 0 and 1.");
  return { signal: signal as number[], fs, taps: taps as number[], ageBand, explained };
}

export function buildReport(input: ReportInput): Report {
  const analysis = analyzeSignal(input.signal, input.fs, input.explained ?? 0.5);
  const tap = tapRate(input.taps ?? []);
  const verdict = crossCheck(analysis.bpm, tap.bpm);
  const bpmUsed =
    verdict.kind === "agree" || verdict.kind === "video-only" || verdict.kind === "tap-only" ? verdict.bpm : null;
  const reference = bpmUsed != null ? { ...compareToCutoff(bpmUsed, input.ageBand), bpmUsed } : null;
  return {
    analysis,
    tap,
    verdict,
    reference,
    ageLabel: AGE_BANDS.find((a) => a.id === input.ageBand)!.label,
    source: IMCI_SOURCE,
  };
}
