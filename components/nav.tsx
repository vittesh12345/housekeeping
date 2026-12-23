"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function Nav({ open }: { open: number }) {
  const path = usePathname();
  const links = [["/", "Overview"], ["/review", "Review"], ["/houses", "Houses"], ["/rules", "Rules"]];
  return (
    <nav className="nav" aria-label="Main">
      {links.map(([href, label]) => (
        <Link key={href} href={href} aria-current={(href === "/" ? path === "/" : path.startsWith(href)) ? "page" : undefined}>
          {label}{href === "/review" && open > 0 && <b aria-label={`${open} open questions`}>{open}</b>}
        </Link>
      ))}
    </nav>
  );
}
