import { NextResponse } from "next/server";
import { AGE_BANDS, AGREEMENT_BPM, IMCI_SOURCE } from "@/lib/imci";

export function GET() {
  return NextResponse.json({
    bands: AGE_BANDS,
    agreementBpm: AGREEMENT_BPM,
    note: "Reference cut-offs for fast breathing from WHO IMCI. Educational use only.",
    source: IMCI_SOURCE,
  });
}
