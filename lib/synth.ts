// Synthetic "child lying on a blanket" clips with a known breathing rate.
// Used for the demo, the training mode, the benchmark and to train the quality model.
// They are simulations, not recordings of real children.

import type { Roi } from "./motion";

export type SynthConfig = {
  rateBpm: number;
  seconds: number;
  fps: number;
  amplitude: number; // relative chest expansion, e.g. 0.03
  noise: number; // sensor noise std in grey levels
  jitter: number; // camera shake, pixels (random-walk std per frame)
  flicker: number; // brightness flicker amplitude, grey levels
  bursts: number; // number of gross body movements during the clip
  variability: number; // slow rate variation, fraction of rate
  seed: number;
};

export const WIDTH = 240;
export const HEIGHT = 180;

export const DEFAULT_SYNTH: SynthConfig = {
  rateBpm: 44,
  seconds: 30,
  fps: 15,
  amplitude: 0.035,
  noise: 3,
  jitter: 0.08,
  flicker: 1.5,
  bursts: 0,
  variability: 0.06,
  seed: 7,
};

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rand: () => number) {
  const u = Math.max(1e-12, rand());
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export class SynthClip {
  readonly cfg: SynthConfig;
  readonly frames: number;
  readonly trueBpm: number;
  private phase: Float64Array;
  private dx: Float64Array;
  private dy: Float64Array;
  private burstX: Float64Array;
  private ampMod: Float64Array;

  constructor(cfg: Partial<SynthConfig> = {}) {
    this.cfg = { ...DEFAULT_SYNTH, ...cfg };
    const c = this.cfg;
    this.frames = Math.round(c.seconds * c.fps);
    const rand = mulberry32(c.seed);
    const phi = rand() * Math.PI * 2;
    const phi2 = rand() * Math.PI * 2;
    this.phase = new Float64Array(this.frames);
    this.dx = new Float64Array(this.frames);
    this.dy = new Float64Array(this.frames);
    this.burstX = new Float64Array(this.frames);
    this.ampMod = new Float64Array(this.frames);
    let ph = rand() * Math.PI * 2;
    const ph0 = ph;
    let x = 0,
      y = 0;
    const f0 = c.rateBpm / 60;
    for (let i = 0; i < this.frames; i++) {
      const t = i / c.fps;
      const f = f0 * (1 + c.variability * Math.sin((2 * Math.PI * t) / 13 + phi));
      this.phase[i] = ph;
      ph += (2 * Math.PI * f) / c.fps;
      x = 0.97 * x + c.jitter * gauss(rand);
      y = 0.97 * y + c.jitter * gauss(rand);
      this.dx[i] = x;
      this.dy[i] = y;
      this.ampMod[i] = 1 + 0.15 * Math.sin((2 * Math.PI * t) / 9 + phi2);
    }
    this.trueBpm = ((ph - ph0) / (2 * Math.PI) / c.seconds) * 60;
    for (let b = 0; b < c.bursts; b++) {
      const center = (0.1 + 0.8 * rand()) * c.seconds;
      const dur = 1 + 1.5 * rand();
      const size = (rand() < 0.5 ? -1 : 1) * (8 + 10 * rand());
      for (let i = 0; i < this.frames; i++) {
        const t = i / c.fps;
        const u = (t - center) / dur;
        if (Math.abs(u) < 1) this.burstX[i] += size * Math.sin(Math.PI * (u + 1)) * Math.cos((Math.PI * u) / 2);
      }
    }
  }

  /** Breathing displacement in [-1, 1] at frame i (inhale positive). */
  breath(i: number): number {
    const p = this.phase[i];
    return (Math.sin(p) + 0.25 * Math.sin(2 * p - 0.5)) / 1.2;
  }

  /** The region a health worker would draw: chest and belly. */
  static roi(): Roi {
    return { x: 0.32, y: 0.36, w: 0.36, h: 0.48 };
  }

  /** Render frame i as RGBA bytes (WIDTH x HEIGHT). */
  renderRGBA(i: number, out = new Uint8ClampedArray(WIDTH * HEIGHT * 4), region?: Roi): Uint8ClampedArray {
    const xa = region ? Math.max(0, Math.floor(region.x * WIDTH)) : 0;
    const xb = region ? Math.min(WIDTH, Math.ceil((region.x + region.w) * WIDTH)) : WIDTH;
    const ya = region ? Math.max(0, Math.floor(region.y * HEIGHT)) : 0;
    const yb = region ? Math.min(HEIGHT, Math.ceil((region.y + region.h) * HEIGHT)) : HEIGHT;
    const c = this.cfg;
    const rand = mulberry32(c.seed * 7919 + i * 104729);
    const b = this.breath(i) * this.ampMod[i];
    const cx = WIDTH * 0.5 + this.dx[i] + this.burstX[i];
    const cy = HEIGHT * 0.6 + this.dy[i];
    const rx0 = WIDTH * 0.15,
      ry0 = HEIGHT * 0.27;
    const rx = rx0 * (1 + 0.35 * c.amplitude * b);
    const ry = ry0 * (1 + c.amplitude * b);
    const hx = WIDTH * 0.5 + this.dx[i] + this.burstX[i] * 0.8;
    const hy = HEIGHT * 0.6 - ry0 - HEIGHT * 0.1 + this.dy[i];
    const hr = HEIGHT * 0.11;
    const ly = HEIGHT * 0.6 + ry0 * 0.95 + this.dy[i];
    const flick = c.flicker * Math.sin(i * 0.9) + c.flicker * 0.5 * gauss(rand);
    const lift = 10 * c.amplitude * b; // chest rises toward the light
    for (let y = ya; y < yb; y++) {
      for (let x = xa; x < xb; x++) {
        // blanket: soft blue with diagonal weave
        const weave = Math.sin((x + y) / 6) * 0.5 + 0.5;
        let r = 150 + 18 * weave,
          g = 172 + 16 * weave,
          bl = 205 + 12 * weave;
        // arms
        const vig = 1 - 0.35 * ((x / WIDTH - 0.5) ** 2 + (y / HEIGHT - 0.5) ** 2);
        r *= vig;
        g *= vig;
        bl *= vig;
        // swaddled legs
        const lx = (x - cx) / (rx0 * 0.95),
          lyy = (y - ly) / (ry0 * 0.45);
        const legs = 1 - smooth(0.95, 1.05, Math.sqrt(lx * lx + lyy * lyy));
        if (legs > 0) {
          const fold = 0.92 + 0.08 * Math.sin((x - cx) / 3.2);
          r = r * (1 - legs) + 238 * fold * legs;
          g = g * (1 - legs) + 232 * fold * legs;
          bl = bl * (1 - legs) + 222 * fold * legs;
        }
        const ex = (x - cx) / (rx * 1.75),
          ey = (y - (cy - ry0 * 0.35)) / (ry0 * 0.24);
        const armD = Math.sqrt(ex * ex + ey * ey);
        const arm = 1 - smooth(0.96, 1.04, armD);
        if (arm > 0) {
          r = r * (1 - arm) + 232 * arm;
          g = g * (1 - arm) + 186 * arm;
          bl = bl * (1 - arm) + 160 * arm;
        }
        // head
        const hd = Math.hypot(x - hx, y - hy) / hr;
        const head = 1 - smooth(0.95, 1.05, hd);
        if (head > 0) {
          const shade = 1 - 0.18 * hd;
          r = r * (1 - head) + 236 * shade * head;
          g = g * (1 - head) + 190 * shade * head;
          bl = bl * (1 - head) + 165 * shade * head;
        }
        // torso in a striped onesie; stripes stretch with the chest
        const u = (x - cx) / rx,
          v = (y - cy) / ry;
        const d = Math.sqrt(u * u + v * v);
        const body = 1 - smooth(0.97, 1.03, d);
        if (body > 0) {
          const stripe = Math.sin(v * Math.PI * 4.5) * 0.5 + 0.5;
          const shade = 1 - 0.22 * d * d + lift * (1 - d);
          const br = (240 - 34 * stripe) * shade,
            bg = (158 - 34 * stripe) * shade,
            bb = (128 - 28 * stripe) * shade;
          r = r * (1 - body) + br * body;
          g = g * (1 - body) + bg * body;
          bl = bl * (1 - body) + bb * body;
        }
        const n = c.noise * gauss(rand) + flick;
        const k = (y * WIDTH + x) * 4;
        out[k] = r + n;
        out[k + 1] = g + n;
        out[k + 2] = bl + n;
        out[k + 3] = 255;
      }
    }
    return out;
  }
}

/** Random clip conditions for benchmarking and training (seeded). */
export function randomCondition(seed: number, difficulty: "mixed" | "clean" = "mixed"): Partial<SynthConfig> {
  const r = mulberry32(seed);
  const rateBpm = 20 + r() * 60; // 20-80 breaths/min
  if (difficulty === "clean") {
    return { rateBpm, seed, seconds: 30, amplitude: 0.03 + r() * 0.02, noise: 2 + r() * 2, jitter: 0.05, flicker: 1, bursts: 0 };
  }
  const hard = r();
  return {
    rateBpm,
    seed,
    seconds: [20, 30, 45, 60][Math.floor(r() * 4)],
    amplitude: hard > 0.9 ? r() * 0.004 : 0.003 + r() * 0.045,
    noise: 2 + r() * 22,
    jitter: 0.05 + (hard > 0.7 ? r() * 2 : r() * 0.2),
    flicker: r() * 6,
    bursts: hard > 0.6 ? 1 + Math.floor(r() * 4) : 0,
    variability: r() * 0.15,
  };
}
