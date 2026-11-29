"use client";
import { useState, useTransition } from "react";
import { runLearner } from "./actions";

export default function RunLearner() {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-3">
      {msg && <span className="text-sm text-soft">{msg}</span>}
      <button className="btn-ghost" disabled={pending} onClick={() => start(async () => { const r = await runLearner(); setMsg(r.ok ? "Learning run finished" : r.error); })}>
        {pending ? "Running…" : "Run learning now"}
      </button>
    </div>
  );
}
