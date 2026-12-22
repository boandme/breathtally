// Signal processing primitives used by both the browser and the API routes.
// Everything here is deterministic and dependency-free.

export const BAND_LOW_HZ = 0.2; // 12 breaths/min
export const BAND_HIGH_HZ = 1.8; // 108 breaths/min

export function mean(x: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i];
  return x.length ? s / x.length : 0;
}

export function std(x: ArrayLike<number>): number {
  const m = mean(x);
  let s = 0;
  for (let i = 0; i < x.length; i++) s += (x[i] - m) ** 2;
  return x.length > 1 ? Math.sqrt(s / (x.length - 1)) : 0;
}

/** Remove the least-squares straight line from a signal. */
export function detrend(x: ArrayLike<number>): Float64Array {
  const n = x.length;
  const out = new Float64Array(n);
  if (n === 0) return out;
  const tm = (n - 1) / 2;
  const xm = mean(x);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - tm) * (x[i] - xm);
    den += (i - tm) ** 2;
  }
  const slope = den ? num / den : 0;
  for (let i = 0; i < n; i++) out[i] = x[i] - xm - slope * (i - tm);
  return out;
}

type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number };

/** RBJ cookbook biquads, Butterworth Q. */
function lowpass(fc: number, fs: number, q = Math.SQRT1_2): Biquad {
  const w = (2 * Math.PI * fc) / fs;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: (1 - cos) / 2 / a0,
    b1: (1 - cos) / a0,
    b2: (1 - cos) / 2 / a0,
    a1: (-2 * cos) / a0,
    a2: (1 - alpha) / a0,
  };
}

function highpass(fc: number, fs: number, q = Math.SQRT1_2): Biquad {
  const w = (2 * Math.PI * fc) / fs;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: (1 + cos) / 2 / a0,
    b1: -(1 + cos) / a0,
    b2: (1 + cos) / 2 / a0,
    a1: (-2 * cos) / a0,
    a2: (1 - alpha) / a0,
  };
}

function runBiquad(x: Float64Array, f: Biquad): Float64Array {
  const y = new Float64Array(x.length);
  let x1 = x[0] ?? 0,
    x2 = x1,
    y1 = 0,
    y2 = 0;
  // Initialise state assuming the signal was constant before t=0 (reduces edge ringing).
  const dc = (f.b0 + f.b1 + f.b2) / (1 + f.a1 + f.a2);
  y1 = y2 = dc * x1;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const yi = f.b0 * xi + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    x2 = x1;
    x1 = xi;
    y2 = y1;
    y1 = yi;
    y[i] = yi;
  }
  return y;
}

function reverse(x: Float64Array): Float64Array {
  const y = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = x[x.length - 1 - i];
  return y;
}

/** Zero-phase band-pass: Butterworth high-pass + low-pass, run forward and backward. */
export function bandpass(
  x: ArrayLike<number>,
  fs: number,
  lo = BAND_LOW_HZ,
  hi = BAND_HIGH_HZ,
): Float64Array {
  let y = detrend(x);
  const hp = highpass(lo, fs);
  const lp = lowpass(Math.min(hi, fs * 0.45), fs);
  for (const f of [hp, lp]) {
    y = runBiquad(y, f);
    y = reverse(runBiquad(reverse(y), f));
  }
  return y;
}

export type Spectrum = { freqs: Float64Array; power: Float64Array };

/** Hann-windowed periodogram evaluated on a fine frequency grid (direct DFT). */
export function periodogram(
  x: ArrayLike<number>,
  fs: number,
  fMin = 0.05,
  fMax = Math.min(3, fs / 2),
  step = 0.005,
): Spectrum {
  const n = x.length;
  const m = mean(x);
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / Math.max(1, n - 1));
    w[i] = (x[i] - m) * hann;
  }
  const count = Math.max(1, Math.floor((fMax - fMin) / step) + 1);
  const freqs = new Float64Array(count);
  const power = new Float64Array(count);
  for (let k = 0; k < count; k++) {
    const f = fMin + k * step;
    freqs[k] = f;
    const dw = (2 * Math.PI * f) / fs;
    // Goertzel-style rotation to avoid calling sin/cos n times.
    let re = 0,
      im = 0,
      c = 1,
      s = 0;
    const cd = Math.cos(dw),
      sd = Math.sin(dw);
    for (let i = 0; i < n; i++) {
      re += w[i] * c;
      im -= w[i] * s;
      const nc = c * cd - s * sd;
      s = s * cd + c * sd;
      c = nc;
    }
    power[k] = (re * re + im * im) / n;
  }
  return { freqs, power };
}

/** Upward crossings with hysteresis; returns sample indices of each breath onset. */
export function breathOnsets(y: ArrayLike<number>, fs: number, minPeriodS: number): number[] {
  const s = std(y);
  if (s === 0) return [];
  const hi = 0.2 * s;
  const lo = -0.2 * s;
  const onsets: number[] = [];
  let armed = false;
  const minGap = Math.max(1, Math.floor(minPeriodS * fs));
  for (let i = 0; i < y.length; i++) {
    if (y[i] < lo) armed = true;
    if (armed && y[i] > hi) {
      if (!onsets.length || i - onsets[onsets.length - 1] >= minGap) onsets.push(i);
      armed = false;
    }
  }
  return onsets;
}
