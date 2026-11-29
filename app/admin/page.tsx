import { supabaseServer } from "@/lib/supabase/server";
import { BarChart, LineChart, Stat } from "@/components/charts";
import RunLearner from "./run-learner";

type Daily = { day: string; region: string; queries: number; acted: number; found_better: number; avg_latency_ms: number };
type ByIntent = { region: string; intent: string; queries: number; acted: number; found_better: number; avg_latency_ms: number; error_pct: number };
type Run = { id: number; ran_at: string; feedback_seen: number; sources_adjusted: number; weights_adjusted: number; examples_added: number; changes: Record<string, unknown>[] };

const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");

export default async function Dashboard() {
  const sb = await supabaseServer();
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const [daily, byIntent, runs, learnedSources, examples, suggested, weights, totals] = await Promise.all([
    sb.from("metrics_daily").select("*").gte("day", since).order("day"),
    sb.from("metrics_by_intent").select("*").order("queries", { ascending: false }),
    sb.from("learning_runs").select("*").order("ran_at", { ascending: false }).limit(10),
    sb.from("sources").select("region,domain,trust,trust_base,learned_acted,learned_bad").or("learned_acted.gt.0,learned_bad.gt.0").order("learned_acted", { ascending: false }).limit(15),
    sb.from("learned_examples").select("region,intent,query,pick_title,acted_count").order("acted_count", { ascending: false }).limit(10),
    sb.from("sources").select("id", { count: "exact", head: true }).eq("status", "suggested"),
    sb.from("ranking_weights").select("region,intent,weights,updated_at").order("updated_at", { ascending: false }),
    sb.from("queries").select("id", { count: "exact", head: true }),
  ]);

  const d = (daily.data ?? []) as Daily[];
  const byDay = new Map<string, { q: number; a: number; f: number; lat: number[] }>();
  for (const r of d) {
    const k = r.day.slice(5, 10);
    const cur = byDay.get(k) ?? { q: 0, a: 0, f: 0, lat: [] };
    cur.q += r.queries; cur.a += r.acted; cur.f += r.found_better; if (r.avg_latency_ms) cur.lat.push(r.avg_latency_ms);
    byDay.set(k, cur);
  }
  const days = [...byDay.entries()];
  const q30 = days.reduce((s, [, v]) => s + v.q, 0);
  const a30 = days.reduce((s, [, v]) => s + v.a, 0);
  const f30 = days.reduce((s, [, v]) => s + v.f, 0);
  const lat = days.flatMap(([, v]) => v.lat);
  const avgLat = lat.length ? Math.round(lat.reduce((s, v) => s + v, 0) / lat.length) : 0;
  const rated = days.filter(([, v]) => v.a + v.f > 0);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-extrabold tracking-tight">Dashboard</h1>
          <p className="text-soft">Last 30 days · key metric: people acting on the top pick.</p>
        </div>
        <a href="/admin/export" className="btn-ghost">Export training data (JSONL)</a>
      </div>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Questions (30d)" value={String(q30)} hint={`${totals.count ?? 0} all time`} />
        <Stat label="Acted on pick" value={pct(a30, a30 + f30)} hint={`${a30} of ${a30 + f30} rated`} />
        <Stat label="Found better" value={pct(f30, a30 + f30)} hint="lower is better" />
        <Stat label="Avg answer time" value={avgLat ? `${(avgLat / 1000).toFixed(1)}s` : "–"} />
        <Stat label="Sources to review" value={String(suggested.count ?? 0)} hint="suggested by users" />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <BarChart title="Questions per day" data={days.map(([k, v]) => ({ label: k, value: v.q }))} />
        <LineChart title="Acted-on rate per day (rated answers)" max={100} format={(v) => `${Math.round(v)}%`}
          data={rated.map(([k, v]) => ({ label: k, value: (100 * v.a) / (v.a + v.f), note: `${v.a + v.f} rated` }))} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-extrabold">By intent</h2>
        <div className="overflow-x-auto rounded-3xl border border-line">
          <table className="table">
            <thead><tr><th>Region</th><th>Intent</th><th>Questions</th><th>Acted</th><th>Found better</th><th>Acted rate</th><th>Avg time</th><th>Errors</th></tr></thead>
            <tbody>
              {((byIntent.data ?? []) as ByIntent[]).map((r) => (
                <tr key={`${r.region}-${r.intent}`}>
                  <td>{r.region}</td><td>{r.intent}</td><td className="font-mono">{r.queries}</td><td className="font-mono">{r.acted}</td>
                  <td className="font-mono">{r.found_better}</td><td className="font-mono">{pct(r.acted, r.acted + r.found_better)}</td>
                  <td className="font-mono">{r.avg_latency_ms ? `${(r.avg_latency_ms / 1000).toFixed(1)}s` : "–"}</td><td className="font-mono">{r.error_pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-extrabold">Learning</h2>
            <p className="text-sm text-soft">Runs nightly at 02:41 from cleaned feedback only (one vote per answer, link opened, ≥5 accounts, capped steps). Undo any change in History.</p>
          </div>
          <RunLearner />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card">
            <span className="label">Recent runs</span>
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              {((runs.data ?? []) as Run[]).map((r) => (
                <li key={r.id} className="flex flex-wrap justify-between gap-2 border-b border-line/60 pb-2">
                  <span className="font-mono text-xs text-muted">{new Date(r.ran_at).toLocaleString("en-GB")}</span>
                  <span>{r.feedback_seen} feedback · {r.sources_adjusted} sources · {r.weights_adjusted} weights · {r.examples_added} examples</span>
                </li>
              ))}
              {!runs.data?.length && <li className="text-muted">No runs yet.</li>}
            </ul>
          </div>
          <div className="card">
            <span className="label">Source trust learned from users</span>
            <table className="table mt-2">
              <thead><tr><th>Source</th><th>Curated</th><th>Now</th><th>Acted / bad</th></tr></thead>
              <tbody>
                {(learnedSources.data ?? []).map((s) => (
                  <tr key={`${s.region}-${s.domain}`}>
                    <td>{s.region} · {s.domain}</td><td className="font-mono">{Number(s.trust_base).toFixed(2)}</td>
                    <td className={`font-mono ${s.trust > s.trust_base ? "text-fair" : s.trust < s.trust_base ? "text-bad" : ""}`}>{Number(s.trust).toFixed(2)}</td>
                    <td className="font-mono">{s.learned_acted} / {s.learned_bad}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!learnedSources.data?.length && <p className="py-4 text-center text-muted">Not enough feedback yet.</p>}
          </div>
          <div className="card">
            <span className="label">Examples the engine learned</span>
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              {(examples.data ?? []).map((e, i) => (
                <li key={i} className="border-b border-line/60 pb-2"><span className="text-muted">{e.region} · {e.intent} · ×{e.acted_count}</span><br />“{e.query}” → {e.pick_title}</li>
              ))}
              {!examples.data?.length && <li className="text-muted">None yet.</li>}
            </ul>
          </div>
          <div className="card">
            <span className="label">Ranking weights in use</span>
            <table className="table mt-2">
              <thead><tr><th>Scope</th><th>Relevance</th><th>Price</th><th>Trust</th><th>Fresh</th><th>Dist.</th><th>Compl.</th></tr></thead>
              <tbody>
                {(weights.data ?? []).map((w) => (
                  <tr key={`${w.region}-${w.intent}`}>
                    <td>{w.region ?? "all"} · {w.intent ?? "all"}</td>
                    {["relevance", "price", "trust", "freshness", "distance", "completeness"].map((k) => <td key={k} className="font-mono">{Number(w.weights?.[k] ?? 0).toFixed(2)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
