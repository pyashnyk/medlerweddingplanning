"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES = [
  { href: "/guests", label: "Guests" },
  { href: "/budget", label: "Budget" },
  { href: "/venue", label: "Venue" },
];
const LATER = ["Wedding day"];

export function MainNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="order-last flex w-full gap-5 overflow-x-auto text-sm sm:order-none sm:w-auto">
      {PAGES.map((p) => {
        const here = path.startsWith(p.href);
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={here ? "page" : undefined}
            className={`border-b-2 py-2 ${here ? "border-gold-light font-semibold" : "border-transparent"}`}
          >
            {p.label}
          </Link>
        );
      })}
      {LATER.map((label) => (
        <span key={label} className="whitespace-nowrap py-2 text-white/65" title="Coming in a later step">
          {label}
        </span>
      ))}
    </nav>
  );
}
