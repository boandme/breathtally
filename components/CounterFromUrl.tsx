"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Counter } from "./Counter";

function Inner() {
  const value = useSearchParams().get("source") ?? undefined;
  return <Counter initialSource={value === "camera" || value === "file" || value === "demo" ? value : undefined} />;
}

/** Counter, starting from the ?source= value in the URL when there is one. */
export function CounterFromUrl() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Inner />
    </Suspense>
  );
}
