import { bandpass } from "./dsp";

export const GRID = 24; // ROI is resampled to GRID x GRID grey pixels per frame
export const TARGET_FPS = 15;

export type Roi = { x: number; y: number; w: number; h: number }; // fractions 0..1

/** Area-average a grey image (w x h, values 0..255) inside roi to a GRID x GRID vector. */
export function sampleRoi(
  grey: ArrayLike<number>,
  w: number,
  h: number,
  roi: Roi,
  grid = GRID,
): Float32Array {
  const out = new Float32Array(grid * grid);
  const x0 = roi.x * w,
    y0 = roi.y * h,
    cw = (roi.w * w) / grid,
    ch = (roi.h * h) / grid;
  for (let gy = 0; gy < grid; gy++) {
    const ya = Math.floor(y0 + gy * ch),
      yb = Math.max(ya + 1, Math.floor(y0 + (gy + 1) * ch));
    for (let gx = 0; gx < grid; gx++) {
      const xa = Math.floor(x0 + gx * cw),
        xb = Math.max(xa + 1, Math.floor(x0 + (gx + 1) * cw));
      let s = 0,
        n = 0;
      for (let yy = ya; yy < yb && yy < h; yy++)
        for (let xx = xa; xx < xb && xx < w; xx++) {
          s += grey[yy * w + xx];
          n++;
        }
      out[gy * grid + gx] = n ? s / n : 0;
    }
  }
  return out;
}

/** Convert RGBA bytes to grey (Rec. 601 luma). */
export function rgbaToGrey(rgba: ArrayLike<number>): Float32Array {
  const n = rgba.length / 4;
  const g = new Float32Array(n);
  for (let i = 0; i < n; i++)
    g[i] = 0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2];
  return g;
}

export type MotionSignal = {
  signal: number[]; // dominant breathing-band motion component, one value per frame
  explained: number; // share of band-limited variance captured by that component (0..1)
};

/**
 * Turn a stack of ROI frames into one motion signal.
 * 1. remove each frame's mean brightness (lighting flicker, auto-exposure)
 * 2. band-pass every pixel's time series to the breathing band
 * 3. principal component analysis by power iteration: the dominant shared
 *    oscillation across pixels is the chest/abdomen moving.
 */
export function extractMotion(frames: Float32Array[], fs: number): MotionSignal {
  const T = frames.length;
  if (T < 4) return { signal: [], explained: 0 };
  const P = frames[0].length;
  // pixel-major matrix after per-frame mean removal
  const cols: Float64Array[] = [];
  const frameMean = frames.map((f) => {
    let s = 0;
    for (let i = 0; i < P; i++) s += f[i];
    return s / P;
  });
  let total = 0;
  for (let p = 0; p < P; p++) {
    const ts = new Float64Array(T);
    for (let t = 0; t < T; t++) ts[t] = frames[t][p] - frameMean[t];
    const bp = bandpass(ts, fs);
    for (let t = 0; t < T; t++) total += bp[t] * bp[t];
    cols.push(bp);
  }
  if (total === 0) return { signal: new Array(T).fill(0), explained: 0 };

  // power iteration for the top right-singular vector v (length P)
  let v = new Float64Array(P);
  for (let p = 0; p < P; p++) v[p] = 1 + 0.01 * Math.sin(p * 12.9898); // deterministic start
  let s = new Float64Array(T);
  let sigma2 = 0;
  for (let iter = 0; iter < 60; iter++) {
    s = new Float64Array(T);
    for (let p = 0; p < P; p++) {
      const c = cols[p],
        vp = v[p];
      if (vp === 0) continue;
      for (let t = 0; t < T; t++) s[t] += c[t] * vp;
    }
    const nv = new Float64Array(P);
    let norm = 0;
    for (let p = 0; p < P; p++) {
      const c = cols[p];
      let acc = 0;
      for (let t = 0; t < T; t++) acc += c[t] * s[t];
      nv[p] = acc;
      norm += acc * acc;
    }
    norm = Math.sqrt(norm);
    if (norm === 0) break;
    for (let p = 0; p < P; p++) nv[p] /= norm;
    let diff = 0;
    for (let p = 0; p < P; p++) diff += Math.abs(nv[p] - v[p]);
    v = nv;
    if (diff < 1e-7) break;
  }
  // final projection with the converged v
  s = new Float64Array(T);
  for (let p = 0; p < P; p++) {
    const c = cols[p],
      vp = v[p];
    for (let t = 0; t < T; t++) s[t] += c[t] * vp;
  }
  for (let t = 0; t < T; t++) sigma2 += s[t] * s[t];
  return { signal: Array.from(s), explained: Math.min(1, sigma2 / total) };
}
