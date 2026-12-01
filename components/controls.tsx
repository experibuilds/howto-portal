"use client";
// Lantern form controls. Every config value in the portal is edited through one of these — never raw JSON.
import { useState } from "react";

type NumProps = { value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string; percent?: boolean; suffix?: string };

function numFormat(percent?: boolean, suffix?: string, step = 1) {
  const decimals = (String(step).split(".")[1] ?? "").length;
  return (v: number) => (percent ? `${Math.round(v * 100)}%` : `${v.toLocaleString("en", { maximumFractionDigits: Math.max(decimals, 0) })}${suffix ? " " + suffix : ""}`);
}

export function Slider({ defaultValue, ...p }: NumProps & { defaultValue?: number }) {
  const { value, min, max, step, onChange, label } = p;
  const fmt = numFormat(p.percent, p.suffix, step);
  const pos = (v: number) => ((Math.min(max, Math.max(min, v)) - min) / (max - min || 1)) * 100;
  const decimals = (String(step).split(".")[1] ?? "").length;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="relative min-w-[200px] flex-1">
        <input aria-label={label} type="range" min={min} max={max} step={step} value={value}
          onChange={(e) => onChange(Number(Number(e.target.value).toFixed(decimals)))}
          className="lantern-range w-full" style={{ ["--pos" as string]: `${pos(value)}%` }} />
        {defaultValue != null && (
          <span title={`Default: ${fmt(defaultValue)}`} className="pointer-events-none absolute -bottom-0.5 h-2 w-0.5 -translate-x-1/2 rounded bg-muted" style={{ left: `${pos(defaultValue)}%` }} />
        )}
        <div className="mt-1 flex justify-between font-mono text-[11px] text-muted"><span>{fmt(min)}</span><span>{fmt(max)}</span></div>
      </div>
      <Stepper {...p} />
    </div>
  );
}

