import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/supabase/server";
import SignOut from "./sign-out";
import NavLinks from "./nav-links";

export const dynamic = "force-dynamic";


export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await currentAdmin();
  if (!admin) redirect("/login?denied=1");
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-line bg-night/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3">
          <Link href="/admin" className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-paper"><span className="h-2 w-2 rounded-full bg-lantern" /></span>
            <span className="font-display text-lg font-extrabold">howto admin</span>
          </Link>
          <NavLinks />
          <div className="ml-auto flex items-center gap-3 text-sm text-muted">
            <span className="hidden sm:inline">{admin.email}</span>
            <SignOut />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-5 py-8">{children}</main>
    </div>
  );
}
