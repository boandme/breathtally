import { BAND_HIGH_HZ, BAND_LOW_HZ, bandpass, breathOnsets, mean, periodogram, std } from "./dsp";
import weights from "./quality-weights.json";

export type Features = {
  peakShare: number; // power within +-0.06 Hz of the spectral peak / power in band
  peakToNext: number; // log ratio between best peak and best peak elsewhere in band
  countAgreement: number; // |spectral - onset count| / spectral
  intervalCv: number; // coefficient of variation of breath-to-breath intervals
  explained: number; // share of variance captured by the motion component
  seconds: number; // duration of the analysed window
};

export const FEATURE_NAMES: (keyof Features)[] = [
  "peakShare",
  "peakToNext",
  "countAgreement",
  "intervalCv",
  "explained",
  "seconds",
];

export type Analysis = {
  ok: boolean;
  bpm: number | null; // spectral estimate (null when refused)
  bpmSpectral: number;
  bpmCount: number;
  breaths: number;
  onsetTimes: number[]; // seconds
  filtered: number[]; // band-passed signal for display
  quality: number; // model probability that the estimate is within 3 bpm
  features: Features;
  reasons: string[]; // human-readable reasons for a refusal or warning
};

export const QUALITY_THRESHOLD = 0.5;
export const MIN_SECONDS = 15;

type Model = { means: number[]; stds: number[]; coef: number[]; intercept: number };

export function qualityProbability(f: Features, model: Model = weights as Model): number {
  let z = model.intercept;
  FEATURE_NAMES.forEach((k, i) => {
    const sd = model.stds[i] || 1;
    z += model.coef[i] * ((f[k] - model.means[i]) / sd);
  });
  return 1 / (1 + Math.exp(-z));
}

export function computeFeatures(
  signal: ArrayLike<number>,
  fs: number,
  explained: number,
): { features: Features; bpmSpectral: number; bpmCount: number; onsets: number[]; filtered: Float64Array } {
  const filtered = bandpass(signal, fs);
  const seconds = signal.length / fs;
  const spec = periodogram(filtered, fs, BAND_LOW_HZ, BAND_HIGH_HZ, 0.005);
  let k = 0;
  for (let i = 1; i < spec.power.length; i++) if (spec.power[i] > spec.power[k]) k = i;
  // parabolic interpolation around the peak
  let fPeak = spec.freqs[k];
  if (k > 0 && k < spec.power.length - 1) {
    const a = spec.power[k - 1],
      b = spec.power[k],
      c = spec.power[k + 1];
    const d = a - 2 * b + c;
    if (d !== 0) fPeak += (0.5 * (a - c)) / d * 0.005;
  }
  let inPeak = 0,
    total = 0,
    other = 0;
  for (let i = 0; i < spec.power.length; i++) {
    const p = spec.power[i];
    total += p;
    const df = Math.abs(spec.freqs[i] - fPeak);
    if (df <= 0.06) inPeak += p;
    // strongest competing peak: away from the main peak and its first harmonic/sub-harmonic
    const nearHarm = Math.abs(spec.freqs[i] - 2 * fPeak) <= 0.06 || Math.abs(spec.freqs[i] - fPeak / 2) <= 0.06;
    if (df > 0.12 && !nearHarm && p > other) other = p;
  }
  const bpmSpectral = fPeak * 60;
  const onsets = breathOnsets(filtered, fs, (0.55 / Math.max(fPeak, 0.1)));
  let bpmCount = 0;
  let intervalCv = 1;
  if (onsets.length >= 3) {
    const ints: number[] = [];
    for (let i = 1; i < onsets.length; i++) ints.push((onsets[i] - onsets[i - 1]) / fs);
    const mi = mean(ints);
    bpmCount = 60 / mi;
    intervalCv = std(ints) / mi;
  }
  const features: Features = {
    peakShare: total ? inPeak / total : 0,
    peakToNext: Math.log10((spec.power[k] + 1e-12) / (other + 1e-12)),
    countAgreement: bpmSpectral ? Math.min(1, Math.abs(bpmSpectral - bpmCount) / bpmSpectral) : 1,
    intervalCv: Math.min(2, intervalCv),
    explained,
    seconds,
  };
  return { features, bpmSpectral, bpmCount, onsets, filtered };
}

