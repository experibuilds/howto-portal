import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import PageHeader from "@/components/page-header";
import { SETTINGS_BY_KEY, formatValue, type Json } from "@/lib/settings-schema";
import Undo from "./undo";

type H = { id: number; table_name: string; op: string; row_key: string; old_row: Record<string, Json> | null; new_row: Record<string, Json> | null; changed_by: string | null; changed_at: string };

const TABLE: Record<string, string> = {
  settings: "Setting", ranking_weights: "Ranking weights", sources: "Source", models: "AI model", prompts: "Prompt", ui_texts: "App text",
  theme_tokens: "Theme", regions: "Country", cities: "City", intent_types: "Intent", account_limits: "Account limit", username_blocklist: "Blocked word",
};
const OP: Record<string, string> = { INSERT: "added", UPDATE: "changed", DELETE: "removed" };
const PER = 50;

function show(v: Json): string {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const vals = Object.values(v);
    if (vals.length && vals.every((x) => typeof x === "number" && x <= 1)) return Object.entries(v).map(([k, x]) => `${k} ${Math.round(Number(x) * 100)}%`).join(", ");
    return Object.entries(v).map(([k, x]) => `${k} ${typeof x === "object" ? JSON.stringify(x) : String(x)}`).join(", ");
  }
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "string" && v.length > 80) return v.slice(0, 80) + "…";
  return String(v);
}

function describe(h: H): { what: string; change: string } {
  const row = h.new_row ?? h.old_row ?? {};
  if (h.table_name === "settings") {
    const def = SETTINGS_BY_KEY.get(h.row_key);
    const what = def?.label ?? h.row_key;
    if (h.op !== "UPDATE") return { what, change: OP[h.op] };
    const f = (v: Json) => (def ? formatValue(def, v) : show(v));
    return { what, change: `${f(h.old_row?.value ?? null)} → ${f(h.new_row?.value ?? null)}` };
  }
  const name = String(row.domain ?? row.name ?? row.term ?? row.model ?? row.key ?? row.code ?? row.mode ?? h.row_key);
  const what = h.table_name === "ranking_weights" ? `${row.region ?? "all countries"} · ${row.intent ?? "all intents"}` : name;
  if (h.op !== "UPDATE" || !h.old_row || !h.new_row) return { what, change: OP[h.op] ?? h.op };
  const diffs = Object.keys(h.new_row).filter((k) => k !== "updated_at" && JSON.stringify(h.old_row![k]) !== JSON.stringify(h.new_row![k]))
    .map((k) => `${k.replace(/_/g, " ")}: ${show(h.old_row![k])} → ${show(h.new_row![k])}`);
  return { what, change: diffs.join(" · ") || "no visible change" };
}

export default async function History({ searchParams }: { searchParams: Promise<{ page?: string; t?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const sb = await supabaseServer();
  let q = sb.from("config_history").select("*").order("changed_at", { ascending: false }).range((page - 1) * PER, page * PER);
  if (sp.t) q = q.eq("table_name", sp.t);
  const { data } = await q;
  const rows = ((data ?? []) as H[]);
  const hasNext = rows.length > PER;
  const href = (p: Record<string, string>) => `/admin/history?${new URLSearchParams(Object.fromEntries(Object.entries({ ...(sp.t ? { t: sp.t } : {}), ...p }).filter(([, v]) => v)))}`;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="History" purpose="Every config change — yours and the nightly learner’s. Undo puts the row back exactly as it was before that change."
        look="rows marked “learner” — that’s what the engine taught itself." />
      <div className="flex flex-wrap gap-1 text-sm">
        <Link href={href({ t: "", page: "" })} className={`rounded-full px-3 py-1.5 ${!sp.t ? "bg-lantern text-night" : "text-soft hover:bg-slate"}`}>Everything</Link>
        {Object.entries(TABLE).map(([k, l]) => <Link key={k} href={href({ t: k, page: "" })} className={`rounded-full px-3 py-1.5 ${sp.t === k ? "bg-lantern text-night" : "text-soft hover:bg-slate"}`}>{l}</Link>)}
      </div>
      <div className="overflow-x-auto rounded-3xl border border-line">
        <table className="table">
          <thead><tr><th>When</th><th>Who</th><th>What</th><th>Change</th><th /></tr></thead>
          <tbody>
            {rows.slice(0, PER).map((h) => {
              const d = describe(h);
              return (
                <tr key={h.id}>
                  <td className="whitespace-nowrap font-mono text-xs text-muted">{new Date(h.changed_at).toLocaleString("en-GB")}</td>
                  <td className="text-xs">{h.changed_by ? "you" : <span className="text-dusk">learner / system</span>}</td>
                  <td><div className="text-xs text-muted">{TABLE[h.table_name] ?? h.table_name}</div><div>{d.what}</div></td>
                  <td className="max-w-[560px] break-words text-sm text-soft">{d.change}</td>
                  <td><Undo id={h.id} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-6 text-center text-muted">No changes yet.</p>}
      </div>
      <nav className="flex items-center justify-between text-sm">
        {page > 1 ? <Link className="btn-ghost h-9" href={href({ page: String(page - 1) })}>← Newer</Link> : <span />}
        <span className="text-muted">Page {page}</span>
        {hasNext ? <Link className="btn-ghost h-9" href={href({ page: String(page + 1) })}>Older →</Link> : <span />}
      </nav>
    </div>
  );
}
