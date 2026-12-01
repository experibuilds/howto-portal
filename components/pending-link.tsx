"use client";
// A link that shows it's loading the moment it's clicked (the portal must feel fast, #1).
import Link, { useLinkStatus } from "next/link";

function Dot() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={`ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-lantern align-middle transition-opacity ${pending ? "animate-pulse opacity-100" : "opacity-0"}`} />;
}

export default function PendingLink({ href, className, children, title, current }: { href: string; className?: string; children: React.ReactNode; title?: string; current?: boolean }) {
  return (
    <Link href={href} className={className} title={title} aria-current={current ? "page" : undefined}>
      {children}<Dot />
    </Link>
  );
}
