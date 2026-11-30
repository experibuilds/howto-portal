"use client";
import { useState, useTransition } from "react";
import { adminRename, setPlan, setUsernameLock } from "../../actions";

const PLAN_HELP: Record<string, string> = {
  free: "Normal free account (uses the free-plan daily limit).",
  tester: "Friends testing the app: more questions per day.",
  untrusted: "Answers still work, but their feedback never teaches the engine.",
  blocked: "No answers at all.",
};

export default function ActionsPanel({ userId, username, locked, plan, daily, freeLimit }: {
  userId: string; username: string | null; locked: boolean; plan: string; daily: number | null; freeLimit: number;
}) {
  const [name, setName] = useState(username ?? "");
  const [p, setP] = useState(plan);
  const [d, setD] = useState<number>(daily ?? (plan === "tester" ? 20 : freeLimit));
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) =>
    start(async () => { const r = await fn(); setMsg(r.ok ? ok : `Not saved: ${r.error}`); });

  return (
    <div className="card flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <span className="label">Rename (ignores the cooldown)</span>
        <div className="flex gap-2">
          <input className="input h-10" value={name} maxLength={20} onChange={(e) => setName(e.target.value.replace(/\s/g, ""))} />
          <button className="btn-ghost h-10" disabled={pending || !name || name === username} onClick={() => run(() => adminRename(userId, name), "Renamed.")}>Rename</button>
        </div>
        <label className="flex items-center gap-2 text-sm text-soft">
          <input type="checkbox" checked={locked} disabled={pending} onChange={(e) => run(() => setUsernameLock(userId, e.target.checked), e.target.checked ? "Username locked." : "Username unlocked.")} />
          Lock username (the user can’t change it)
        </label>
      </div>
      <div className="flex flex-col gap-2">
        <span className="label">Plan</span>
        <div className="flex flex-wrap gap-1">
          {Object.keys(PLAN_HELP).map((k) => (
            <button key={k} onClick={() => setP(k)} className={`rounded-full px-3 py-1.5 text-sm ${p === k ? (k === "blocked" || k === "untrusted" ? "bg-bad text-night" : "bg-lantern text-night") : "border border-line text-soft hover:bg-slate-2"}`}>{k}</button>
          ))}
        </div>
        <p className="text-xs text-muted">{PLAN_HELP[p]}</p>
        {p !== "blocked" && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-soft">Questions per day: <b className="font-mono text-lantern">{d}</b> <span className="text-muted">(free plan default {freeLimit})</span></span>
            <input type="range" min={0} max={100} step={1} value={d} onChange={(e) => setD(Number(e.target.value))} className="accent-[#FFB547]" />
            <span className="text-xs text-muted">{d === 0 ? "0 = can’t ask anything" : `${d} fresh answers a day; history reopens and cached answers stay free`}</span>
          </label>
        )}
        <button className="btn-primary h-10 self-start" disabled={pending}
          onClick={() => run(() => setPlan(userId, p, p === "free" && d === freeLimit ? null : d), "Plan saved.")}>Save plan</button>
      </div>
      {msg && <p className="text-sm text-soft">{msg}</p>}
    </div>
  );
}
