import type { Metadata } from "next";
import { CounterFromUrl } from "@/components/CounterFromUrl";

export const metadata: Metadata = { title: "Count breaths · BreathTally" };

export default function CountPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl font-bold tracking-tight">Count breaths</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Frame the chest and belly, choose the age, then tap once per breath while BreathTally watches the same minute.
      </p>
      <div className="mt-6">
        <CounterFromUrl />
      </div>
    </div>
  );
}
