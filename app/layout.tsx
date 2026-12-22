import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "BreathTally: a second count for every child's breathing",
  description:
    "Count a child's breathing rate from phone video, on the device, and cross-check it against your own tap count before you classify fast breathing.",
};

export const viewport: Viewport = { themeColor: "#0e6b62", width: "device-width", initialScale: 1 };

function Logo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className="h-7 w-7">
      <rect width="32" height="32" rx="8" fill="#0e6b62" />
      <path d="M4 17h5l2.5-6 4 12 3-9 2 3H28" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 bg-white px-3 py-2 rounded">
          Skip to content
        </a>
        <header className="border-b border-line bg-white/90 backdrop-blur sticky top-0 z-20">
          <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
            <Link href="/" className="flex items-center gap-2 font-semibold text-lg tracking-tight">
              <Logo />
              BreathTally
            </Link>
            <ul className="flex items-center gap-1 text-sm sm:gap-2 sm:text-base">
              <li><Link className="rounded-md px-2 py-1.5 hover:bg-brand-soft sm:px-3" href="/count">Count</Link></li>
              <li><Link className="rounded-md px-2 py-1.5 hover:bg-brand-soft sm:px-3" href="/practice">Practice</Link></li>
              <li><Link className="rounded-md px-2 py-1.5 hover:bg-brand-soft sm:px-3" href="/method">Method</Link></li>
            </ul>
          </nav>
        </header>
        <main id="main" className="flex-1">{children}</main>
        <footer className="border-t border-line bg-white">
          <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted space-y-1">
            <p>
              BreathTally is an educational prototype, not a medical device. Video is processed on this device and never
              uploaded; only the extracted motion numbers are sent for analysis.
            </p>
            <p>
              Fast-breathing reference cut-offs: WHO Integrated Management of Childhood Illness (IMCI) chart booklet.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
