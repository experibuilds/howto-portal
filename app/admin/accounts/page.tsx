import Link from "next/link";
import RecordTable, { AddRecord } from "@/components/record-table";
import PageHeader from "@/components/page-header";
import { Stat } from "@/components/charts";
import { supabaseServer } from "@/lib/supabase/server";
import { ago } from "@/lib/time";

const PLANS = ["free", "custom", "tester", "untrusted", "blocked"];

type Row = {
  user_id: string; username: string | null; platform: string | null; app_version: string | null; is_anonymous: boolean | null;
  last_seen_at: string | null; last_question_at: string | null; last_question: string | null; region: string | null; city: string | null; lang: string | null;
  questions_today: number; questions_7d: number; questions_all: number; feedback_7d: number; limit_hits_30d: number; used_today: number;
  plan: string; limit_override: number | null; first_seen_at: string | null;
};

const FILTERS: [string, string][] = [
  ["all", "All"], ["today", "Active today"], ["inactive", "Inactive 30 d+"], ["limit", "Hit the limit (30 d)"], ["untrusted", "Untrusted / blocked"], ["nousername", "No username yet"],
];
const SORTS: [string, string][] = [
  ["last_seen_at", "Last seen"], ["last_question_at", "Last question"], ["questions_7d", "Questions (7 d)"], ["feedback_7d", "Feedback (7 d)"], ["first_seen_at", "Newest"], ["username", "Username"],
];

