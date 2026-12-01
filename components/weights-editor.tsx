"use client";
import { useState, useTransition } from "react";
import { deleteRow, previewWeights, saveWeights } from "@/app/admin/actions";
import { DEFAULT_WEIGHTS, METRICS, weightImpact, type MetricKey } from "@/lib/settings-schema";
import { Impact, Stepper } from "./controls";

type W = Record<MetricKey, number>;
export type WeightRow = { id: number | null; region: string | null; intent: string | null; weights: Partial<W> };

const COLORS: Record<MetricKey, string> = { relevance: "#FFB547", price: "#5FD39A", trust: "#8E83FF", freshness: "#E9A3C9", distance: "#6EC3F4", completeness: "#B9B5AA" };

function normalize(w: Partial<W>): W {
  const full = { ...DEFAULT_WEIGHTS, ...w } as W;
  const sum = METRICS.reduce((a, m) => a + Math.max(0, full[m.key]), 0) || 1;
  return Object.fromEntries(METRICS.map((m) => [m.key, Math.round((Math.max(0, full[m.key]) / sum) * 100) / 100])) as W;
}

/** Move one weight; the others shrink or grow in proportion so the total stays exactly 100%. */
function setLinked(w: W, key: MetricKey, v: number): W {
  const target = Math.min(1, Math.max(0, Math.round(v * 100) / 100));
  const others = METRICS.map((m) => m.key).filter((k) => k !== key);
  const rest = others.reduce((a, k) => a + w[k], 0);
  const left = Math.round((1 - target) * 100);
  const next = { ...w, [key]: target } as W;
  // distribute `left` hundredths across the others in proportion (largest remainder → exact sum)
  const raw = others.map((k) => ({ k, x: rest > 0 ? (w[k] / rest) * left : left / others.length }));
  const floors = raw.map((r) => ({ ...r, f: Math.floor(r.x) }));
  let spare = left - floors.reduce((a, r) => a + r.f, 0);
  floors.sort((a, b) => (b.x - b.f) - (a.x - a.f)).forEach((r) => { if (spare > 0) { r.f++; spare--; } });
  for (const r of floors) next[r.k] = r.f / 100;
  return next;
}

const scopeLabel = (r: WeightRow, intents: Record<string, string>) =>
  `${r.region ? (r.region === "DE" ? "Germany" : r.region === "PK" ? "Pakistan" : r.region) : "All countries"} · ${r.intent ? intents[r.intent] ?? r.intent : "all intents"}`;