export function Stepper({ value, min, max, step, onChange, label, percent, suffix, compact }: NumProps & { compact?: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const decimals = (String(step).split(".")[1] ?? "").length;
  const clamp = (v: number) => Math.min(max, Math.max(min, Number(v.toFixed(decimals))));
  const fmt = numFormat(percent, undefined, step);
  const commit = () => {
    if (editing === null) return;
    const v = Number(editing.replace(/[%\s]/g, "").replace(/[^0-9.,-]/g, "").replace(",", "."));
    if (editing.trim() !== "" && Number.isFinite(v)) onChange(clamp(percent ? v / 100 : v));
    setEditing(null);
  };
  const btn = "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-lg leading-none hover:border-lantern disabled:opacity-30";
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" aria-label={`Decrease ${label}`} className={btn} disabled={value <= min} onClick={() => onChange(clamp(value - step))}>−</button>
      <input aria-label={label} inputMode="decimal" value={editing ?? fmt(value)}
        onFocus={(e) => { setEditing(String(percent ? Math.round(value * 100) : value)); requestAnimationFrame(() => e.target.select()); }}
        onChange={(e) => setEditing(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className={`h-9 ${compact ? "w-20" : "w-24"} rounded-xl border border-line bg-slate-2 text-center font-mono text-sm text-paper outline-none focus:border-lantern`} />
      <button type="button" aria-label={`Increase ${label}`} className={btn} disabled={value >= max} onClick={() => onChange(clamp(value + step))}>+</button>
      {suffix && <span className="ml-1 whitespace-nowrap font-mono text-xs text-muted">{suffix}</span>}
    </div>
  );
}

export function Switch({ checked, onChange, label, onLabel = "On", offLabel = "Off" }: { checked: boolean; onChange: (v: boolean) => void; label: string; onLabel?: string; offLabel?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className="group inline-flex items-center gap-3">
      <span className={`relative h-7 w-12 rounded-full transition-colors ${checked ? "bg-lantern" : "bg-line"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full transition-all ${checked ? "left-6 bg-night" : "left-1 bg-soft"}`} />
      </span>
      <span className={`text-sm font-medium ${checked ? "text-paper" : "text-soft"}`}>{checked ? onLabel : offLabel}</span>
    </button>
  );
}

export function Segmented({ value, options, onChange, label }: { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-full border border-line p-1">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`rounded-full px-4 py-1.5 text-sm transition-colors ${value === o.value ? "bg-lantern font-semibold text-night" : "text-soft hover:bg-slate-2 hover:text-paper"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Chips with add / remove. With `options`, adding picks from a fixed set; with `ordered`, chips can be moved. */
export function Chips({ value, onChange, options, ordered, placeholder = "Add…", label, validate, dir }: {
  value: string[]; onChange: (v: string[]) => void; options?: readonly string[]; ordered?: boolean; placeholder?: string; label: string;
  validate?: (s: string) => string | null; dir?: "rtl" | "ltr";
}) {
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const add = (raw: string) => {
    const s = raw.trim();
    if (!s) return;
    if (value.includes(s)) { setErr("Already in the list."); return; }
    const e = validate?.(s) ?? null;
    if (e) { setErr(e); return; }
    onChange([...value, s]); setDraft(""); setErr(null);
  };
  const move = (i: number, d: number) => { const n = [...value]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n); };
  const left = options?.filter((o) => !value.includes(o)) ?? [];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2" aria-label={label}>
        {value.map((c, i) => (
          <span key={c} dir={dir} className="inline-flex items-center gap-1 rounded-full border border-line bg-slate-2 py-1 pl-3 pr-1 text-sm">
            {ordered && <span className="mr-1 font-mono text-[11px] text-muted">{i + 1}</span>}
            {c}
            {ordered && i > 0 && <button type="button" aria-label={`Move ${c} earlier`} onClick={() => move(i, -1)} className="h-6 w-6 rounded-full text-muted hover:bg-line hover:text-paper">‹</button>}
            {ordered && i < value.length - 1 && <button type="button" aria-label={`Move ${c} later`} onClick={() => move(i, 1)} className="h-6 w-6 rounded-full text-muted hover:bg-line hover:text-paper">›</button>}
            <button type="button" aria-label={`Remove ${c}`} onClick={() => onChange(value.filter((x) => x !== c))} className="h-6 w-6 rounded-full text-muted hover:bg-bad/20 hover:text-bad">×</button>
          </span>
        ))}
        {value.length === 0 && <span className="text-sm text-muted">Empty</span>}
        {options ? (left.length > 3 ? (
          <select value="" aria-label={`Add to ${label}`} onChange={(e) => e.target.value && add(e.target.value)}
            className="h-8 rounded-full border border-dashed border-line bg-transparent px-3 text-sm text-soft outline-none hover:border-lantern focus:border-lantern">
            <option value="">+ add…</option>{left.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ) : left.map((o) => (
          <button key={o} type="button" onClick={() => add(o)} className="rounded-full border border-dashed border-line px-3 py-1 text-sm text-soft hover:border-lantern hover:text-paper">+ {o}</button>
        ))) : (
          <input value={draft} dir={dir} placeholder={placeholder} aria-label={`Add to ${label}`}
            onChange={(e) => { setDraft(e.target.value); setErr(null); }}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(draft); } }}
            onBlur={() => draft && add(draft)}
            className="h-8 min-w-[140px] flex-1 rounded-full border border-dashed border-line bg-transparent px-3 text-sm outline-none focus:border-lantern" />
        )}
      </div>
      {err && <span className="text-xs text-bad">{err}</span>}
    </div>
  );
}

export function Impact({ text, tone = "lantern" }: { text?: string | null; tone?: "lantern" | "bad" }) {
  if (!text) return null;
  return (
    <p className={`flex gap-2 text-sm ${tone === "bad" ? "text-bad" : "text-lantern"}`}>
      <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      <span>{text}</span>
    </p>
  );
}
