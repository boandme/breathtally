import type { Metadata } from "next";
import { Trainer } from "@/components/Trainer";

export const metadata: Metadata = { title: "Practise counting · BreathTally" };

export default function PracticePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl font-bold tracking-tight">Practise counting breaths</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Simulated clips with a known breathing rate. Count, then see how far off you were and whether your count would
        have put the child on the right side of the WHO fast-breathing cut-off.
      </p>
      <div className="mt-6"><Trainer /></div>
    </div>
  );
}
