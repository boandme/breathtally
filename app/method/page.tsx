import type { Metadata } from "next";
import bench from "@/lib/benchmark-results.json";
import model from "@/lib/quality-weights.json";
import report from "@/lib/quality-report.json";
import { Notice } from "@/components/Notice";
import { AGE_BANDS, AGREEMENT_BPM, IMCI_SOURCE } from "@/lib/imci";
import { BenchmarkTry } from "@/components/BenchmarkTry";

export const metadata: Metadata = { title: "Method and limits · BreathTally" };

const featureText: Record<string, string> = {
  peakShare: "Share of band power in the main rhythm",
  peakToNext: "Main rhythm vs. strongest competing rhythm",
  countAgreement: "Gap between rhythm estimate and breath-by-breath count",
  intervalCv: "Irregularity of breath-to-breath intervals",
  explained: "Coherence of motion across the box",
  seconds: "Length of the recording",
};

type Summary = Partial<Record<"clips" | "acceptedPct" | "maeAllBpm" | "maeAcceptedBpm" | "within3AcceptedPct" | "within5AcceptedPct" | "maeRejectedBpm" | "within3RejectedPct", number | null>>;

function BenchTable() {
  const rows: [string, Summary][] = [
    ["Clean clips", bench.clean as Summary],
    ["Mixed: noise, shake, movement, faint breathing", bench.mixed as Summary],
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-muted">
            <th className="py-2 font-medium">Test set</th>
            <th className="pr-3 font-medium">Clips</th>
            <th className="pr-3 font-medium">Given a number</th>
            <th className="pr-3 font-medium">Mean error, given</th>
            <th className="pr-3 font-medium">Within 3 /min, given</th>
            <th className="pr-3 font-medium">Mean error, refused</th>
          </tr>
        </thead>
        <tbody className="tabular">
          {rows.map(([name, s]) => (
            <tr key={name} className="border-b border-line">
              <td className="py-2 pr-2">{name}</td>
              <td className="pr-3">{s.clips ?? "\u2013"}</td>
              <td className="pr-3">{s.acceptedPct != null ? `${s.acceptedPct}%` : "\u2013"}</td>
              <td className="pr-3">{s.maeAcceptedBpm != null ? `${s.maeAcceptedBpm} /min` : "\u2013"}</td>
              <td className="pr-3">{s.within3AcceptedPct != null ? `${s.within3AcceptedPct}%` : "\u2013"}</td>
              <td className="pr-3">{s.maeRejectedBpm != null ? `${s.maeRejectedBpm} /min` : "\u2013"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function MethodPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 leading-relaxed">
      <h1 className="text-3xl font-bold tracking-tight">Method and limits</h1>
      <p className="mt-3 text-muted">How BreathTally turns a minute of video into a breathing rate, how it decides when not to answer, and what it has and has not been tested on.</p>

      <h2 className="mt-10 text-xl font-bold">1. From video to a motion signal (on the device)</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-5">
        <li>About 15 times a second, the part of the frame inside the box is shrunk to a 24 &times; 24 grid of brightness values. Nothing else is kept.</li>
        <li>Each frame&rsquo;s average brightness is removed, so lighting flicker and auto-exposure don&rsquo;t look like breathing.</li>
        <li>Every one of the 576 pixel time series is band-pass filtered to 0.2&ndash;1.8 Hz (12&ndash;108 breaths per minute) with a zero-phase Butterworth filter.</li>
        <li>Principal component analysis (power iteration) finds the single pattern of change shared by the most pixels. When a chest and belly rise and fall, that pattern is the breathing, wherever the edges and clothing folds happen to be.</li>
      </ol>

      <h2 className="mt-10 text-xl font-bold">2. From signal to a rate</h2>
      <p className="mt-3">
        The analysis (<code className="rounded bg-white px-1">/api/analyze</code> in the source) receives only that one-number-per-frame signal, never an image. Two independent estimates are made: the peak of a Hann-windowed periodogram (with sub-bin interpolation), and a breath-by-breath count of upward crossings with hysteresis. The spectral estimate is reported; the breath count is used as a check.
      </p>

      <h2 className="mt-10 text-xl font-bold">3. A learned quality gate that can refuse</h2>
      <p className="mt-3">
        A logistic-regression model predicts the probability that the estimate is within 3 breaths per minute of the truth. If that probability is below 50%, BreathTally gives no number and lists the reasons. It was trained on {report.trainedOn} synthetic clips with known rates and checked on {report.test.n} clips it never saw: {Math.round(report.test.accuracy * 100)}% of its accept/refuse decisions were right.
      </p>
      <table className="mt-4 w-full text-sm">
        <thead><tr className="border-b border-line text-left text-muted"><th className="py-2 font-medium">Feature</th><th className="pr-3 font-medium">Weight (standardised)</th></tr></thead>
        <tbody className="tabular">
          {model.features.map((f: string, i: number) => (
            <tr key={f} className="border-b border-line"><td className="py-2 pr-2">{featureText[f] ?? f}</td><td>{model.coef[i] > 0 ? "+" : ""}{model.coef[i].toFixed(2)}</td></tr>
          ))}
        </tbody>
      </table>

      <h2 className="mt-10 text-xl font-bold">4. Cross-check with the health worker&rsquo;s own count</h2>
      <p className="mt-3">
        The worker taps once per breath during the same recording. If the tap rate and the video estimate are more than {AGREEMENT_BPM} breaths per minute apart, BreathTally asks for a recount instead of picking one. When they agree, their average is shown next to the WHO reference cut-off for the child&rsquo;s age:
      </p>
      <ul className="mt-2 list-disc pl-5">
        {AGE_BANDS.map((b) => <li key={b.id}>{b.label}: {b.cutoff} breaths per minute or more</li>)}
      </ul>
      <p className="mt-2 text-sm text-muted">Source: <a className="underline" href={IMCI_SOURCE.url}>{IMCI_SOURCE.title}</a>.</p>
      <p className="mt-3">
        Every result ends with one next step. It asks for a recount when the counts disagree, when only one of them gave a number, or when a
        count shorter than a full minute lands within 5 breaths of the cut-off (WHO guidance counts for one minute). Otherwise it says what
        to record, reminds the worker that breathing rate is one sign among several in the IMCI chart, and offers a one-line summary to copy
        into a register. It never suggests a treatment.
      </p>

      <h2 className="mt-10 text-xl font-bold">5. Benchmark on synthetic clips</h2>
      <p className="mt-3">
        Simulated infants (20&ndash;80 breaths per minute) rendered frame by frame and pushed through exactly the same code as camera frames. None of these clips were used to train the quality gate. They are not recordings of real patients.
      </p>
      <div className="mt-4"><BenchTable /></div>
      <p className="mt-2 text-sm text-muted">Reproduce with <code>npm run benchmark</code>.</p>
      <BenchmarkTry />

      <h2 className="mt-10 text-xl font-bold">6. Limits</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5">
        <li>It has not been tested on recordings of real children. Synthetic clips are cleaner than a clinic: real babies cry, feed, and are wrapped in blankets. Clinical validation against expert video panels is the necessary next step.</li>
        <li>The camera must be still. A phone held by hand adds motion the quality gate will often (correctly) refuse.</li>
        <li>It counts breathing rate only. It does not look for chest indrawing, danger signs or anything else in a WHO assessment.</li>
        <li>Very shallow breathing, or a child mostly covered by a thick blanket, may not move enough pixels.</li>
      </ul>

      <h2 className="mt-10 text-xl font-bold">References</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">
        <li>World Health Organization. Pneumonia in children, fact sheet. <a className="underline" href="https://www.who.int/news-room/fact-sheets/detail/pneumonia">who.int</a></li>
        <li>World Health Organization. Integrated Management of Childhood Illness chart booklet (WHO AFRO edition). <a className="underline" href={IMCI_SOURCE.url}>afro.who.int</a></li>
        <li>Stratil AS et al. Evaluating the Interrater Agreement and Acceptability of a New Reference Tool for Assessing Respiratory Rate in Children under Five with Cough and/or Difficulty Breathing. J Trop Pediatr. 2021;67(2). <a className="underline" href="https://pmc.ncbi.nlm.nih.gov/articles/PMC8201841">PMC8201841</a></li>
      </ul>

      <div className="mt-10"><Notice /></div>
    </article>
  );
}
