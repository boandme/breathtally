"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { HEIGHT, SynthClip, WIDTH, type SynthConfig } from "@/lib/synth";

export type ClipCanvasHandle = { canvas: HTMLCanvasElement | null; restart: () => void; frameIndex: () => number };

/** Plays a synthetic clip into a canvas at its native frame rate, looping. */
export const ClipCanvas = forwardRef<ClipCanvasHandle, { config: Partial<SynthConfig>; className?: string; label: string; onFrame?: (i: number, clip: SynthClip) => void }>(
  function ClipCanvas({ config, className, label, onFrame }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const start = useRef(performance.now());
    const idx = useRef(0);
    const key = JSON.stringify(config);
    const onFrameRef = useRef(onFrame);
    onFrameRef.current = onFrame;

    useImperativeHandle(ref, () => ({
      get canvas() {
        return canvasRef.current;
      },
      restart: () => {
        start.current = performance.now();
      },
      frameIndex: () => idx.current,
    }));

    useEffect(() => {
      const clip = new SynthClip(JSON.parse(key));
      const ctx = canvasRef.current?.getContext("2d");
      if (!ctx) return;
      const img = ctx.createImageData(WIDTH, HEIGHT);
      let raf = 0;
      let last = -1;
      start.current = performance.now();
      const tick = () => {
        const t = (performance.now() - start.current) / 1000;
        const i = Math.floor(t * clip.cfg.fps) % clip.frames;
        if (i !== last) {
          clip.renderRGBA(i, img.data);
          ctx.putImageData(img, 0, 0);
          last = i;
          idx.current = i;
          onFrameRef.current?.(i, clip);
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }, [key]);

    return <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} role="img" aria-label={label} className={className} />;
  },
);
