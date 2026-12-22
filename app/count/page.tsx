import type { Metadata } from "next";
import { Counter } from "@/components/Counter";

export const metadata: Metadata = { title: "Count breaths · BreathTally" };

export default async function CountPage({ searchParams }: { searchParams: Promise<{ source?: string }> }) {
  const { source } = await searchParams;
  const initial = source === "camera" || source === "file" || source === "demo" ? source : undefined;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl font-bold tracking-tight">Count breaths</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Frame the chest and belly, choose the age, then tap once per breath while BreathTally watches the same minute.
      </p>
      <div className="mt-6">
        <Counter initialSource={initial} />
      </div>
    </div>
  );
}
