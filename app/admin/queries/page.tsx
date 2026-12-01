import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import PageHeader from "@/components/page-header";

const PER = 40;
const STATUS: [string, string][] = [["", "All"], ["answer", "Answered"], ["cached", "Saved answer"], ["clarify", "Asked back"], ["no_results", "Nothing found"], ["failed", "Crashed / budget"], ["feedback", "Has feedback"]];

type Answer = { rank: number; title: string; url: string; score: number; price: number | null; currency: string | null; why: string; from_open_web: boolean };
type Fb = { kind: string; better_url: string | null; note: string | null; created_at: string };
type Q = { id: string; created_at: string; text: string; lang: string; region: string; city: string | null; user_id: string | null; intent: { type?: string; region_source?: string; region_guess?: string | null } | null; latency_ms: number; error: string | null; cached: boolean; clarifying_question: string | null; models: string[] | null; answers: Answer[]; feedback: Fb[] };

export default async function Queries({ searchParams }: { searchParams: Promise<{ q?: string; region?: string; status?: string; page?: string }> }) {
  const sp = await searchParams;
  const sb = await supabaseServer();
  let query = sb.from("queries")
    .select(`id,created_at,text,lang,region,city,user_id,intent,latency_ms,error,cached,clarifying_question,models,answers(rank,title,url,score,price,currency,why,from_open_web),feedback${sp.status === "feedback" ? "!inner" : ""}(kind,better_url,note,created_at)`)
    .order("created_at", { ascending: false });
  const page = Math.max(1, Number(sp.page) || 1);
  query = query.range((page - 1) * PER, page * PER);
  if (sp.q) query = query.ilike("text", `%${sp.q}%`);
  if (sp.region) query = query.eq("region", sp.region);
  if (sp.status === "answer") query = query.is("error", null).eq("cached", false).is("clarifying_question", null);
  if (sp.status === "cached") query = query.eq("cached", true);
  if (sp.status === "clarify") query = query.not("clarifying_question", "is", null);
  if (sp.status === "no_results") query = query.in("error", ["no_results", "no_candidates"]);
  if (sp.status === "failed") query = query.like("error", "failed:%");
  const { data } = await query;
  const all = (data ?? []) as Q[];
  const hasNext = all.length > PER;
  const rows = all.slice(0, PER);
  const pageHref = (n: number) => `/admin/queries?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(sp.region ? { region: sp.region } : {}), ...(sp.status ? { status: sp.status } : {}), page: String(n) })}`;
  const ids = [...new Set(rows.map((q) => q.user_id).filter(Boolean))] as string[];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: profs } = await sb.from("profiles").select("user_id,username").in("user_id", ids);
    for (const p of profs ?? []) if (p.username) names.set(p.user_id as string, p.username as string);
  }
  const FB_LABEL: Record<string, string> = { acted: "went with it", know_better: "knows better", found_better: "knows better", wrong: "wrong", not_local: "not local", opened: "opened link" };
  const REGION_WHY: Record<string, string> = { request: "app setting", city: "city named", location: "GPS", currency: "currency written", default: "default" };
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Questions" purpose="Every question people asked, the answers they got and the feedback they gave. Nothing is deleted."
        look="“Nothing found” and “Has feedback” — they show where the engine needs better sources or weights. Click a question to see its answers." />
      <form className="flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search questions…" className="input h-10 w-64" />
        <select name="region" defaultValue={sp.region ?? ""} className="input h-10 w-auto" aria-label="Country"><option value="">All countries</option><option value="DE">Germany</option><option value="PK">Pakistan</option></select>
        {sp.status && <input type="hidden" name="status" value={sp.status} />}
        <button className="btn-ghost h-10">Search</button>
        <div className="ml-auto flex flex-wrap gap-1 text-sm">
          {STATUS.map(([k, label]) => (
            <Link key={k} href={`/admin/queries?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(sp.region ? { region: sp.region } : {}), ...(k ? { status: k } : {}) })}`}
              className={`rounded-full px-3 py-1.5 ${(sp.status ?? "") === k ? "bg-lantern text-night" : "text-soft hover:bg-slate"}`}>{label}</Link>
          ))}
        </div>
      </form>
      <div className="flex flex-col gap-3">
        {rows.length === 0 && <p className="card text-center text-muted">No questions match these filters.</p>}
        {rows.map((q) => (
          <details key={q.id} className="card">
            <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-mono text-xs text-muted">{new Date(q.created_at).toLocaleString("en-GB")}</span>
              {q.user_id && <a href={`/admin/accounts/${q.user_id}`} className="text-xs text-lantern hover:underline">{names.get(q.user_id) ? `@${names.get(q.user_id)}` : `${q.user_id.slice(0, 8)}…`}</a>}
              <span className="font-mono text-xs text-muted" title={q.intent?.region_source ? `country from: ${REGION_WHY[q.intent.region_source] ?? q.intent.region_source}` : ""}>{q.region}{q.intent?.region_source ? ` (${REGION_WHY[q.intent.region_source] ?? q.intent.region_source})` : ""}{q.city ? ` · ${q.city}` : ""} · {q.lang} · {q.intent?.type ?? "?"}</span>
              <span className="font-medium">{q.text}</span>
              {q.error && <span className="rounded-full bg-bad/20 px-2 text-xs text-bad">{q.error}</span>}
              {q.cached && <span className="rounded-full bg-slate-2 px-2 text-xs text-soft">cached</span>}
              {q.feedback?.map((f, i) => <span key={i} className={`rounded-full px-2 text-xs ${f.kind === "acted" ? "bg-fair/20 text-fair" : f.kind === "opened" ? "bg-slate-2 text-soft" : "bg-dusk/20 text-dusk"}`}>{FB_LABEL[f.kind] ?? f.kind}</span>)}
              {q.feedback?.filter((f) => f.note || f.better_url).map((f, i) => (
                <span key={`t${i}`} className="basis-full rounded-2xl border border-dusk/30 bg-dusk/10 px-3 py-1.5 text-sm text-paper">
                  <span className="mr-2 font-mono text-[11px] uppercase tracking-wider text-dusk">{FB_LABEL[f.kind] ?? f.kind}</span>
                  {f.note ? <span>“{f.note}”</span> : null}
                  {f.better_url ? <span className="ml-1 break-all font-mono text-xs text-soft">{f.better_url}</span> : null}
                </span>
              ))}
            </summary>
            <div className="mt-3 flex flex-col gap-2 text-sm">
              {q.clarifying_question && <p className="text-soft">Asked back: “{q.clarifying_question}”</p>}
              {[...(q.answers ?? [])].sort((a, b) => a.rank - b.rank).map((a) => (
                <div key={a.rank} className="rounded-2xl bg-slate-2 p-3">
                  <div className="flex flex-wrap gap-2"><span className="font-mono text-lantern">#{a.rank} · {a.score}</span>
                    <a href={a.url} target="_blank" rel="noreferrer noopener" className="underline decoration-line underline-offset-4 hover:text-lantern">{a.title}</a>
                    {a.price != null && <span className="font-mono">{a.price} {a.currency}</span>}
                    {a.from_open_web && <span className="rounded-full bg-dusk/20 px-2 text-xs text-dusk">wider web</span>}</div>
                  <p className="mt-1 text-soft">{a.why}</p>
                </div>
              ))}
              
              <p className="font-mono text-xs text-muted">{q.latency_ms} ms · {(q.models ?? []).join(" → ")}</p>
            </div>
          </details>
        ))}
      </div>
      <nav className="flex items-center justify-between text-sm">
        {page > 1 ? <Link href={pageHref(page - 1)} className="btn-ghost h-9">← Newer</Link> : <span />}
        <span className="text-muted">Page {page}</span>
        {hasNext ? <Link href={pageHref(page + 1)} className="btn-ghost h-9">Older →</Link> : <span />}
      </nav>
    </div>
  );
}
