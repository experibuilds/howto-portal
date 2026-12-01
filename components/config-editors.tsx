"use client";
// Specialised editors: AI model chain, prompts, theme tokens, username blocklist.
import { useState, useTransition } from "react";
import { deleteRow, insertRow, reorderModels, resetPrompt, savePrompt, updateRow } from "@/app/admin/actions";
import { Impact, Segmented, Stepper, Switch } from "./controls";

const P = "/admin/settings";

// ── AI models ──
export type ModelRow = { id: number; role: string; provider: string; model: string; priority: number; enabled: boolean };
const ROLE: Record<string, { title: string; what: string }> = {
  fast: { title: "Understanding", what: "Reads the question (intent, city, budget, language) and writes the “Add details” questions. Speed matters most." },
  extract: { title: "Reading & picking", what: "Reads up to 16 results and writes the scored candidates and the “why”. Quality matters most." },
  vision: { title: "Photos", what: "Reads photos (not used by HowTo search yet)." },
};
const PROVIDER: Record<string, string> = { groq: "Groq · free, ~1 s", gemini: "Google Gemini · free, ~0.6 s", openrouter: "OpenRouter · free, ~8 s, 50/day" };

export function ModelsEditor({ rows }: { rows: ModelRow[] }) {
  const [list, setList] = useState(rows);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const roles = [...new Set(list.map((m) => m.role))].sort((a, b) => Object.keys(ROLE).indexOf(a) - Object.keys(ROLE).indexOf(b));
  const move = (role: string, i: number, d: number) => {
    const items = list.filter((m) => m.role === role).sort((a, b) => a.priority - b.priority);
    const [x] = items.splice(i, 1); items.splice(i + d, 0, x);
    const ids = items.map((m) => m.id);
    setList(list.map((m) => (m.role === role ? { ...m, priority: (ids.indexOf(m.id) + 1) * 10 } : m)));
    start(async () => { const r = await reorderModels(ids); setMsg(r.ok ? { ok: true, text: "Order saved." } : { ok: false, text: r.error }); });
  };
  const patch = (m: ModelRow, p: Partial<ModelRow>) => {
    setList(list.map((x) => (x.id === m.id ? { ...x, ...p } : x)));
    start(async () => { const r = await updateRow("models", { id: m.id }, p, P); setMsg(r.ok ? { ok: true, text: "Saved." } : { ok: false, text: r.error }); });
  };
  return (
    <div className="flex flex-col gap-4">
      {roles.map((role) => {
        const items = list.filter((m) => m.role === role).sort((a, b) => a.priority - b.priority);
        const live = items.filter((m) => m.enabled);
        return (
          <article key={role} className="card flex flex-col gap-3">
            <header>
              <h3 className="font-display text-lg font-extrabold">{ROLE[role]?.title ?? role}</h3>
              <p className="text-sm text-soft">{ROLE[role]?.what}</p>
            </header>
            <ol className="flex flex-col gap-2">
              {items.map((m, i) => (
                <ModelItem key={m.id} m={m} i={i} n={items.length} firstLive={live[0]?.id === m.id} onMove={(d) => move(role, i, d)} onPatch={(p) => patch(m, p)} disabled={pending} />
              ))}
            </ol>
            {live.length === 0 ? <Impact tone="bad" text="No model is on: every question that needs this step will fail." />
              : <Impact text={`Tries ${live.map((m) => m.model.split("/").pop()).join(" → ")}. The next one is used only when the one before fails or runs out of free quota.`} />}
          </article>
        );
      })}
      {msg && <span className={`text-sm ${msg.ok ? "text-fair" : "text-bad"}`}>{msg.text}</span>}
    </div>
  );
}

