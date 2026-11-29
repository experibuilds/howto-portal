"use client";
import { useState, useTransition } from "react";
import { rollback } from "../actions";

export default function Undo({ id }: { id: number }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="whitespace-nowrap">
      <button className="rounded-full border border-line px-3 py-1 text-xs hover:bg-slate-2" disabled={pending}
        onClick={() => { if (confirm("Undo this change?")) start(async () => { const r = await rollback(id); setMsg(r.ok ? "undone" : r.error); }); }}>
        Undo
      </button>
      {msg && <span className={`ml-2 text-xs ${msg === "undone" ? "text-fair" : "text-bad"}`}>{msg}</span>}
    </span>
  );
}
