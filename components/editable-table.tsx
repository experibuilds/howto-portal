"use client";
import { useState, useTransition } from "react";
import { deleteRow, insertRow, updateRow } from "@/app/admin/actions";

export type Col = {
  key: string;
  label?: string;
  type?: "text" | "number" | "bool" | "json" | "select" | "textarea" | "readonly";
  options?: string[];
  width?: string;
};

type Row = Record<string, unknown>;

function toInput(v: unknown, type: Col["type"]): string {
  if (type === "json") return JSON.stringify(v ?? null);
  if (v === null || v === undefined) return "";
  return String(v);
}

function fromInput(s: string, type: Col["type"]): unknown {
  if (type === "number") return s === "" ? null : Number(s);
  if (type === "bool") return s === "true";
  if (type === "json") return JSON.parse(s);
  return s === "" ? null : s;
}

function RowEditor({ row, cols, table, keys, path, allowDelete }: { row: Row; cols: Col[]; table: string; keys: string[]; path: string; allowDelete: boolean }) {
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(cols.map((c) => [c.key, toInput(row[c.key], c.type)])));
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dirty = cols.some((c) => c.type !== "readonly" && draft[c.key] !== toInput(row[c.key], c.type));
  const match = Object.fromEntries(keys.map((k) => [k, row[k] as string | number]));

  function save() {
    setMsg(null);
    let patch: Row;
    try {
      patch = Object.fromEntries(cols.filter((c) => c.type !== "readonly" && draft[c.key] !== toInput(row[c.key], c.type)).map((c) => [c.key, fromInput(draft[c.key], c.type)]));
    } catch {
      setMsg("invalid JSON");
      return;
    }
    start(async () => {
      const r = await updateRow(table, match, patch, path);
      setMsg(r.ok ? "saved" : r.error);
    });
  }

  function remove() {
    if (!confirm("Delete this row? You can undo it from History.")) return;
    start(async () => {
      const r = await deleteRow(table, match, path);
      setMsg(r.ok ? "deleted" : r.error);
    });
  }

  return (
    <tr className={dirty ? "bg-slate-2/60" : undefined}>
      {cols.map((c) => (
        <td key={c.key} style={{ width: c.width }}>
          {c.type === "readonly" ? (
            <span className="font-mono text-xs text-soft">{toInput(row[c.key], "text")}</span>
          ) : c.type === "bool" ? (
            <select aria-label={c.label ?? c.key} className="input h-9" value={draft[c.key]} onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })}>
              <option value="true">on</option><option value="false">off</option>
            </select>
          ) : c.type === "select" ? (
            <select aria-label={c.label ?? c.key} className="input h-9" value={draft[c.key]} onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })}>
              {c.options!.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          ) : c.type === "textarea" || c.type === "json" ? (
            <textarea aria-label={c.label ?? c.key} rows={c.type === "textarea" ? 5 : 2} className="input h-auto min-h-9 py-2 font-mono text-xs" value={draft[c.key]} onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })} />
          ) : (
            <input aria-label={c.label ?? c.key} className="input h-9" type={c.type === "number" ? "number" : "text"} step="any" value={draft[c.key]} onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })} />
          )}
        </td>
      ))}
      <td className="whitespace-nowrap">
        <button className="rounded-full bg-lantern px-3 py-1.5 text-xs font-semibold text-night disabled:opacity-30" disabled={!dirty || pending} onClick={save}>Save</button>
        {allowDelete && <button className="ml-1 rounded-full border border-line px-3 py-1.5 text-xs hover:bg-slate-2" disabled={pending} onClick={remove}>Delete</button>}
        {msg && <div className={`mt-1 text-xs ${msg === "saved" || msg === "deleted" ? "text-fair" : "text-bad"}`}>{msg}</div>}
      </td>
    </tr>
  );
}

export function AddRow({ cols, table, path, defaults = {} }: { cols: Col[]; table: string; path: string; defaults?: Row }) {
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(cols.map((c) => [c.key, toInput(defaults[c.key] ?? (c.type === "json" ? [] : ""), c.type)])));
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  function add(e: React.FormEvent) {
    e.preventDefault();
    let row: Row;
    try {
      row = Object.fromEntries(cols.map((c) => [c.key, fromInput(draft[c.key], c.type)]));
    } catch {
      setMsg("invalid JSON");
      return;
    }
    start(async () => {
      const r = await insertRow(table, row, path);
      setMsg(r.ok ? "added" : r.error);
    });
  }
  return (
    <form onSubmit={add} className="card mt-4 flex flex-wrap items-end gap-3">
      {cols.map((c) => (
        <label key={c.key} className="flex min-w-[140px] flex-1 flex-col gap-1">
          <span className="label">{c.label ?? c.key}</span>
          {c.type === "select" || c.type === "bool" ? (
            <select className="input h-10" value={draft[c.key]} onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })}>
              {(c.type === "bool" ? ["true", "false"] : c.options!).map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          ) : (
            <input className="input h-10" value={draft[c.key]} onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })} />
          )}
        </label>
      ))}
      <button className="btn-primary h-10" disabled={pending}>Add</button>
      {msg && <span className={`text-sm ${msg === "added" ? "text-fair" : "text-bad"}`}>{msg}</span>}
    </form>
  );
}

export default function EditableTable({ rows, cols, table, keys, path, allowDelete = false }: { rows: Row[]; cols: Col[]; table: string; keys: string[]; path: string; allowDelete?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-3xl border border-line">
      <table className="table">
        <thead><tr>{cols.map((c) => <th key={c.key}>{c.label ?? c.key}</th>)}<th /></tr></thead>
        <tbody>
          {rows.map((r) => <RowEditor key={keys.map((k) => String(r[k])).join("|")} row={r} cols={cols} table={table} keys={keys} path={path} allowDelete={allowDelete} />)}
        </tbody>
      </table>
      {rows.length === 0 && <p className="p-6 text-center text-muted">Nothing here yet.</p>}
    </div>
  );
}
