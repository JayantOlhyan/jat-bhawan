"use client";

import { SiteLogo } from "@/components/site/SiteLogo";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const ITEMS = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/donations", label: "Donations" },
  { href: "/admin/bookings", label: "Bookings" },
  { href: "/admin/news", label: "News" },
  { href: "/admin/committee", label: "Committee" },
  { href: "/admin/members", label: "Members" },
  { href: "/admin/membership", label: "Membership" },
  { href: "/admin/content", label: "Website text" },
  { href: "/admin/photos", label: "Photos" },
  { href: "/admin/invitations", label: "Invitations" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/password", label: "Password" },
];

export function AdminNav({ email }: { email: string }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  // On phones the sections scroll sideways: keep the current one in view.
  useEffect(() => {
    const nav = navRef.current;
    const cur = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && cur && nav.scrollWidth > nav.clientWidth) {
      const left = cur.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft;
      nav.scrollLeft = left - (nav.clientWidth - cur.offsetWidth) / 2;
    }
  }, [pathname]);
  return (
    <header className="border-b border-line bg-surface">
      {/* Phones: title and actions on one row, the sections as a single swipeable row under them.
          ≥ 1024px: everything on one wrapping row. */}
      <div className="container-site flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-1 py-2">
        <span className="mr-auto flex items-center gap-2 font-serif text-lg lg:mr-4"><SiteLogo size={32} />Jat Bhawan admin</span>
        <nav
          ref={navRef}
          aria-label="Admin"
          className="order-last -mx-(--gutter) flex w-[calc(100%+2*var(--gutter))] gap-1 overflow-x-auto px-(--gutter) pb-1 [scrollbar-width:thin] lg:order-none lg:mx-0 lg:w-auto lg:flex-1 lg:flex-wrap lg:overflow-visible lg:px-0 lg:pb-0"
        >
          {ITEMS.map((i) => {
            const active = i.href === "/admin" ? pathname === "/admin" : pathname === i.href || pathname.startsWith(`${i.href}/`);
            return (
              <Link
                key={i.href}
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-md px-3 whitespace-nowrap no-underline hover:bg-sand ${active ? "bg-sand font-semibold text-maroon" : "text-ink"}`}
              >
                {i.label}
              </Link>
            );
          })}
        </nav>
        <span className="max-w-full truncate text-sm text-ink-soft max-md:hidden">{email}</span>
        <a href="/hi" className="btn btn-quiet max-sm:px-3" target="_blank" rel="noopener">View site</a>
        <form method="post" action="/api/admin/logout">
          <button type="submit" className="btn btn-quiet max-sm:px-3">Sign out</button>
        </form>
      </div>
    </header>
  );
}
