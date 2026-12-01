import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { BarChart, LineChart, Stat } from "@/components/charts";
import PageHeader, { Section } from "@/components/page-header";
import { METRICS } from "@/lib/settings-schema";
import RunLearner from "./run-learner";

type Daily = { day: string; region: string; queries: number; acted: number; found_better: number; avg_latency_ms: number };
type ByIntent = { region: string; intent: string; queries: number; acted: number; found_better: number; avg_latency_ms: number; error_pct: number };
type Run = { id: number; ran_at: string; feedback_seen: number; sources_adjusted: number; weights_adjusted: number; examples_added: number };
type Pipe = {
  day: string; questions: number; answered: number; cached: number; clarify: number; no_results: number; failed: number; open_web_tried: number; open_web_answers: number; traced: number;
  ms_understand: number | null; ms_search: number | null; ms_extract: number | null; ms_open_web: number | null; ms_total_fresh: number | null; ms_p90_fresh: number | null;
  avg_sources: number | null; avg_raw_hits: number | null; avg_candidates: number | null; avg_extracted: number | null; avg_ranked: number | null;
};
type Prov = { day: string; provider: string; calls: number; failures: number; avg_results: number | null };

const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");
const secs = (ms: number | null | undefined) => (ms ? `${(ms / 1000).toFixed(1)} s` : "–");
const REGION: Record<string, string> = { DE: "Germany", PK: "Pakistan" };
const sum = <T,>(rows: T[], k: keyof T) => rows.reduce((a, r) => a + Number(r[k] ?? 0), 0);
/** weighted average of a per-day average column, weighted by traced questions */
const wavg = (rows: Pipe[], k: keyof Pipe, w: keyof Pipe = "traced") => {
  let s = 0, n = 0;
  for (const r of rows) if (r[k] != null && Number(r[w])) { s += Number(r[k]) * Number(r[w]); n += Number(r[w]); }
  return n ? s / n : null;
};

type Tone = "good" | "warn" | "bad" | "idle";
const TONE: Record<Tone, string> = { good: "bg-fair", warn: "bg-lantern", bad: "bg-bad", idle: "bg-line" };

function Step({ n, title, what, tone, big, bigLabel, lines, tune }: { n: number; title: string; what: string; tone: Tone; big: string; bigLabel: string; lines: [string, string][]; tune?: [string, string] }) {
  return (
    <li className="card relative flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs text-muted">STEP {n}</span>
        <span className={`h-2.5 w-2.5 rounded-full ${TONE[tone]}`} title={tone === "good" ? "healthy" : tone === "warn" ? "worth a look" : tone === "bad" ? "problem" : "no data yet"} />
      </div>
      <div>
        <h3 className="font-display text-lg font-extrabold leading-tight">{title}</h3>
        <p className="text-xs text-soft">{what}</p>
      </div>
      <div><div className="font-mono text-2xl font-semibold">{big}</div><div className="text-xs text-muted">{bigLabel}</div></div>
      <dl className="flex flex-col gap-1 border-t border-line/60 pt-2 text-xs">
        {lines.map(([k, v]) => <div key={k} className="flex justify-between gap-2"><dt className="text-soft">{k}</dt><dd className="font-mono">{v}</dd></div>)}
      </dl>
      {tune && <Link href={tune[1]} className="mt-auto text-xs text-lantern hover:underline">{tune[0]} →</Link>}
    </li>
  );
}

