export function Notice({ compact = false }: { compact?: boolean }) {
  return (
    <p
      role="note"
      className={`rounded-lg border border-warn/30 bg-warn-soft text-warn ${compact ? "px-3 py-2 text-xs" : "px-4 py-3 text-sm"}`}
    >
      <strong>Educational prototype, not a medical device and not medical advice.</strong> BreathTally has not been
      clinically validated. It does not diagnose pneumonia or any illness. Always assess and treat a child according to
      your national guidelines and training.
    </p>
  );
}
