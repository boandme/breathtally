import Link from "next/link";
import { HeroDemo } from "@/components/HeroDemo";
import { Notice } from "@/components/Notice";

const steps = [
  { n: "1", t: "Frame the chest", d: "Film the child's chest and belly with the phone camera, or open a clip you recorded. Drag a box over the part that moves." },
  { n: "2", t: "Count as you always do", d: "Tap the big button once for every breath you see, for up to a minute. BreathTally watches the same minute." },
  { n: "3", t: "Two counts, compared", d: "On-device computer vision turns the motion into a breathing signal and estimates the rate. A trained quality model refuses noisy clips." },
  { n: "4", t: "Recount if they disagree", d: "If your count and the video differ by more than 5 breaths per minute, you are asked to recount. If they agree, you see the rate next to the WHO reference cut-off." },
];

export default function Home() {
  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-2 md:py-16">
        <div>
          <p className="mb-3 inline-block rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand-dark">
            For community health workers and the people who train them
          </p>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            A second count for every child&rsquo;s breathing.
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-muted">
            In much of the world, whether a coughing child gets treated for pneumonia comes down to one number: breaths
            counted by eye over a minute. BreathTally watches the same minute through the phone camera, counts on the
            device, and tells you when your count and the video disagree.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/count?source=demo" className="rounded-lg bg-brand px-5 py-3 font-semibold text-white hover:bg-brand-dark">
              Try it with a demo clip
            </Link>
            <Link href="/practice" className="rounded-lg border border-line bg-white px-5 py-3 font-semibold hover:border-brand">
              Practise counting
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted">Video stays on your device. No account, no install.</p>
        </div>
        <HeroDemo />
      </section>

      <section aria-labelledby="why" className="border-y border-line bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h2 id="why" className="text-2xl font-bold tracking-tight">Why the count matters</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            <div>
              <p className="tabular text-4xl font-bold text-brand">740,180</p>
              <p className="mt-2 text-muted">
                children under 5 died of pneumonia in 2019, 14% of all deaths at that age.{" "}
                <a className="underline" href="https://www.who.int/news-room/fact-sheets/detail/pneumonia">WHO</a>
              </p>
            </div>
            <div>
              <p className="text-4xl font-bold text-brand">1 minute</p>
              <p className="mt-2 text-muted">
                is how long WHO guidance asks a health worker to count breaths. Fast breathing or chest indrawing is how
                pneumonia is diagnosed in a child with cough.{" "}
                <a className="underline" href="https://www.who.int/news-room/fact-sheets/detail/pneumonia">WHO</a>
              </p>
            </div>
            <div>
              <p className="tabular text-4xl font-bold text-brand">60 · 50 · 40</p>
              <p className="mt-2 text-muted">
                breaths per minute are the fast-breathing cut-offs for under 2 months, 2 to 12 months, and 1 to 5 years.
                Miss five breaths and the classification can flip.{" "}
                <a className="underline" href="https://www.afro.who.int/sites/default/files/2017-06/chartbooklet.pdf">WHO IMCI</a>
              </p>
            </div>
          </div>
          <blockquote className="mt-8 border-l-4 border-brand pl-4 text-muted">
            &ldquo;Inaccurate RR assessments are common and can result in misdiagnosis of suspected pneumonia.&rdquo;
            <footer className="mt-1 text-sm">
              Stratil et al., Journal of Tropical Pediatrics, 2021.{" "}
              <a className="underline" href="https://pmc.ncbi.nlm.nih.gov/articles/PMC8201841">Read the study</a>
            </footer>
          </blockquote>
        </div>
      </section>

      <section aria-labelledby="how" className="mx-auto max-w-6xl px-4 py-12">
        <h2 id="how" className="text-2xl font-bold tracking-tight">How it works</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-4">
          {steps.map((s) => (
            <li key={s.n} className="rounded-xl border border-line bg-white p-5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">{s.n}</span>
              <h3 className="mt-3 font-semibold">{s.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.d}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[
            ["It can say \u201cI don\u2019t know\u201d", "A crying, wriggling child or a shaking camera produces a messy signal. Instead of guessing, BreathTally explains why it won't give a number."],
            ["It shows its work", "Every result comes with the breathing waveform, the breaths it detected and your taps on the same timeline, so you can see what was counted."],
            ["It keeps the video private", "Frames are reduced to a 24 \u00d7 24 grid of brightness values on the phone. Only that motion signal is analysed on the server; no image ever leaves the device."],
          ].map(([t, d]) => (
            <div key={t} className="rounded-xl bg-brand-soft p-5">
              <h3 className="font-semibold text-brand-dark">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink/80">{d}</p>
            </div>
          ))}
        </div>
        <div className="mt-10"><Notice /></div>
      </section>
    </>
  );
}
