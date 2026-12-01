import Link from "next/link";
import { notFound } from "next/navigation";
import { BarChart, Stat } from "@/components/charts";
import { supabaseServer } from "@/lib/supabase/server";
import { ago } from "@/lib/time";
import ActionsPanel from "./actions-panel";

type Ev = { kind: string; created_at: string };
type Q = { id: string; created_at: string; text: string; region: string; city: string | null; lang: string; cached: boolean; intent: { region_source?: string } | null; feedback: { kind: string; note: string | null; better_url: string | null }[] };

function perDay(dates: string[], days = 30) {
  const out: { label: string; value: number }[] = [];
  const counts = new Map<string, number>();
  for (const d of dates) counts.set(d.slice(0, 10), (counts.get(d.slice(0, 10)) ?? 0) + 1);
  for (let i = days - 1; i >= 0; i--) {
    const k = new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10);
    out.push({ label: k.slice(5), value: counts.get(k) ?? 0 });
  }
  return out;
}

export default async function Account({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sb = await supabaseServer();
  const since = new Date(Date.now() - 30 * 86400e3).toISOString();
  const [act, prof, hist, events, qs, free] = await Promise.all([
    sb.from("account_activity").select("*").eq("user_id", id).maybeSingle(),
    sb.from("profiles").select("username_locked").eq("user_id", id).maybeSingle(),
    sb.from("username_history").select("old_username,new_username,by_admin,created_at").eq("user_id", id).order("created_at", { ascending: false }),
    sb.from("app_events").select("kind,created_at").eq("user_id", id).gte("created_at", since).order("created_at", { ascending: false }).limit(1000),
    sb.from("queries").select("id,created_at,text,region,city,lang,cached,intent,feedback(kind,note,better_url)").eq("user_id", id).order("created_at", { ascending: false }).limit(50),
    sb.from("settings").select("value").eq("key", "queries_per_device_per_day").maybeSingle(),
  ]);
  const a = act.data as Record<string, any> | null;
  if (!a) notFound();
  const ev = (events.data ?? []) as Ev[];
  const questions = (qs.data ?? []) as Q[];
  const opens = perDay(ev.filter((e) => e.kind === "app_open").map((e) => e.created_at));
  const asked = perDay(questions.map((q) => q.created_at).filter((d) => d >= since));
  const freeLimit = Number(free.data?.value ?? 4);

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/accounts" className="text-sm text-soft hover:text-lantern">← Accounts</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl font-extrabold tracking-tight">{a.username ? `@${a.username}` : "No username yet"}</h1>
          <p className="font-mono text-xs text-muted select-all">{id}</p>
          <p className="text-sm text-soft">
            {a.is_anonymous === false ? "Google-linked" : "Anonymous account"} · {a.platform ?? "platform unknown"}{a.app_version ? ` · app ${a.app_version}` : ""} ·
            first seen {ago(a.first_seen_at)} · {a.region ?? "—"}{a.city ? ` · ${a.city}` : ""}{a.lang ? ` · ${a.lang}` : ""}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Last seen" value={ago(a.last_seen_at)} hint="opened the app" />
        <Stat label="Last question" value={ago(a.last_question_at)} hint={a.last_question ?? undefined} />
        <Stat label="Questions" value={`${a.questions_7d} / ${a.questions_all}`} hint={`7 d / all · ${a.fresh_all} fresh, ${a.cached_all} cached, ${a.no_result_all} no result`} />
        <Stat label="Used today" value={`${a.used_today} / ${a.plan === "blocked" ? 0 : (a.limit_override ?? freeLimit)}`} hint={`hit the limit ${a.limit_hits_30d}× in 30 d`} />
        <Stat label="App opens" value={`${a.opens_7d} / ${a.opens_30d}`} hint="7 d / 30 d" />
        <Stat label="History reopens" value={String(a.history_reopens)} hint="free, no AI request" />
        <Stat label="Feedback" value={String(a.feedback_7d)} hint={`7 d · went with it ${a.fb_went_with_it}, know better ${a.fb_know_better}, wrong ${a.fb_negative}, opened links ${a.fb_opened_link}`} />
        <Stat label="Last feedback" value={ago(a.last_feedback_at)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4">
          <BarChart title="App opens per day (30 d)" data={opens} />
          <BarChart title="Questions per day (30 d)" data={asked} />
        </div>
        <div className="flex flex-col gap-4">
          <ActionsPanel userId={id} username={a.username} locked={Boolean(prof.data?.username_locked)} plan={a.plan} daily={a.limit_override} freeLimit={freeLimit} />
          <div className="card flex flex-col gap-2">
            <span className="label">Username history</span>
            {(hist.data ?? []).length === 0 ? <p className="text-sm text-muted">No changes yet.</p> : (hist.data ?? []).map((h, i) => (
              <p key={i} className="text-sm"><span className="text-muted">{ago(h.created_at)}:</span> {h.old_username ? `@${h.old_username} → ` : "picked "}@{h.new_username}{h.by_admin ? " (by admin)" : ""}</p>
            ))}
          </div>
        </div>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-extrabold">Latest questions</h2>
        <div className="overflow-x-auto rounded-3xl border border-line">
          <table className="table">
            <thead><tr><th>When</th><th>Question</th><th>Country (why)</th><th>Language</th><th>Feedback</th></tr></thead>
            <tbody>
              {questions.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-muted">No questions yet.</td></tr>}
              {questions.map((q) => (
                <tr key={q.id}>
                  <td className="whitespace-nowrap text-xs text-muted">{ago(q.created_at)}</td>
                  <td>{q.text}{q.cached && <span className="ml-2 rounded-full bg-slate-2 px-2 text-xs text-soft">cached</span>}</td>
                  <td className="text-xs">{q.region}{q.city ? ` · ${q.city}` : ""} <span className="text-muted">({q.intent?.region_source ?? "—"})</span></td>
                  <td className="text-xs">{q.lang}</td>
                  <td className="max-w-[320px] text-xs text-soft">
                    {(q.feedback ?? []).map((f) => f.kind).join(", ") || "—"}
                    {(q.feedback ?? []).filter((f) => f.note || f.better_url).map((f, i) => (
                      <div key={i} className="mt-1 break-words text-paper">“{f.note ?? f.better_url}”</div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
