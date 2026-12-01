"use client";
import PendingLink from "@/components/pending-link";
import { usePathname } from "next/navigation";

const NAV = [
  ["/admin", "Dashboard"],
  ["/admin/queries", "Questions"],
  ["/admin/accounts", "Accounts"],
  ["/admin/sources", "Sources"],
  ["/admin/settings", "Settings"],
  ["/admin/history", "History"],
  ["/admin/waitlist", "Waitlist"],
] as const;

export default function NavLinks() {
  const path = usePathname();
  return (
    <nav className="-mx-1 flex gap-1 overflow-x-auto text-sm" aria-label="Admin">
      {NAV.map(([href, label]) => {
        const on = href === "/admin" ? path === "/admin" : path.startsWith(href);
        return (
          <PendingLink key={href} href={href} current={on}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 transition-colors ${on ? "bg-slate-2 text-paper" : "text-soft hover:bg-slate hover:text-paper"}`}>
            {label}
          </PendingLink>
        );
      })}
    </nav>
  );
}
