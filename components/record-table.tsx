"use client";
// Editable list of config rows with real controls per column (replaces the old JSON table editor).
import { useState, useTransition } from "react";
import { deleteRow, insertRow, updateRow } from "@/app/admin/actions";
import { Chips, Stepper, Switch } from "./controls";

export type FieldCol =
  | { key: string; label: string; type: "readonly"; render?: "mono" | "domain" }
  | { key: string; label: string; type: "text"; placeholder?: string; width?: string; dir?: "rtl"; required?: boolean; pattern?: string; patternHint?: string }
  | { key: string; label: string; type: "number"; min: number; max: number; step: number; suffix?: string }
  | { key: string; label: string; type: "trust" }
  | { key: string; label: string; type: "bool"; onLabel?: string; offLabel?: string }
  | { key: string; label: string; type: "select"; options: { value: string; label: string }[] }
  | { key: string; label: string; type: "chips"; options?: string[]; placeholder?: string }
  | { key: string; label: string; type: "langs"; langs: string[] };

type Row = Record<string, unknown>;
const LANG: Record<string, string> = { en: "English", de: "Deutsch", ur: "اردو", roman_ur: "Roman Urdu" };
const eq = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function trustWord(v: number) {
  return v >= 0.85 ? "official / top" : v >= 0.7 ? "reliable" : v >= 0.5 ? "okay" : v >= 0.3 ? "weak" : "barely used";
}