function ModelItem({ m, i, n, firstLive, onMove, onPatch, disabled }: { m: ModelRow; i: number; n: number; firstLive: boolean; onMove: (d: number) => void; onPatch: (p: Partial<ModelRow>) => void; disabled: boolean }) {
  const [name, setName] = useState(m.model);
  const arrow = "flex h-8 w-8 items-center justify-center rounded-full border border-line text-sm hover:border-lantern disabled:opacity-25";
  return (
    <li className={`flex flex-wrap items-center gap-3 rounded-2xl border px-3 py-2 ${m.enabled ? "border-line" : "border-line/40 opacity-60"}`}>
      <span className="w-6 text-center font-mono text-sm text-muted">{i + 1}</span>
      <div className="flex gap-1">
        <button aria-label="Move up" className={arrow} disabled={disabled || i === 0} onClick={() => onMove(-1)}>↑</button>
        <button aria-label="Move down" className={arrow} disabled={disabled || i === n - 1} onClick={() => onMove(1)}>↓</button>
      </div>
      <div className="flex min-w-[240px] flex-1 flex-col">
        <input className="input h-9 font-mono text-sm" value={name} aria-label="Model name" onChange={(e) => setName(e.target.value)} />
        <span className="mt-0.5 text-xs text-muted">{PROVIDER[m.provider] ?? m.provider}{firstLive && " · used first"}</span>
      </div>
      {name !== m.model && <button className="rounded-full bg-lantern px-3 py-1.5 text-xs font-semibold text-night" disabled={disabled || !name.trim()} onClick={() => onPatch({ model: name.trim() })}>Save name</button>}
      <Switch checked={m.enabled} onChange={(v) => onPatch({ enabled: v })} label={`${m.model} enabled`} onLabel="On" offLabel="Off" />
    </li>
  );
}

// ── prompts ──
export type PromptInfo = { key: string; label: string; what: string; role: string; builtIn: string | null; override: string | null };

