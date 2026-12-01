"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { previewSetting, saveSetting, undoChange } from "@/app/admin/actions";
import { defFor, formatValue, validate, type Json, type SettingDef } from "@/lib/settings-schema";
import { Chips, Impact, Segmented, Slider, Stepper, Switch } from "./controls";

const canon = (v: Json): Json => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon((v as Record<string, Json>)[k])])) : v);
const same = (a: Json, b: Json) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

function Control({ def, value, onChange, regionOptions }: { def: SettingDef; value: Json; onChange: (v: Json) => void; regionOptions?: { value: string; label: string }[] }) {
  const f = def.field;
  switch (f.type) {
    case "bool":
      return <Switch checked={Boolean(value)} onChange={onChange} label={def.label} onLabel={f.onLabel} offLabel={f.offLabel} />;
    case "number":
      return <Slider value={Number(value)} min={f.min} max={f.max} step={f.step} onChange={onChange} label={def.label}
        percent={f.unit === "percent"} suffix={f.suffix} defaultValue={typeof def.default === "number" ? def.default : undefined} />;
    case "choice":
      return <Segmented value={String(value)} options={f.optionsFrom === "regions" && regionOptions?.length ? regionOptions : f.options} onChange={onChange} label={def.label} />;
    case "list":
      return <Chips value={Array.isArray(value) ? (value as string[]) : []} onChange={onChange} options={f.options} ordered={f.ordered} placeholder={f.placeholder} label={def.label} />;
    case "text":
      return <input className="input" value={String(value ?? "")} maxLength={f.maxLength ?? 2000} onChange={(e) => onChange(e.target.value)} aria-label={def.label} />;
    case "map":
      return <MapControl def={def} value={value} onChange={onChange} />;
  }
}

function MapControl({ def, value, onChange }: { def: SettingDef; value: Json; onChange: (v: Json) => void }) {
  const f = def.field as Extract<SettingDef["field"], { type: "map" }>;
  const m = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, number>;
  const known = f.keys ?? [];
  const extra = Object.keys(m).filter((k) => !known.some((d) => d.key === k));
  const rows = [...known.filter((d) => d.key in m || !f.allowAdd), ...extra.map((k) => ({ key: k, label: k, hint: undefined as string | undefined }))];
  const missing = known.filter((d) => !(d.key in m) && f.allowAdd);
  const [newKey, setNewKey] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const set = (k: string, v: number) => onChange({ ...m, [k]: v });
  const remove = (k: string) => { const c = { ...m }; delete c[k]; onChange(c); };
  const add = (k: string) => {
    if (!k) return;
    if (k in m) return setErr("Already there.");
    if (f.keyPattern && !new RegExp(f.keyPattern).test(k)) return setErr(`Use ${f.keyHint ?? f.keyPattern}.`);
    const d = def.default as Record<string, number> | null;
    onChange({ ...m, [k]: d?.[k] ?? Math.max(f.min, Math.min(f.max, f.min === 0 ? f.step * 10 : f.min)) }); setNewKey(""); setErr(null);
  };
  const isDefaultKey = (k: string) => Boolean(def.default && typeof def.default === "object" && k in (def.default as object));
  return (
    <div className="flex flex-col divide-y divide-line/60 rounded-2xl border border-line">
      {rows.map((r) => (
        <div key={r.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div className="min-w-[180px] flex-1">
            <div className="text-sm font-medium">{r.label}</div>
            {r.hint && <div className="text-xs text-muted">{r.hint}</div>}
          </div>
          <Stepper value={Number(m[r.key] ?? 0)} min={f.min} max={f.max} step={f.step} onChange={(v) => set(r.key, v)} label={`${def.label}: ${r.label}`} suffix={f.suffix} compact />
          {f.allowAdd && !isDefaultKey(r.key) && (
            <button type="button" onClick={() => remove(r.key)} className="text-xs text-muted hover:text-bad" aria-label={`Remove ${r.key}`}>Remove</button>
          )}
        </div>
      ))}
      {f.allowAdd && (
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          {missing.map((d) => <button key={d.key} type="button" onClick={() => add(d.key)} className="rounded-full border border-dashed border-line px-3 py-1 text-sm text-soft hover:border-lantern">+ {d.label}</button>)}
          <input value={newKey} onChange={(e) => { setNewKey(e.target.value); setErr(null); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(newKey.trim()); } }}
            placeholder={`Add ${f.keyHint ?? "entry"}`} aria-label={`Add entry to ${def.label}`} className="h-8 w-56 rounded-full border border-dashed border-line bg-transparent px-3 text-sm outline-none focus:border-lantern" />
          <button type="button" onClick={() => add(newKey.trim())} className="text-sm text-lantern">Add</button>
          {err && <span className="text-xs text-bad">{err}</span>}
        </div>
      )}
    </div>
  );
}