const REASON_TEXT: Record<keyof Features, string> = {
  peakShare: "No single breathing rhythm stands out in the motion signal.",
  peakToNext: "Two or more competing rhythms are present (movement, crying or a second person in view?).",
  countAgreement: "Counting breath by breath gives a different rate from the overall rhythm.",
  intervalCv: "Breath intervals are very irregular (movement, crying or camera shake?).",
  explained: "Motion in the box is not coherent; tighten the box around the chest and belly.",
  seconds: "The recording is short; count for the full minute.",
};

/** Name the features that pulled the quality score down the most. */
export function explainRefusal(f: Features, model: Model = weights as Model): string[] {
  const contrib = FEATURE_NAMES.map((k, i) => ({
    k,
    c: model.coef[i] * ((f[k] - model.means[i]) / (model.stds[i] || 1)),
  }))
    .filter((x) => x.c < -0.3)
    .sort((a, b) => a.c - b.c)
    .slice(0, 2)
    .map((x) => REASON_TEXT[x.k]);
  return contrib.length ? contrib : ["Signal quality is too low to give a reliable number."];
}

/** Full analysis of a motion signal sampled at fs Hz. */
export function analyzeSignal(signal: ArrayLike<number>, fs: number, explained = 0.5): Analysis {
  const reasons: string[] = [];
  const n = signal.length;
  const seconds = n / fs;
  if (!Number.isFinite(fs) || fs < 5 || fs > 120) {
    return refuse(["Sampling rate must be between 5 and 120 frames per second."], seconds);
  }
  if (seconds < MIN_SECONDS) {
    return refuse([`Recording too short: ${seconds.toFixed(1)} s. Record at least ${MIN_SECONDS} s (WHO counts for a full minute).`], seconds);
  }
  if (std(signal) === 0) return refuse(["No movement detected inside the box."], seconds);

  const { features, bpmSpectral, bpmCount, onsets, filtered } = computeFeatures(signal, fs, explained);
  const quality = qualityProbability(features);
  const ok = quality >= QUALITY_THRESHOLD;
  if (!ok) reasons.push(...explainRefusal(features));
  const warnings: string[] = [];
  if (ok && bpmSpectral >= 90)
    warnings.push("This rhythm is unusually fast. Check that the box covers the child's chest and belly and nothing else that moves.");
  if (ok && features.countAgreement > 0.1) warnings.push("The breath-by-breath count differs a little from the rhythm estimate.");
  return {
    ok,
    bpm: ok ? round1(bpmSpectral) : null,
    bpmSpectral: round1(bpmSpectral),
    bpmCount: round1(bpmCount),
    breaths: onsets.length,
    onsetTimes: onsets.map((i) => round2(i / fs)),
    filtered: Array.from(filtered, (v) => round3(v)),
    quality: round2(quality),
    features,
    reasons: ok ? warnings : reasons,
  };
}

function refuse(reasons: string[], seconds: number): Analysis {
  return {
    ok: false,
    bpm: null,
    bpmSpectral: 0,
    bpmCount: 0,
    breaths: 0,
    onsetTimes: [],
    filtered: [],
    quality: 0,
    features: { peakShare: 0, peakToNext: 0, countAgreement: 1, intervalCv: 2, explained: 0, seconds },
    reasons,
  };
}

const round1 = (v: number) => Math.round(v * 10) / 10;
const round2 = (v: number) => Math.round(v * 100) / 100;
const round3 = (v: number) => Math.round(v * 1000) / 1000;
