"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function Waitlist() {
  const [email, setEmail] = useState("");
  const [region, setRegion] = useState("DE");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("busy");
    const { error } = await supabaseBrowser().from("waitlist").insert({ email: email.trim().toLowerCase(), region, lang: navigator.language.slice(0, 2) });
    // a duplicate email is fine: they're already on the list
    setState(!error || error.code === "23505" ? "done" : "error");
  }

  if (state === "done") {
    return <p className="rounded-2xl bg-slate px-5 py-4 text-soft">You’re on the list. We’ll email you once HowTo is in the stores.</p>;
  }
  return (
    <form onSubmit={submit} className="flex max-w-xl flex-wrap gap-2.5">
      <label htmlFor="email" className="sr-only">Email address</label>
      <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"
        className="input h-14 min-w-0 flex-[1_1_240px] rounded-full px-6 text-[17px]" />
      <label htmlFor="region" className="sr-only">Country</label>
      <select id="region" value={region} onChange={(e) => setRegion(e.target.value)} className="input h-14 w-auto rounded-full px-4">
        <option value="DE">Germany</option>
        <option value="PK">Pakistan</option>
      </select>
      <button type="submit" disabled={state === "busy"} className="btn-primary h-14 px-7 text-[17px]">Join the waitlist</button>
      {state === "error" && <p className="w-full text-sm text-bad">That didn’t work — please check the email and try again.</p>}
    </form>
  );
}
