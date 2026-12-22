// Trains the signal-quality gate: a logistic regression that predicts whether the
// breathing-rate estimate for a clip is within 3 breaths/min of the truth.
// Training data: synthetic clips with known rate (lib/synth.ts). Run: npm run train
import { writeFileSync } from "node:fs";
import { computeFeatures, FEATURE_NAMES, type Features } from "../lib/analyze";
import { extractMotion } from "../lib/motion";
import { clipFrames } from "../lib/pipeline";
import { randomCondition, SynthClip } from "../lib/synth";

const N = Number(process.env.N ?? 360);
const rows: { x: number[]; y: number; seed: number }[] = [];
const t0 = Date.now();
for (let seed = 1; seed <= N; seed++) {
  const clip = new SynthClip(randomCondition(seed));
  const m = extractMotion(clipFrames(clip), clip.cfg.fps);
  const { features, bpmSpectral } = computeFeatures(m.signal, clip.cfg.fps, m.explained);
  const y = Math.abs(bpmSpectral - clip.trueBpm) <= 3 ? 1 : 0;
  rows.push({ x: FEATURE_NAMES.map((k) => (features as Features)[k]), y, seed });
  if (seed % 40 === 0) console.log(`${seed}/${N} clips, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

const train = rows.filter((r) => r.seed % 4 !== 0);
const test = rows.filter((r) => r.seed % 4 === 0);
const d = FEATURE_NAMES.length;
const means = Array.from({ length: d }, (_, j) => train.reduce((s, r) => s + r.x[j], 0) / train.length);
const stds = Array.from({ length: d }, (_, j) =>
  Math.sqrt(train.reduce((s, r) => s + (r.x[j] - means[j]) ** 2, 0) / train.length) || 1,
);
const z = (x: number[]) => x.map((v, j) => (v - means[j]) / stds[j]);
let w = new Array(d).fill(0);
let b = 0;
const lr = 0.1,
  l2 = 0.01;
const sig = (v: number) => 1 / (1 + Math.exp(-v));
for (let epoch = 0; epoch < 3000; epoch++) {
  const gw = new Array(d).fill(0);
  let gb = 0;
  for (const r of train) {
    const xz = z(r.x);
    const p = sig(b + xz.reduce((s, v, j) => s + v * w[j], 0));
    const e = p - r.y;
    for (let j = 0; j < d; j++) gw[j] += e * xz[j];
    gb += e;
  }
  w = w.map((wj, j) => wj - lr * (gw[j] / train.length + l2 * wj));
  b -= lr * (gb / train.length);
}
function evaluate(set: typeof rows) {
  let tp = 0, tn = 0, fp = 0, fn = 0;
  for (const r of set) {
    const p = sig(b + z(r.x).reduce((s, v, j) => s + v * w[j], 0)) >= 0.5 ? 1 : 0;
    if (p && r.y) tp++; else if (!p && !r.y) tn++; else if (p) fp++; else fn++;
  }
  return { n: set.length, accuracy: (tp + tn) / set.length, accepted: tp + fp, acceptedWrong: fp, rejected: tn + fn, rejectedRight: fn, goodRate: (tp + fn) / set.length };
}
const round = (v: number) => Math.round(v * 10000) / 10000;
const model = { means: means.map(round), stds: stds.map(round), coef: w.map(round), intercept: round(b), features: FEATURE_NAMES };
writeFileSync("lib/quality-weights.json", JSON.stringify(model, null, 2) + "\n");
const report = { trainedOn: train.length, train: evaluate(train), test: evaluate(test), label: "estimate within 3 breaths/min of the synthetic ground truth" };
writeFileSync("lib/quality-report.json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(model), JSON.stringify(report, null, 2));
