"use client";
import { useRouter } from "next/navigation";
import { signOut } from "./actions";

export default function SignOut() {
  const router = useRouter();
  return (
    <button className="rounded-full border border-line px-3 py-1.5 hover:bg-slate" onClick={async () => { await signOut(); router.replace("/login"); }}>
      Sign out
    </button>
  );
}
