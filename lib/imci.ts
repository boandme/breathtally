// WHO IMCI fast-breathing reference cut-offs.
// Source: WHO, Integrated Management of Childhood Illness chart booklet (WHO AFRO edition):
// 2 months up to 12 months: 50 breaths per minute or more; 12 months up to 5 years: 40 or more;
// young infant (under 2 months): 60 breaths per minute or more.

export type AgeBand = "under2m" | "2to12m" | "12mto5y";

export const AGE_BANDS: { id: AgeBand; label: string; cutoff: number }[] = [
  { id: "under2m", label: "Under 2 months", cutoff: 60 },
  { id: "2to12m", label: "2 months up to 12 months", cutoff: 50 },
  { id: "12mto5y", label: "12 months up to 5 years", cutoff: 40 },
];

export const IMCI_SOURCE = {
  title: "WHO Integrated Management of Childhood Illness (IMCI) chart booklet",
  url: "https://www.afro.who.int/sites/default/files/2017-06/chartbooklet.pdf",
};

export const AGREEMENT_BPM = 5; // max allowed gap between tap count and video estimate
export const NEAR_CUTOFF_BPM = 5;

export function cutoffFor(band: AgeBand): number {
  const b = AGE_BANDS.find((a) => a.id === band);
  if (!b) throw new Error(`Unknown age band: ${band}`);
  return b.cutoff;
}

export type Comparison = "at-or-above" | "below";

export function compareToCutoff(bpm: number, band: AgeBand) {
  const cutoff = cutoffFor(band);
  const relation: Comparison = bpm >= cutoff ? "at-or-above" : "below";
  return { cutoff, relation, near: Math.abs(bpm - cutoff) < NEAR_CUTOFF_BPM };
}

/** Breathing rate from tap timestamps (seconds). Needs at least 3 taps. */
export function tapRate(taps: number[]): { bpm: number | null; taps: number; spanS: number } {
  const t = [...taps].sort((a, b) => a - b);
  if (t.length < 3) return { bpm: null, taps: t.length, spanS: 0 };
  const span = t[t.length - 1] - t[0];
  if (span <= 0) return { bpm: null, taps: t.length, spanS: 0 };
  return { bpm: Math.round(((t.length - 1) / span) * 600) / 10, taps: t.length, spanS: span };
}

export type Verdict =
  | { kind: "agree"; bpm: number; gap: number }
  | { kind: "disagree"; gap: number }
  | { kind: "video-only"; bpm: number }
  | { kind: "tap-only"; bpm: number }
  | { kind: "none" };

/** Combine the video estimate and the manual tap count. */
export function crossCheck(videoBpm: number | null, tapBpm: number | null): Verdict {
  if (videoBpm != null && tapBpm != null) {
    const gap = Math.round(Math.abs(videoBpm - tapBpm) * 10) / 10;
    if (gap <= AGREEMENT_BPM) return { kind: "agree", bpm: Math.round(((videoBpm + tapBpm) / 2) * 10) / 10, gap };
    return { kind: "disagree", gap };
  }
  if (videoBpm != null) return { kind: "video-only", bpm: videoBpm };
  if (tapBpm != null) return { kind: "tap-only", bpm: tapBpm };
  return { kind: "none" };
}
