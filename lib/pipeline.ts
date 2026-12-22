import { analyzeSignal, type Analysis } from "./analyze";
import { extractMotion, rgbaToGrey, sampleRoi, type Roi } from "./motion";
import { HEIGHT, SynthClip, WIDTH, type SynthConfig } from "./synth";

/** Render a synthetic clip and pass it through exactly the same path as camera frames. */
export function clipFrames(clip: SynthClip, roi: Roi = SynthClip.roi()): Float32Array[] {
  const buf = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  const frames: Float32Array[] = [];
  for (let i = 0; i < clip.frames; i++) {
    clip.renderRGBA(i, buf, roi);
    frames.push(sampleRoi(rgbaToGrey(buf), WIDTH, HEIGHT, roi));
  }
  return frames;
}

export function analyzeClip(cfg: Partial<SynthConfig>, roi?: Roi): { clip: SynthClip; analysis: Analysis; explained: number } {
  const clip = new SynthClip(cfg);
  const m = extractMotion(clipFrames(clip, roi), clip.cfg.fps);
  return { clip, analysis: analyzeSignal(m.signal, clip.cfg.fps, m.explained), explained: m.explained };
}