function Cell({ col, value, onChange }: { col: FieldCol; value: unknown; onChange: (v: unknown) => void }) {
  switch (col.type) {
    case "readonly":
      return <span className={col.render === "mono" ? "font-mono text-xs text-soft" : "font-medium"}>{String(value ?? "–")}</span>;
    case "text":
      return <input className="input h-9" style={{ minWidth: col.width ?? "140px" }} dir={col.dir} value={String(value ?? "")} placeholder={col.placeholder} aria-label={col.label} onChange={(e) => onChange(e.target.value)} />;
    case "number":
      return <Stepper value={Number(value ?? col.min)} min={col.min} max={col.max} step={col.step} suffix={col.suffix} onChange={onChange} label={col.label} compact />;
    case "trust": {
      const v = Number(value ?? 0.5);
      return (
        <div className="flex min-w-[220px] items-center gap-2">
          <input type="range" min={0} max={1} step={0.05} value={v} aria-label={col.label} onChange={(e) => onChange(Number(e.target.value))}
            className="lantern-range flex-1" style={{ ["--pos" as string]: `${v * 100}%` }} />
          <span className="w-36 whitespace-nowrap text-right font-mono text-xs"><b className="text-paper">{Math.round(v * 100)}%</b> <span className="text-muted">{trustWord(v)}</span></span>
        </div>
      );
    }
    case "bool":
      return <Switch checked={Boolean(value)} onChange={onChange} label={col.label} onLabel={col.onLabel} offLabel={col.offLabel} />;
    case "select":
      return (
        <select className="input h-9 w-auto" value={String(value ?? "")} aria-label={col.label} onChange={(e) => onChange(e.target.value)}>
          {col.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    case "chips":
      return <div className="min-w-[220px] max-w-[320px]"><Chips value={(value as string[]) ?? []} onChange={onChange} options={col.options} placeholder={col.placeholder} label={col.label} /></div>;
    case "langs": {
      const m = (value ?? {}) as Record<string, string>;
      return (
        <div className="grid min-w-[320px] grid-cols-2 gap-1.5">
          {col.langs.map((l) => (
            <label key={l} className="flex items-center gap-1.5">
              <span className="w-8 shrink-0 font-mono text-[10px] uppercase text-muted" title={LANG[l]}>{l === "roman_ur" ? "rUR" : l}</span>
              <input className="input h-8 text-sm" dir={l === "ur" ? "rtl" : undefined} value={m[l] ?? ""} aria-label={`${col.label} (${LANG[l]})`}
                onChange={(e) => onChange({ ...m, [l]: e.target.value })} />
            </label>
          ))}
        </div>
      );
    }
  }
}

function validateRow(cols: FieldCol[], r: Row): string | null {
  for (const c of cols) {
    if (c.type === "text") {
      const v = String(r[c.key] ?? "").trim();
      if (c.required && !v) return `${c.label} is required.`;
      if (v && c.pattern && !new RegExp(c.pattern).test(v)) return `${c.label}: ${c.patternHint ?? "invalid"}.`;
    }
  }
  return null;
}

function clean(cols: FieldCol[], r: Row): Row {
  return Object.fromEntries(cols.filter((c) => c.type !== "readonly").map((c) => [c.key, c.type === "text" ? (String(r[c.key] ?? "").trim() || null) : r[c.key]]));
}

function RowEditor({ row, cols, table, keys, path, allowDelete }: { row: Row; cols: FieldCol[]; table: string; keys: string[]; path: string; allowDelete: boolean }) {
  const [saved, setSaved] = useState(row);
  const [draft, setDraft] = useState(row);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [gone, setGone] = useState(false);
  const [pending, start] = useTransition();
  const changed = cols.filter((c) => c.type !== "readonly" && !eq(draft[c.key], saved[c.key]));
  const match = Object.fromEntries(keys.map((k) => [k, saved[k] as string | number]));
  if (gone) return null;
  return (
    <tr className={changed.length ? "bg-lantern/[0.06]" : undefined}>
      {cols.map((c) => <td key={c.key} className="align-middle"><Cell col={c} value={draft[c.key]} onChange={(v) => { setDraft({ ...draft, [c.key]: v }); setMsg(null); }} /></td>)}
      <td className="whitespace-nowrap align-middle">
        {changed.length > 0 && (
          <>
            <button className="rounded-full bg-lantern px-3 py-1.5 text-xs font-semibold text-night disabled:opacity-40" disabled={pending} onClick={() => {
              const err = validateRow(cols, draft);
              if (err) return setMsg({ ok: false, text: err });
              const patch = clean(changed, draft);
              start(async () => { const r = await updateRow(table, match, patch, path); if (r.ok) { setSaved(draft); setMsg({ ok: true, text: "saved" }); } else setMsg({ ok: false, text: r.error }); });
            }}>Save</button>
            <button className="ml-1 rounded-full border border-line px-3 py-1.5 text-xs" onClick={() => setDraft(saved)}>Cancel</button>
          </>
        )}
        {allowDelete && changed.length === 0 && (
          <button className="rounded-full px-2 py-1.5 text-xs text-muted hover:text-bad" disabled={pending} onClick={() => {
            if (!confirm("Delete this row? You can undo it from History.")) return;
            start(async () => { const r = await deleteRow(table, match, path); if (r.ok) setGone(true); else setMsg({ ok: false, text: r.error }); });
          }}>Delete</button>
        )}
        {msg && <div className={`mt-1 text-xs ${msg.ok ? "text-fair" : "text-bad"}`}>{msg.text}</div>}
      </td>
    </tr>
  );
}

export function AddRecord({ cols, table, path, defaults = {}, title = "Add" }: { cols: FieldCol[]; table: string; path: string; defaults?: Row; title?: string }) {
  const [draft, setDraft] = useState<Row>(defaults);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="card flex flex-wrap items-end gap-4" onSubmit={(e) => {
      e.preventDefault();
      const err = validateRow(cols, draft);
      if (err) return setMsg({ ok: false, text: err });
      start(async () => { const r = await insertRow(table, { ...defaults, ...clean(cols, draft) }, path); if (r.ok) { setDraft(defaults); setMsg({ ok: true, text: "added" }); } else setMsg({ ok: false, text: r.error }); });
    }}>
      <span className="label basis-full">{title}</span>
      {cols.filter((c) => c.type !== "readonly").map((c) => (
        <label key={c.key} className="flex flex-col gap-1">
          <span className="text-xs text-soft">{c.label}</span>
          <Cell col={c} value={draft[c.key]} onChange={(v) => setDraft({ ...draft, [c.key]: v })} />
        </label>
      ))}
      <button className="btn-primary h-10" disabled={pending}>Add</button>
      {msg && <span className={`text-sm ${msg.ok ? "text-fair" : "text-bad"}`}>{msg.text}</span>}
    </form>
  );
}

export default function RecordTable({ rows, cols, table, keys, path, allowDelete = false, empty = "Nothing here yet." }: {
  rows: Row[]; cols: FieldCol[]; table: string; keys: string[]; path: string; allowDelete?: boolean; empty?: string;
}) {
  return (
    <div className="overflow-x-auto rounded-3xl border border-line">
      <table className="table">
        <thead><tr>{cols.map((c) => <th key={c.key}>{c.label}</th>)}<th /></tr></thead>
        <tbody>{rows.map((r) => <RowEditor key={keys.map((k) => String(r[k])).join("|")} row={r} cols={cols} table={table} keys={keys} path={path} allowDelete={allowDelete} />)}</tbody>
      </table>
      {rows.length === 0 && <p className="p-6 text-center text-muted">{empty}</p>}
    </div>
  );
}