function Editor({ row, intents, onRemoved }: { row: WeightRow; intents: Record<string, string>; onRemoved?: () => void }) {
  const [saved, setSaved] = useState<W>(() => normalize(row.weights));
  const [w, setW] = useState<W>(saved);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [prev, setPrev] = useState<Awaited<ReturnType<typeof previewWeights>> | null>(null);
  const [pending, start] = useTransition();
  const dirty = METRICS.some((m) => Math.abs(w[m.key] - saved[m.key]) > 0.001);
  const isNew = row.id === null;
  const impacts = [...METRICS].sort((a, b) => Math.abs(w[b.key] - saved[b.key]) - Math.abs(w[a.key] - saved[a.key])).slice(0, 2).map((m) => weightImpact(m.key, saved[m.key], w[m.key])).filter(Boolean);

  return (
    <article className={`card flex flex-col gap-4 ${dirty || isNew ? "ring-1 ring-lantern/60" : ""}`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-extrabold">{scopeLabel(row, intents)}</h3>
        {!row.region && !row.intent && <span className="rounded-full bg-slate-2 px-3 py-1 text-xs text-soft">Default for everything</span>}
      </header>
      <div className="flex h-3 overflow-hidden rounded-full" aria-hidden>
        {METRICS.map((m) => <span key={m.key} style={{ width: `${w[m.key] * 100}%`, background: COLORS[m.key] }} className="transition-all" />)}
      </div>
      <div className="grid gap-x-8 gap-y-3 md:grid-cols-2">
        {METRICS.map((m) => (
          <div key={m.key} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-medium"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[m.key] }} />{m.label}</span>
              <span className="text-xs text-muted">{m.what}</span>
            </div>
            <div className="flex items-center gap-3">
              <input type="range" min={0} max={1} step={0.01} value={w[m.key]} aria-label={`${m.label} weight`}
                onChange={(e) => { setW(setLinked(w, m.key, Number(e.target.value))); setMsg(null); setPrev(null); }}
                className="lantern-range flex-1" style={{ ["--pos" as string]: `${w[m.key] * 100}%` }} />
              <Stepper value={w[m.key]} min={0} max={1} step={0.01} percent compact label={`${m.label} weight`} onChange={(v) => { setW(setLinked(w, m.key, v)); setPrev(null); }} />
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">Moving one slider rebalances the others so the total always stays 100%.</p>
      {impacts.map((t) => <Impact key={t} text={t} />)}
      {prev && ("error" in prev ? <Impact text={prev.error} tone="bad" /> : (
        <div className="rounded-xl bg-slate-2 px-4 py-3 text-sm">
          <span className="label mr-2">Preview</span>
          {prev.questions === 0 ? "No recent answers in this scope to test against." : <>On the last {prev.questions} answered questions here, the top pick would change for <b className="text-lantern">{prev.changed}</b>.</>}
          {prev.examples.length > 0 && <ul className="mt-2 flex flex-col gap-1 text-soft">{prev.examples.map((e, i) => <li key={i}>“{e.q}”: <s className="text-muted">{e.from}</s> → {e.to}</li>)}</ul>}
        </div>
      ))}
      <footer className="flex flex-wrap items-center gap-2">
        {(dirty || isNew) && (
          <>
            <button className="btn-ghost h-9 px-4 text-sm" disabled={pending} onClick={() => start(async () => setPrev(await previewWeights(row.region, row.intent, w, saved)))}>Preview on recent answers</button>
            <button className="btn-primary h-9 px-4 text-sm" disabled={pending} onClick={() => start(async () => {
              const r = await saveWeights(row.id, row.region, row.intent, w);
              if (r.ok) { setSaved(w); setMsg({ ok: true, text: "Saved. Undo any time in History." }); } else setMsg({ ok: false, text: r.error });
            })}>{isNew ? "Create" : "Save"}</button>
            {!isNew && <button className="btn-ghost h-9 px-4 text-sm" onClick={() => { setW(saved); setPrev(null); }}>Cancel</button>}
          </>
        )}
        {!isNew && (row.region || row.intent) && !dirty && (
          <button className="text-sm text-muted hover:text-bad" disabled={pending} onClick={() => {
            if (!confirm("Remove these weights? This scope will fall back to the broader weights. Undo in History.")) return;
            start(async () => { const r = await deleteRow("ranking_weights", { id: row.id! }, "/admin/settings"); if (r.ok) onRemoved?.(); else setMsg({ ok: false, text: r.error }); });
          }}>Remove scope</button>
        )}
        {msg && <span className={`text-sm ${msg.ok ? "text-fair" : "text-bad"}`}>{msg.text}</span>}
      </footer>
    </article>
  );
}

export default function WeightsEditor({ rows, intents, regions }: { rows: WeightRow[]; intents: Record<string, string>; regions: { value: string; label: string }[] }) {
  const [list, setList] = useState(rows);
  const [region, setRegion] = useState("");
  const [intent, setIntent] = useState("");
  const exists = list.some((r) => (r.region ?? "") === region && (r.intent ?? "") === intent);
  const effective = (reg: string, int: string) => {
    let best = list.find((r) => !r.region && !r.intent), rank = -1;
    for (const r of list) {
      if ((r.region && r.region !== reg) || (r.intent && r.intent !== int)) continue;
      const k = (r.region ? 2 : 0) + (r.intent ? 1 : 0);
      if (k > rank) { best = r; rank = k; }
    }
    return best?.weights ?? DEFAULT_WEIGHTS;
  };
  return (
    <div className="flex flex-col gap-4">
      {list.map((r) => <Editor key={r.id ?? `new-${r.region}-${r.intent}`} row={r} intents={intents} onRemoved={() => setList(list.filter((x) => x !== r))} />)}
      <div className="card flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <span className="label">Country</span>
          <select className="input h-10 w-44" value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">All countries</option>{regions.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <span className="label">Intent</span>
          <select className="input h-10 w-56" value={intent} onChange={(e) => setIntent(e.target.value)}>
            <option value="">All intents</option>{Object.entries(intents).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <button className="btn-ghost h-10" disabled={exists || (!region && !intent)}
          onClick={() => setList([...list, { id: null, region: region || null, intent: intent || null, weights: effective(region, intent) }])}>
          {exists ? "Already has weights" : "Add custom weights for this scope"}
        </button>
        <p className="basis-full text-xs text-muted">The most specific match wins: country + intent → intent → country → default. A new scope starts from the weights it uses today.</p>
      </div>
    </div>
  );
}