export default function SettingCard({ k, value, description, regionOptions }: { k: string; value: Json; description?: string | null; regionOptions?: { value: string; label: string }[] }) {
  const def = useMemo(() => defFor(k, value, description), [k, value, description]);
  const [saved, setSaved] = useState<Json>(value);
  const [draft, setDraft] = useState<Json>(value);
  const [confirming, setConfirming] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [undoId, setUndoId] = useState<number | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => { setSaved(value); setDraft(value); }, [value]);
  const dirty = !same(draft, saved);
  const error = dirty ? validate(def, draft) : null;
  const impact = def.impact?.(draft, saved);
  const danger = def.danger?.(draft);
  const atDefault = same(draft, def.default);

  useEffect(() => {
    if (!dirty || error || !["queries_per_device_per_day", "open_web_fallback"].includes(k)) { setPreview(null); return; }
    const t = setTimeout(() => previewSetting(k, draft).then(setPreview), 450);
    return () => clearTimeout(t);
  }, [draft, dirty, error, k]);

  function save() {
    start(async () => {
      const r = await saveSetting(k, draft);
      if (r.ok) {
        setSaved(draft); setConfirming(false); setUndoId(r.historyId);
        setMsg({ tone: "ok", text: "Saved — live in the engine within a minute." });
      } else setMsg({ tone: "bad", text: r.error });
    });
  }
  function undo() {
    if (!undoId) return;
    start(async () => {
      const r = await undoChange(undoId);
      setMsg(r.ok ? { tone: "ok", text: "Undone." } : { tone: "bad", text: r.error });
      if (r.ok) setUndoId(null);
    });
  }

  return (
    <article id={k} className={`card flex scroll-mt-24 flex-col gap-4 transition-shadow ${dirty ? "ring-1 ring-lantern/60" : ""}`}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h3 className="font-display text-lg font-extrabold leading-tight">{def.label}</h3>
          <p className="mt-1 text-sm text-soft">{def.what}</p>
        </div>
        <span className="rounded-full bg-slate-2 px-3 py-1 font-mono text-xs text-soft" title="Current saved value">{formatValue(def, saved)}</span>
      </header>

      <Control def={def} value={draft} onChange={(v) => { setDraft(v); setMsg(null); setConfirming(false); }} regionOptions={regionOptions} />

      {(def.low || def.high) && def.field.type === "number" && (
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted"><span>{def.low}</span><span>{def.high}</span></div>
      )}
      {error ? <Impact text={error} tone="bad" /> : <Impact text={impact} />}
      {danger && !error && <Impact text={`Careful: ${danger}`} tone="bad" />}
      {preview && <p className="rounded-xl bg-slate-2 px-3 py-2 text-sm text-soft"><span className="label mr-2">Preview</span>{preview}</p>}

      <footer className="flex flex-wrap items-center gap-2">
        {dirty && !confirming && <button className="btn-primary h-9 px-4 text-sm" disabled={Boolean(error) || pending} onClick={() => setConfirming(true)}>Review change</button>}
        {dirty && confirming && (
          <>
            <span className="text-sm">Apply <b className="font-mono">{formatValue(def, saved)}</b> → <b className="font-mono text-lantern">{formatValue(def, draft)}</b>?</span>
            <button className="btn-primary h-9 px-4 text-sm" disabled={pending} onClick={save}>{pending ? "Saving…" : "Confirm"}</button>
          </>
        )}
        {dirty && <button className="btn-ghost h-9 px-4 text-sm" disabled={pending} onClick={() => { setDraft(saved); setConfirming(false); }}>Cancel</button>}
        {!atDefault && !dirty && !def.inferred && <button className="text-sm text-muted hover:text-paper" onClick={() => setDraft(def.default)}>Reset to default ({formatValue(def, def.default)})</button>}
        {msg && <span className={`text-sm ${msg.tone === "ok" ? "text-fair" : "text-bad"}`}>{msg.text}</span>}
        {undoId && <button className="text-sm text-lantern underline-offset-2 hover:underline" disabled={pending} onClick={undo}>Undo</button>}
        <details className="ml-auto text-xs text-muted">
          <summary className="cursor-pointer select-none hover:text-soft">Developer view</summary>
          <code className="mt-2 block max-w-[420px] break-all rounded-lg bg-night p-2 font-mono">{k} = {JSON.stringify(draft)}</code>
        </details>
      </footer>
    </article>
  );
}
