type Props = { filtered: number[]; fs: number; onsets: number[]; taps: number[] };

/** Breathing waveform with detected breaths (teal ticks) and the user's taps (amber ticks). */
export function Waveform({ filtered, fs, onsets, taps }: Props) {
  const W = 800,
    H = 180,
    pad = 24;
  const n = filtered.length;
  const dur = n / fs || 1;
  const max = Math.max(1e-9, ...filtered.map(Math.abs));
  const x = (t: number) => pad + (t / dur) * (W - 2 * pad);
  const y = (v: number) => H / 2 - (v / max) * (H / 2 - 34);
  const pts = filtered.map((v, i) => `${x(i / fs).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const ticks = [];
  for (let s = 0; s <= dur; s += dur > 40 ? 10 : 5) ticks.push(s);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full" role="img" aria-label={`Breathing waveform over ${dur.toFixed(0)} seconds with ${onsets.length} detected breaths and ${taps.length} taps`}>
        <rect x={pad} y={8} width={W - 2 * pad} height={H - 16} fill="#f6f9fa" rx="6" />
        {ticks.map((s) => (
          <g key={s}>
            <line x1={x(s)} x2={x(s)} y1={8} y2={H - 8} stroke="#d9e3e8" />
            <text x={x(s)} y={H + 12} fontSize="12" textAnchor="middle" fill="#4a5d68">{s}s</text>
          </g>
        ))}
        <polyline points={pts} fill="none" stroke="#0e6b62" strokeWidth="2" strokeLinejoin="round" />
        {onsets.map((t, i) => (
          <line key={`o${i}`} x1={x(t)} x2={x(t)} y1={14} y2={28} stroke="#0e6b62" strokeWidth="3" strokeLinecap="round" />
        ))}
        {taps.map((t, i) => (
          <line key={`t${i}`} x1={x(t)} x2={x(t)} y1={H - 28} y2={H - 14} stroke="#d98a00" strokeWidth="3" strokeLinecap="round" />
        ))}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-4 text-sm text-muted">
        <span className="flex items-center gap-2"><span className="inline-block h-3 w-1 rounded bg-brand" /> breaths found in the video ({onsets.length})</span>
        <span className="flex items-center gap-2"><span className="inline-block h-3 w-1 rounded bg-[#d98a00]" /> your taps ({taps.length})</span>
      </figcaption>
    </figure>
  );
}