export function PromptEditor({ p }: { p: PromptInfo }) {
  const current = p.override ?? p.builtIn ?? "";
  const [saved, setSaved] = useState(current);
  const [override, setOverride] = useState(p.override !== null);
  const [draft, setDraft] = useState(current);
  const [role, setRole] = useState(p.role);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const dirty = draft !== saved;
  return (
    <article className="card flex flex-col gap-3">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h3 className="font-display text-lg font-extrabold">{p.label}</h3>
          <p className="text-sm text-soft">{p.what}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs ${override ? "bg-lantern/15 text-lantern" : "bg-slate-2 text-soft"}`}>{override ? "Your custom version" : "Built-in default"}</span>
      </header>
      <textarea value={draft} onChange={(e) => { setDraft(e.target.value); setMsg(null); }} rows={8} aria-label={`${p.label} prompt`}
        className="input h-auto py-3 font-mono text-[13px] leading-relaxed" />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>{draft.length.toLocaleString("en")} characters · ≈ {Math.round(draft.length / 4).toLocaleString("en")} tokens on every call</span>
        <span className="flex items-center gap-2">Runs on <Segmented value={role} onChange={setRole} label="Model role" options={[{ value: "fast", label: "Understanding" }, { value: "extract", label: "Reading & picking" }]} /></span>
      </div>
      {dirty && <Impact text="Changes apply to every new question within a minute. Run the evals after big edits." />}
      <footer className="flex flex-wrap items-center gap-2">
        {(dirty || role !== p.role) && <button className="btn-primary h-9 px-4 text-sm" disabled={pending} onClick={() => start(async () => {
          const r = await savePrompt(p.key, draft, role);
          if (r.ok) { setSaved(draft); setOverride(true); setMsg({ ok: true, text: "Saved." }); } else setMsg({ ok: false, text: r.error });
        })}>Save</button>}
        {dirty && <button className="btn-ghost h-9 px-4 text-sm" onClick={() => setDraft(saved)}>Cancel</button>}
        {override && p.builtIn && !dirty && <button className="text-sm text-muted hover:text-paper" disabled={pending} onClick={() => confirm("Go back to the built-in prompt? Your version is kept in History.") && start(async () => {
          const r = await resetPrompt(p.key);
          if (r.ok) { setOverride(false); setSaved(p.builtIn!); setDraft(p.builtIn!); setMsg({ ok: true, text: "Back to the built-in prompt." }); } else setMsg({ ok: false, text: r.error });
        })}>Reset to built-in</button>}
        {msg && <span className={`text-sm ${msg.ok ? "text-fair" : "text-bad"}`}>{msg.text}</span>}
      </footer>
    </article>
  );
}

// ── theme tokens ──
const COLOR_LABEL: Record<string, string> = {
  ground: "Background", surface: "Cards", surface2: "Raised cards", line: "Lines", text: "Text", muted: "Quiet text",
  accent: "Accent (lantern)", accentText: "Accent text", alt: "Secondary accent", good: "Good / fair price", bad: "Warning / overpriced",
};
const MOTION: Record<string, { label: string; min: number; max: number; step: number; suffix?: string; what: string }> = {
  ringMs: { label: "Score ring fill", min: 200, max: 3000, step: 100, suffix: "ms", what: "how long the score ring animates" },
  revealMs: { label: "Answer reveal", min: 100, max: 1500, step: 20, suffix: "ms", what: "how fast the answer card appears" },
  cardTiltDeg: { label: "Card tilt on swipe", min: 0, max: 15, step: 1, suffix: "°", what: "0 = flat swipe" },
  springDamping: { label: "Spring damping", min: 5, max: 50, step: 1, what: "higher = less bounce" },
  springStiffness: { label: "Spring stiffness", min: 50, max: 500, step: 10, what: "higher = snappier" },
};

export function ThemeEditor({ mode, tokens }: { mode: string; tokens: Record<string, string | number | boolean> }) {
  const [saved, setSaved] = useState(tokens);
  const [t, setT] = useState(tokens);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(t) !== JSON.stringify(saved);
  const hexOk = Object.values(t).every((v) => typeof v !== "string" || mode === "type" || /^#[0-9a-fA-F]{6}$/.test(v));
  const title = { dark: "Dark mode colours", light: "Light mode colours", motion: "Motion", type: "Fonts" }[mode] ?? mode;
  return (
    <article className="card flex flex-col gap-4">
      <h3 className="font-display text-lg font-extrabold">{title}</h3>
      {(mode === "dark" || mode === "light") && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(t).map(([k, v]) => (
              <label key={k} className="flex items-center gap-3 rounded-2xl border border-line px-3 py-2">
                <input type="color" value={String(v)} onChange={(e) => setT({ ...t, [k]: e.target.value.toUpperCase() })} className="h-9 w-9 cursor-pointer rounded-lg border-0 bg-transparent" aria-label={COLOR_LABEL[k] ?? k} />
                <span className="flex-1 text-sm">{COLOR_LABEL[k] ?? k}</span>
                <input value={String(v)} onChange={(e) => setT({ ...t, [k]: e.target.value })} className="h-8 w-24 rounded-lg border border-line bg-slate-2 px-2 font-mono text-xs uppercase" aria-label={`${COLOR_LABEL[k] ?? k} hex`} />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl p-4" style={{ background: String(t.ground), color: String(t.text) }}>
            <span className="rounded-2xl px-4 py-3" style={{ background: String(t.surface) }}>
              <b style={{ color: String(t.accentText ?? t.accent) }}>Top pick</b> · <span style={{ color: String(t.muted) }}>Kleinanzeigen · 2 km</span>
            </span>
            <span className="rounded-full px-3 py-1 text-sm font-semibold" style={{ background: String(t.accent), color: "#0B0C10" }}>I went with it</span>
            <span style={{ color: String(t.good) }}>fair price</span><span style={{ color: String(t.bad) }}>overpriced</span>
          </div>
        </>
      )}
      {mode === "motion" && (
        <div className="flex flex-col gap-3">
          {Object.entries(t).map(([k, v]) => MOTION[k] ? (
            <div key={k} className="flex flex-wrap items-center justify-between gap-3">
              <div><div className="text-sm font-medium">{MOTION[k].label}</div><div className="text-xs text-muted">{MOTION[k].what}</div></div>
              <Stepper value={Number(v)} min={MOTION[k].min} max={MOTION[k].max} step={MOTION[k].step} suffix={MOTION[k].suffix} onChange={(x) => setT({ ...t, [k]: x })} label={MOTION[k].label} />
            </div>
          ) : typeof v === "boolean" ? (
            <div key={k} className="flex items-center justify-between gap-3"><div className="text-sm font-medium">{k === "haptics" ? "Haptic feedback" : k}</div><Switch checked={v} onChange={(x) => setT({ ...t, [k]: x })} label={k} /></div>
          ) : null)}
        </div>
      )}
      {mode === "type" && (
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.entries(t).map(([k, v]) => (
            <label key={k} className="flex flex-col gap-1">
              <span className="text-xs text-soft">{{ display: "Headlines", body: "Body text", mono: "Numbers & labels", urdu: "Urdu script" }[k] ?? k}</span>
              <input className="input h-10" value={String(v)} onChange={(e) => setT({ ...t, [k]: e.target.value })} />
              <span className="text-xs text-muted">Google Font name — the app must bundle it.</span>
            </label>
          ))}
        </div>
      )}
      {!hexOk && <Impact tone="bad" text="Colours must be 6-digit hex, e.g. #FFB547." />}
      <footer className="flex items-center gap-2">
        {dirty && <button className="btn-primary h-9 px-4 text-sm" disabled={pending || !hexOk} onClick={() => start(async () => {
          const r = await updateRow("theme_tokens", { mode }, { tokens: t }, P);
          if (r.ok) { setSaved(t); setMsg({ ok: true, text: "Saved — the app picks it up on next launch." }); } else setMsg({ ok: false, text: r.error });
        })}>Save</button>}
        {dirty && <button className="btn-ghost h-9 px-4 text-sm" onClick={() => setT(saved)}>Cancel</button>}
        {msg && <span className={`text-sm ${msg.ok ? "text-fair" : "text-bad"}`}>{msg.text}</span>}
      </footer>
    </article>
  );
}

// ── username blocklist ──
export type BlockTerm = { term: string; match: "exact" | "contains"; note: string | null };

export function BlocklistEditor({ rows }: { rows: BlockTerm[] }) {
  const [list, setList] = useState(rows);
  const [term, setTerm] = useState("");
  const [match, setMatch] = useState<"exact" | "contains">("contains");
  const [note, setNote] = useState("staff");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const groups = [...new Set(list.map((r) => r.note ?? "other"))].sort();
  const shown = list.filter((r) => !q || r.term.includes(q.toLowerCase()));
  const add = () => {
    const t = term.trim().toLowerCase();
    if (!/^[a-z0-9_.]{2,30}$/.test(t)) return setMsg({ ok: false, text: "2–30 characters: a–z, 0–9, _ or ." });
    if (list.some((r) => r.term === t)) return setMsg({ ok: false, text: "Already blocked." });
    start(async () => {
      const r = await insertRow("username_blocklist", { term: t, match, note: note.trim() || null }, P);
      if (r.ok) { setList([...list, { term: t, match, note: note.trim() || null }]); setTerm(""); setMsg({ ok: true, text: `“${t}” blocked.` }); } else setMsg({ ok: false, text: r.error });
    });
  };
  const remove = (t: string) => start(async () => {
    const r = await deleteRow("username_blocklist", { term: t }, P);
    if (r.ok) setList(list.filter((x) => x.term !== t)); else setMsg({ ok: false, text: r.error });
  });
  return (
    <article className="card flex flex-col gap-4">
      <header>
        <h3 className="font-display text-lg font-extrabold">Blocked words in usernames</h3>
        <p className="text-sm text-soft"><b>Contains</b> blocks any name with the word inside (e.g. “admin” blocks “super_admin”). <b>Exact</b> blocks only that exact name. Existing users keep their name; use rename on the account page.</p>
      </header>
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-line p-3">
        <label className="flex flex-col gap-1"><span className="text-xs text-soft">Word</span>
          <input className="input h-10 w-48" value={term} onChange={(e) => { setTerm(e.target.value); setMsg(null); }} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="e.g. mod" /></label>
        <label className="flex flex-col gap-1"><span className="text-xs text-soft">Match</span>
          <Segmented value={match} onChange={(v) => setMatch(v as "exact" | "contains")} label="Match" options={[{ value: "contains", label: "Contains" }, { value: "exact", label: "Exact" }]} /></label>
        <label className="flex flex-col gap-1"><span className="text-xs text-soft">Group</span>
          <input className="input h-10 w-40" list="bl-groups" value={note} onChange={(e) => setNote(e.target.value)} />
          <datalist id="bl-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist></label>
        <button className="btn-primary h-10" disabled={pending} onClick={add}>Block</button>
        <input className="input ml-auto h-10 w-48" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${list.length} words…`} aria-label="Search blocked words" />
      </div>
      {msg && <span className={`text-sm ${msg.ok ? "text-fair" : "text-bad"}`}>{msg.text}</span>}
      {groups.map((g) => {
        const items = shown.filter((r) => (r.note ?? "other") === g);
        if (!items.length) return null;
        return (
          <div key={g} className="flex flex-col gap-2">
            <span className="label">{g} · {items.length}</span>
            <div className="flex flex-wrap gap-2">
              {items.sort((a, b) => a.term.localeCompare(b.term)).map((r) => (
                <span key={r.term} className="inline-flex items-center gap-1 rounded-full border border-line bg-slate-2 py-1 pl-3 pr-1 text-sm">
                  {r.term}<span className="font-mono text-[10px] uppercase text-muted">{r.match === "exact" ? "=" : "⊃"}</span>
                  <button aria-label={`Unblock ${r.term}`} disabled={pending} onClick={() => remove(r.term)} className="h-6 w-6 rounded-full text-muted hover:bg-bad/20 hover:text-bad">×</button>
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </article>
  );
}

// ── app texts: one row per text, a field per language ──
export type TextRow = { key: string; lang: string; text: string };
const LANGS = [{ k: "en", l: "English" }, { k: "de", l: "Deutsch" }, { k: "ur", l: "اردو" }, { k: "roman_ur", l: "Roman Urdu" }];

function TextCell({ k, lang, initial }: { k: string; lang: string; initial: string | null }) {
  const [saved, setSaved] = useState(initial);
  const [v, setV] = useState(initial ?? "");
  const [state, setState] = useState<"idle" | "saving" | "ok" | "err">("idle");
  const [, start] = useTransition();
  const commit = () => {
    const t = v.trim();
    if (t === (saved ?? "")) return;
    setState("saving");
    start(async () => {
      const r = !t ? await deleteRow("ui_texts", { key: k, lang }, P)
        : saved === null ? await insertRow("ui_texts", { key: k, lang, text: t }, P)
        : await updateRow("ui_texts", { key: k, lang }, { text: t }, P);
      if (r.ok) { setSaved(t || null); setState("ok"); } else setState("err");
    });
  };
  return (
    <td className="align-top">
      <textarea rows={1} value={v} dir={lang === "ur" ? "rtl" : undefined} placeholder="app default" aria-label={`${k} (${lang})`}
        onChange={(e) => { setV(e.target.value); setState("idle"); }} onBlur={commit}
        className={`input h-auto min-h-9 resize-y py-1.5 text-sm ${state === "ok" ? "border-fair/60" : state === "err" ? "border-bad" : ""}`} />
    </td>
  );
}

export function TextsEditor({ rows }: { rows: TextRow[] }) {
  const [q, setQ] = useState("");
  const [extra, setExtra] = useState<string[]>([]);
  const [nk, setNk] = useState("");
  const keys = [...new Set([...rows.map((r) => r.key), ...extra])].sort().filter((k) => !q || k.includes(q) || rows.some((r) => r.key === k && r.text.toLowerCase().includes(q.toLowerCase())));
  const get = (k: string, l: string) => rows.find((r) => r.key === k && r.lang === l)?.text ?? null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className="input h-10 w-64" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search texts…" aria-label="Search texts" />
        <span className="text-sm text-muted">Saves when you leave a field. Empty = the app’s built-in text.</span>
        <span className="ml-auto flex gap-2">
          <input className="input h-10 w-56 font-mono text-sm" value={nk} onChange={(e) => setNk(e.target.value.replace(/[^a-z0-9_.]/g, ""))} placeholder="new_text_key" aria-label="New text key" />
          <button className="btn-ghost h-10" disabled={!nk} onClick={() => { setExtra([...extra, nk]); setNk(""); }}>Add key</button>
        </span>
      </div>
      <div className="overflow-x-auto rounded-3xl border border-line">
        <table className="table">
          <thead><tr><th>Text</th>{LANGS.map((l) => <th key={l.k}>{l.l}</th>)}</tr></thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k}>
                <td className="font-mono text-xs text-soft">{k}</td>
                {LANGS.map((l) => <TextCell key={l.k} k={k} lang={l.k} initial={get(k, l.k)} />)}
              </tr>
            ))}
          </tbody>
        </table>
        {keys.length === 0 && <p className="p-6 text-center text-muted">No texts match.</p>}
      </div>
    </div>
  );
}