export default async function Dashboard() {
  const sb = await supabaseServer();
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const [daily, byIntent, runs, learnedSources, examples, suggested, weights, totals, pipe, prov, models, intents] = await Promise.all([
    sb.from("metrics_daily").select("*").gte("day", since).order("day"),
    sb.from("metrics_by_intent").select("*").order("queries", { ascending: false }).limit(20),
    sb.from("learning_runs").select("id,ran_at,feedback_seen,sources_adjusted,weights_adjusted,examples_added").order("ran_at", { ascending: false }).limit(6),
    sb.from("sources").select("region,domain,trust,trust_base,learned_acted,learned_bad").or("learned_acted.gt.0,learned_bad.gt.0").order("learned_acted", { ascending: false }).limit(10),
    sb.from("learned_examples").select("region,intent,query,pick_title,acted_count").order("acted_count", { ascending: false }).limit(6),
    sb.from("sources").select("id", { count: "exact", head: true }).eq("status", "suggested"),
    sb.from("ranking_weights").select("region,intent,weights,updated_at").order("updated_at", { ascending: false }).limit(8),
    sb.from("queries").select("id", { count: "exact", head: true }),
    sb.from("pipeline_daily").select("*").gte("day", since.slice(0, 10)).order("day"),
    sb.from("provider_daily").select("*").gte("day", since.slice(0, 10)),
    sb.from("queries").select("models").gte("created_at", since).eq("cached", false).not("models", "is", null).limit(3000),
    sb.from("intent_types").select("key,label"),
  ]);
  const iname = new Map((intents.data ?? []).map((i) => [i.key as string, ((i.label as Record<string, string>)?.en ?? i.key) as string]));

  // ── outcomes (feedback) per day ──
  const byDay = new Map<string, { q: number; a: number; f: number }>();
  for (const r of (daily.data ?? []) as Daily[]) {
    const k = r.day.slice(5, 10);
    const cur = byDay.get(k) ?? { q: 0, a: 0, f: 0 };
    cur.q += r.queries; cur.a += r.acted; cur.f += r.found_better;
    byDay.set(k, cur);
  }
  const days = [...byDay.entries()];
  const a30 = days.reduce((s, [, v]) => s + v.a, 0);
  const f30 = days.reduce((s, [, v]) => s + v.f, 0);
  const rated = days.filter(([, v]) => v.a + v.f > 0);

  // ── pipeline ──
  const pipeOk = !pipe.error;
  const P = (pipe.data ?? []) as Pipe[];
  const q = sum(P, "questions"), answered = sum(P, "answered"), cached = sum(P, "cached"), clarify = sum(P, "clarify"),
    none = sum(P, "no_results"), failed = sum(P, "failed"), owTried = sum(P, "open_web_tried"), owAns = sum(P, "open_web_answers"), traced = sum(P, "traced");
  const fresh = q - cached;
  const firstTraced = P.find((r) => r.traced > 0)?.day;
  const raw = wavg(P, "avg_raw_hits"), cand = wavg(P, "avg_candidates"), ext = wavg(P, "avg_extracted"), rnk = wavg(P, "avg_ranked");
  const msU = wavg(P, "ms_understand"), msS = wavg(P, "ms_search"), msE = wavg(P, "ms_extract");
  const msFresh = wavg(P, "ms_total_fresh", "answered"), p90 = P.reduce((m, r) => Math.max(m, Number(r.ms_p90_fresh ?? 0)), 0);
  const provAgg = new Map<string, { calls: number; failures: number; res: number; n: number }>();
  for (const r of (prov.data ?? []) as Prov[]) {
    const name = r.provider.replace(/^open_web:/, "") + (r.provider.startsWith("open_web:") ? " (wider web)" : "");
    const c = provAgg.get(name) ?? { calls: 0, failures: 0, res: 0, n: 0 };
    c.calls += r.calls; c.failures += r.failures; if (r.avg_results != null) { c.res += r.avg_results * (r.calls - r.failures); c.n += r.calls - r.failures; }
    provAgg.set(name, c);
  }
  const providers = [...provAgg.entries()].sort((a, b) => b[1].calls - a[1].calls);
  const worstProv = providers.find(([, v]) => v.calls >= 5 && v.failures / v.calls > 0.2);
  const modelRows = (models.data ?? []) as { models: string[] }[];
  const fallbackUsed = modelRows.filter((r) => r.models.some((m) => /gemini|openrouter/.test(m))).length;

  // ── what to look at ──
  const hints: [Tone, string, string][] = [];
  if (fresh >= 10 && none / fresh > 0.15) hints.push(["bad", `${pct(none, fresh)} of fresh questions found nothing.`, "/admin/queries?status=no_results"]);
  if (worstProv) hints.push(["warn", `${worstProv[0]} failed on ${pct(worstProv[1].failures, worstProv[1].calls)} of calls — probably out of free quota.`, "/admin/settings?tab=engine#limits"]);
  if (modelRows.length >= 10 && fallbackUsed / modelRows.length > 0.3) hints.push(["warn", `Backup AI models were needed on ${pct(fallbackUsed, modelRows.length)} of questions (Groq busy or out of quota).`, "/admin/settings?tab=models"]);
  if (p90 > 12000) hints.push(["warn", `The slowest 10% of answers take ${secs(p90)}. Fewer “results the AI reads” makes it faster.`, "/admin/settings?tab=engine#search"]);
  if (fresh >= 10 && failed / fresh > 0.05) hints.push(["bad", `${pct(failed, fresh)} of questions crashed or hit a budget limit.`, "/admin/queries?status=failed"]);
  if ((suggested.count ?? 0) > 0) hints.push(["warn", `${suggested.count} source${suggested.count === 1 ? "" : "s"} suggested by users wait for review.`, "/admin/sources?status=suggested"]);
  const look = hints[0]?.[1] ?? (!pipeOk ? "step numbers start once database update 0010 is applied (Settings and everything else work already)." : q ? "the pipeline below — each step shows how many results survive and how long it takes." : "nothing yet — ask a question in the app and it shows up here within seconds.");

  const toneFor = (bad: boolean, warn: boolean, hasData: boolean): Tone => (!hasData ? "idle" : bad ? "bad" : warn ? "warn" : "good");

  return (
    <div className="flex flex-col gap-10">
      <PageHeader title="Dashboard" purpose="How the HowTo engine turns a question into one answer, and how well it’s doing — last 30 days."
        look={look} actions={<a href="/admin/export" className="btn-ghost">Export training data</a>} />

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Questions" value={String(q || days.reduce((s, [, v]) => s + v.q, 0))} hint={`${totals.count ?? 0} all time`} />
        <Stat label="Got an answer" value={pct(answered + cached, q - clarify)} hint={`${cached} instantly from saved answers`} />
        <Stat label="Went with the pick" value={pct(a30, a30 + f30)} hint={`of ${a30 + f30} rated answers · higher is better`} />
        <Stat label="Nothing found" value={pct(none, fresh)} hint="lower is better" />
        <Stat label="Answer time" value={secs(msFresh)} hint={p90 ? `slowest 10%: ${secs(p90)}` : "fresh answers"} />
      </section>

      {hints.length > 1 && (
        <ul className="flex flex-col gap-2">
          {hints.slice(1).map(([t, text, href]) => (
            <li key={text}><Link href={href} className="flex items-center gap-3 rounded-2xl border border-line px-4 py-2.5 text-sm hover:border-lantern">
              <span className={`h-2 w-2 shrink-0 rounded-full ${TONE[t]}`} />{text}<span className="ml-auto text-lantern">→</span></Link></li>
          ))}
        </ul>
      )}

      <Section title="The pipeline" blurb="Every fresh question goes through these steps, left to right. Numbers are averages per question. Green = healthy, amber = worth a look, red = a problem.">
        {!pipeOk && <p className="card text-sm text-soft">Step numbers appear once database update 0010 is applied.</p>}
        {pipeOk && firstTraced && P[0]?.day !== firstTraced && <p className="text-xs text-muted">Step-by-step numbers are recorded from {new Date(firstTraced).toLocaleDateString("en-GB")}; older questions only count in the totals.</p>}
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Step n={1} title="Saved answer?" what="Same question, same place, recently? Reuse it — instant and free." tone={toneFor(false, false, q > 0)}
            big={pct(cached, q)} bigLabel="served from saved answers" lines={[["questions", String(q)], ["fresh searches", String(fresh)]]} tune={["How long answers are reused", "/admin/settings?tab=engine#search"]} />
          <Step n={2} title="Understand" what="AI reads the request: intent, item, budget, city, language." tone={toneFor(false, (msU ?? 0) > 3000, msU != null)}
            big={secs(msU)} bigLabel="per question" lines={[["asked a follow-up", String(clarify)], ["backup AI used", pct(fallbackUsed, modelRows.length)]]} tune={["AI models", "/admin/settings?tab=models"]} />
          <Step n={3} title="Search" what="Trusted sources for that intent and country, all providers at once." tone={toneFor(false, Boolean(worstProv), raw != null)}
            big={raw != null ? raw.toFixed(0) : "–"} bigLabel="raw results found"
            lines={[["sources searched", wavg(P, "avg_sources")?.toFixed(0) ?? "–"], ["time", secs(msS)], ...providers.slice(0, 3).map(([n, v]): [string, string] => [n, `${v.calls} calls · ${pct(v.failures, v.calls)} failed`])]}
            tune={["Search settings", "/admin/settings?tab=engine#search"]} />
          <Step n={4} title="Filter" what="Keep only safe links on whitelisted sites; drop search/category pages and duplicates." tone={toneFor(false, raw != null && cand != null && raw > 0 && cand / raw < 0.2, cand != null)}
            big={cand != null ? cand.toFixed(0) : "–"} bigLabel="results kept for the AI" lines={[["kept", raw && cand != null ? pct(cand, raw) : "–"]]} tune={["Sources", "/admin/sources"]} />
          <Step n={5} title="Read & score" what="AI reads each result; every candidate gets 6 scores, weighted into 0–100." tone={toneFor(false, (msE ?? 0) > 8000, ext != null)}
            big={rnk != null ? rnk.toFixed(1) : "–"} bigLabel="good candidates per question" lines={[["candidates read", ext?.toFixed(1) ?? "–"], ["time", secs(msE)]]} tune={["Ranking weights", "/admin/settings?tab=ranking"]} />
          <Step n={6} title="Answer" what="Top pick + 2 alternatives. If nothing is usable: wider web (if on), else “nothing found”." tone={toneFor(fresh >= 10 && none / fresh > 0.15, fresh >= 10 && none / fresh > 0.05, fresh > 0)}
            big={pct(answered, fresh - clarify)} bigLabel="of fresh searches answered"
            lines={[["nothing found", `${none} · ${pct(none, fresh)}`], ["wider web tried / answered", `${owTried} / ${owAns}`], ["crashed or budget", String(failed)]]}
            tune={["Wider-web fallback", "/admin/settings?tab=engine#search"]} />
        </ol>
        {traced === 0 && pipeOk && <p className="text-sm text-muted">No traced questions yet — ask something in the app and refresh.</p>}
      </Section>

      <section className="grid gap-4 lg:grid-cols-2">
        <BarChart title="Questions per day" data={P.length ? P.map((r) => ({ label: r.day.slice(5, 10), value: r.questions, note: `${r.answered} answered · ${r.cached} saved · ${r.no_results} nothing found` })) : days.map(([k, v]) => ({ label: k, value: v.q }))} />
        <LineChart title="Went with the pick, per day (% of rated answers)" max={100} format={(v) => `${Math.round(v)}%`}
          data={rated.map(([k, v]) => ({ label: k, value: (100 * v.a) / (v.a + v.f), note: `${v.a + v.f} rated` }))} />
      </section>

      <Section title="By intent" blurb="Which kinds of request people ask and how each performs. A low “went with it” rate or many errors point to missing sources or weak weights for that intent.">
        <div className="overflow-x-auto rounded-3xl border border-line">
          <table className="table">
            <thead><tr><th>Country</th><th>Intent</th><th>Questions</th><th>Went with it</th><th>Knew better</th><th>Went-with rate</th><th>Avg time</th><th>No answer / error</th></tr></thead>
            <tbody>
              {((byIntent.data ?? []) as ByIntent[]).map((r) => (
                <tr key={`${r.region}-${r.intent}`}>
                  <td>{REGION[r.region] ?? r.region}</td><td>{iname.get(r.intent) ?? r.intent ?? "–"}</td><td className="font-mono">{r.queries}</td><td className="font-mono">{r.acted}</td>
                  <td className="font-mono">{r.found_better}</td><td className="font-mono">{pct(r.acted, r.acted + r.found_better)}</td>
                  <td className="font-mono">{secs(r.avg_latency_ms)}</td><td className={`font-mono ${r.error_pct > 15 ? "text-bad" : ""}`}>{r.error_pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!byIntent.data?.length && <p className="p-6 text-center text-muted">No questions yet.</p>}
        </div>
      </Section>

      <Section title="What the engine learned" blurb="Every night at 02:41 the learner reads cleaned feedback (one vote per answer, link opened, enough different accounts, capped steps) and nudges source trust, weights and examples. Undo any change in History.">
        <div className="flex justify-end"><RunLearner /></div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card">
            <span className="label">Recent learning runs</span>
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              {((runs.data ?? []) as Run[]).map((r) => (
                <li key={r.id} className="flex flex-wrap justify-between gap-2 border-b border-line/60 pb-2">
                  <span className="font-mono text-xs text-muted">{new Date(r.ran_at).toLocaleString("en-GB")}</span>
                  <span>{r.feedback_seen} feedback read → {r.sources_adjusted} sources · {r.weights_adjusted} weights · {r.examples_added} examples changed</span>
                </li>
              ))}
              {!runs.data?.length && <li className="text-muted">No runs yet.</li>}
            </ul>
            <Link href="/admin/history" className="mt-3 inline-block text-xs text-lantern hover:underline">See every change in History →</Link>
          </div>
          <div className="card">
            <span className="label">Source trust learned from users</span>
            <table className="table mt-2">
              <thead><tr><th>Source</th><th>Set by you</th><th>Now</th><th>Went with / bad</th></tr></thead>
              <tbody>
                {(learnedSources.data ?? []).map((s) => (
                  <tr key={`${s.region}-${s.domain}`}>
                    <td>{s.domain} <span className="text-xs text-muted">{s.region}</span></td><td className="font-mono">{Math.round(Number(s.trust_base) * 100)}%</td>
                    <td className={`font-mono ${s.trust > s.trust_base ? "text-fair" : s.trust < s.trust_base ? "text-bad" : ""}`}>{Math.round(Number(s.trust) * 100)}%</td>
                    <td className="font-mono">{s.learned_acted} / {s.learned_bad}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!learnedSources.data?.length && <p className="py-4 text-center text-sm text-muted">Not enough feedback yet — trust changes after 5+ feedback events from 5+ accounts.</p>}
          </div>
          <div className="card">
            <span className="label">Examples the AI now sees</span>
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              {(examples.data ?? []).map((e, i) => (
                <li key={i} className="border-b border-line/60 pb-2"><span className="text-xs text-muted">{REGION[e.region] ?? e.region} · {iname.get(e.intent) ?? e.intent} · {e.acted_count} people went with it</span><br />“{e.query}” → {e.pick_title}</li>
              ))}
              {!examples.data?.length && <li className="text-muted">None yet.</li>}
            </ul>
          </div>
          <div className="card">
            <span className="label">Ranking weights in use</span>
            <ul className="mt-3 flex flex-col gap-3">
              {(weights.data ?? []).map((w) => (
                <li key={`${w.region}-${w.intent}`} className="flex flex-col gap-1">
                  <span className="text-sm">{w.region ? REGION[w.region] ?? w.region : "All countries"} · {w.intent ? iname.get(w.intent) ?? w.intent : "all intents"}</span>
                  <div className="flex h-2 overflow-hidden rounded-full">
                    {METRICS.map((m, i) => <span key={m.key} title={`${m.label} ${Math.round(Number(w.weights?.[m.key] ?? 0) * 100)}%`} style={{ width: `${Number(w.weights?.[m.key] ?? 0) * 100}%`, background: ["#FFB547", "#5FD39A", "#8E83FF", "#E9A3C9", "#6EC3F4", "#B9B5AA"][i] }} />)}
                  </div>
                  <span className="font-mono text-[11px] text-muted">{METRICS.map((m) => `${m.label.slice(0, 5)} ${Math.round(Number(w.weights?.[m.key] ?? 0) * 100)}`).join(" · ")}</span>
                </li>
              ))}
            </ul>
            <Link href="/admin/settings?tab=ranking" className="mt-3 inline-block text-xs text-lantern hover:underline">Adjust weights →</Link>
          </div>
        </div>
      </Section>
    </div>
  );
}