export default async function Accounts({ searchParams }: { searchParams: Promise<{ q?: string; f?: string; s?: string }> }) {
  const sp = await searchParams;
  const sb = await supabaseServer();
  const sort = SORTS.some(([k]) => k === sp.s) ? sp.s! : "last_seen_at";
  let query = sb.from("account_activity")
    .select("user_id,username,platform,app_version,is_anonymous,last_seen_at,last_question_at,last_question,region,city,lang,questions_today,questions_7d,questions_all,feedback_7d,limit_hits_30d,used_today,plan,limit_override,first_seen_at")
    .order(sort, { ascending: sort === "username", nullsFirst: false }).limit(200);
  const q = (sp.q ?? "").trim();
  if (q) query = /^[0-9a-f-]{8,}$/i.test(q) ? query.ilike("user_key", `${q.toLowerCase()}%`) : query.ilike("username", `%${q}%`);
  const since30 = new Date(Date.now() - 30 * 86400e3).toISOString();
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  if (sp.f === "today") query = query.gte("last_seen_at", today.toISOString());
  if (sp.f === "inactive") query = query.or(`last_seen_at.lt.${since30},last_seen_at.is.null`);
  if (sp.f === "limit") query = query.gt("limit_hits_30d", 0);
  if (sp.f === "untrusted") query = query.in("plan", ["untrusted", "blocked"]);
  if (sp.f === "nousername") query = query.is("username", null);

  const [{ data, error }, limits, freePlan, daily] = await Promise.all([
    query,
    sb.from("account_limits").select("subject,daily_queries,plan,note,updated_at").order("updated_at", { ascending: false }),
    sb.from("settings").select("value").eq("key", "queries_per_device_per_day").maybeSingle(),
    sb.from("activity_daily").select("day,active_users,new_users,questions"),
  ]);
  const rows = (data ?? []) as Row[];
  const subjects = (limits.data ?? []).map((l) => l.subject as string).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  const { data: profs } = subjects.length ? await sb.from("profiles").select("user_id,username").in("user_id", subjects) : { data: [] };
  const uname = new Map((profs ?? []).map((p) => [p.user_id as string, p.username as string | null]));
  const limitRows = (limits.data ?? []).map((l) => ({ ...l, username: uname.get(l.subject as string) ? `@${uname.get(l.subject as string)}` : "—" }));
  const days = (daily.data ?? []) as { day: string; active_users: number; new_users: number; questions: number }[];
  const dau = days.at(-1)?.active_users ?? 0;
  const wauDays = days.slice(-7);
  const newWeek = wauDays.reduce((a, d) => a + d.new_users, 0);
  const qWeek = wauDays.reduce((a, d) => a + d.questions, 0);
  const activeWeek = rows.filter((r) => r.last_seen_at && new Date(r.last_seen_at).getTime() > Date.now() - 7 * 86400e3).length;
  const freeLimit = Number(freePlan.data?.value ?? 4);
  const P = "/admin/accounts";
  const href = (patch: Record<string, string>) => `${P}?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(sp.f ? { f: sp.f } : {}), ...(sp.s ? { s: sp.s } : {}), ...patch })}`;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Accounts" purpose="Who uses HowTo and how much. Usernames are private: only you and the user see them."
        look="“Last seen” shows who still uses the app; the “Hit the limit” filter finds people who want more questions." />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Active today" value={String(dau)} hint="opened the app or asked" />
        <Stat label="Active this week" value={String(activeWeek)} hint="last seen in the last 7 days" />
        <Stat label="New this week" value={String(newWeek)} hint="first opened in the last 7 days" />
        <Stat label="Questions per active user" value={activeWeek ? (qWeek / activeWeek).toFixed(1) : "—"} hint="last 7 days" />
      </div>

      <section className="flex flex-col gap-3">
        <form className="flex flex-wrap items-center gap-2">
          <input name="q" defaultValue={sp.q} placeholder="Search username or ID…" className="input h-10 w-64" />
          {sp.f && <input type="hidden" name="f" value={sp.f} />}
          {sp.s && <input type="hidden" name="s" value={sp.s} />}
          <button className="btn-ghost h-10">Search</button>
          <div className="ml-auto flex flex-wrap gap-1 text-sm">
            {FILTERS.map(([k, label]) => (
              <Link key={k} href={href({ f: k })} className={`rounded-full px-3 py-1.5 ${(sp.f ?? "all") === k ? "bg-lantern text-night" : "text-soft hover:bg-slate"}`}>{label}</Link>
            ))}
          </div>
        </form>
        <div className="flex flex-wrap items-center gap-1 text-xs text-muted">
          Sort by:
          {SORTS.map(([k, label]) => (
            <Link key={k} href={href({ s: k })} className={`rounded-full px-2 py-1 ${sort === k ? "bg-slate-2 text-paper" : "hover:bg-slate"}`}>{label}</Link>
          ))}
        </div>
        {error && <p className="text-bad">Couldn’t load accounts: {error.message}</p>}
        <div className="overflow-x-auto rounded-3xl border border-line">
          <table className="table">
            <thead><tr><th>Username</th><th>Last seen</th><th>Last question</th><th>Questions 7 d</th><th>Feedback 7 d</th><th>Today</th><th>Plan</th><th>Platform</th><th>Country</th></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={9} className="py-10 text-center text-muted">No accounts match. New users appear here after they open the app.</td></tr>}
              {rows.map((r) => (
                <tr key={r.user_id} className="hover:bg-slate/60">
                  <td>
                    <Link href={`${P}/${r.user_id}`} className="font-medium hover:text-lantern">{r.username ? `@${r.username}` : <span className="text-muted">no username</span>}</Link>
                    <div className="font-mono text-[11px] text-muted">{r.user_id.slice(0, 8)}…</div>
                  </td>
                  <td title={r.last_seen_at ?? ""}>{ago(r.last_seen_at)}</td>
                  <td className="max-w-[260px]" title={r.last_question ?? ""}>
                    <div>{ago(r.last_question_at)}</div>
                    {r.last_question && <div className="truncate text-xs text-muted">{r.last_question}</div>}
                  </td>
                  <td className="font-mono">{r.questions_7d}<span className="text-muted"> / {r.questions_all}</span></td>
                  <td className="font-mono">{r.feedback_7d}</td>
                  <td className="font-mono">{r.used_today}<span className="text-muted"> / {r.plan === "blocked" ? 0 : (r.limit_override ?? freeLimit)}</span>{r.limit_hits_30d > 0 && <span className="ml-1 rounded-full bg-bad/20 px-1.5 text-[10px] text-bad">hit {r.limit_hits_30d}×</span>}</td>
                  <td><span className={`rounded-full px-2 text-xs ${r.plan === "blocked" || r.plan === "untrusted" ? "bg-bad/20 text-bad" : r.plan === "tester" ? "bg-fair/20 text-fair" : "bg-slate-2 text-soft"}`}>{r.plan}</span></td>
                  <td className="text-xs text-soft">{r.platform ?? "—"}{r.app_version ? ` ${r.app_version}` : ""}{r.is_anonymous === false ? " · Google" : ""}</td>
                  <td className="text-xs text-soft">{r.region ?? "—"}{r.city ? ` · ${r.city}` : ""}{r.lang ? ` · ${r.lang}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-extrabold">Limit overrides</h2>
        <p className="text-soft">
          Free plan: <span className="font-mono text-lantern">{freeLimit}</span> questions per account per day (change it in Settings).
          <b> tester</b> = more questions; <b>untrusted</b> = answers work but feedback is ignored for learning; <b>blocked</b> = no answers.
          Easier: open an account above and use its buttons.
        </p>
        <RecordTable rows={limitRows} table="account_limits" keys={["subject"]} path={P} allowDelete empty="No overrides — everyone is on the free plan."
          cols={[{ key: "username", type: "readonly", label: "Username" }, { key: "subject", type: "readonly", label: "User ID", render: "mono" }, { key: "daily_queries", type: "number", label: "Questions / day", min: 0, max: 200, step: 1 }, { key: "plan", type: "select", label: "Plan", options: PLANS.map((p) => ({ value: p, label: p })) }, { key: "note", type: "text", label: "Note" }]} />
        <AddRecord table="account_limits" path={P} title="Add an override" defaults={{ daily_queries: 20, plan: "tester" }}
          cols={[{ key: "subject", label: "User ID or device ID", type: "text", required: true, width: "300px" }, { key: "daily_queries", type: "number", label: "Questions / day", min: 0, max: 200, step: 1 }, { key: "plan", type: "select", label: "Plan", options: PLANS.map((p) => ({ value: p, label: p })) }, { key: "note", type: "text", label: "Note" }]} />
      </section>
    </div>
  );
}
