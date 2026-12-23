import "@fontsource-variable/libre-franklin";
import "@fontsource/zilla-slab/latin-600.css";
import "@fontsource/zilla-slab/latin-700.css";
import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/nav";
import { loadSnapshot } from "@/lib/store";

export const metadata: Metadata = {
  title: "Housekeeping: property data you can trust",
  description: "Import messy property files, see what was fixed, and decide the rest.",
};
export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  // If the database is down, still draw the frame and let the page show its own error.
  const open = await loadSnapshot().then((s) => s.items.length, () => 0);
  return (
    <html lang="en">
      <body>
        <header className="bar">
          <div className="bar-in">
            <Link href="/" className="brand">Housekeeping</Link>
            <Nav open={open} />
          </div>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
