import { supabaseServer } from "@/lib/supabase/server";
import EditableTable, { AddRow } from "@/components/editable-table";

const PLANS = ["free", "custom", "tester", "untrusted", "blocked"];

export default async function Accounts() {
  const sb = await supabaseServer();
  const [limits, freePlan, top] = await Promise.all([
    sb.from("account_limits").select("subject,daily_queries,plan,note,updated_at").order("updated_at", { ascending: false }),
    sb.from("settings").select("value").eq("key", "queries_per_device_per_day").maybeSingle(),
    sb.from("queries").select("user_id,device_id").order("created_at", { ascending: false }).limit(1000),
  ]);
  const counts = new Map<string, number>();
  for (const q of top.data ?? []) {
    const s = (q.user_id as string | null) ?? (q.device_id as string | null);
    if (s) counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  const busiest = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15);
  const P = "/admin/accounts";
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Accounts</h1>
        <p className="text-soft">
          Free plan: <span className="font-mono text-lantern">{JSON.stringify(freePlan.data?.value ?? 4)}</span> questions per account per day (change it in Settings).
          Override per account here. <b>untrusted</b> = answers work but feedback is ignored for learning; <b>blocked</b> = no answers (set daily to 0).
        </p>
      </div>
      <EditableTable rows={limits.data ?? []} table="account_limits" keys={["subject"]} path={P} allowDelete
        cols={[{ key: "subject", type: "readonly" }, { key: "daily_queries", type: "number", label: "questions / day" }, { key: "plan", type: "select", options: PLANS }, { key: "note", type: "text" }]} />
      <AddRow table="account_limits" path={P} defaults={{ daily_queries: 20, plan: "tester" }}
        cols={[{ key: "subject", label: "user id or device id" }, { key: "daily_queries", type: "number", label: "questions / day" }, { key: "plan", type: "select", options: PLANS }, { key: "note" }]} />
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-extrabold">Most active accounts (last 1,000 questions)</h2>
        <div className="overflow-x-auto rounded-3xl border border-line">
          <table className="table">
            <thead><tr><th>Account (user or device id)</th><th>Questions</th></tr></thead>
            <tbody>{busiest.map(([s, n]) => <tr key={s}><td className="font-mono text-xs">{s}</td><td className="font-mono">{n}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
