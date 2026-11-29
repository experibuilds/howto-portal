import { supabaseServer } from "@/lib/supabase/server";

export default async function Waitlist() {
  const sb = await supabaseServer();
  const { data, count } = await sb.from("waitlist").select("email,region,lang,created_at", { count: "exact" }).order("created_at", { ascending: false }).limit(500);
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Waitlist</h1>
        <p className="text-soft"><span className="font-mono text-lantern">{count ?? 0}</span> people signed up on the landing page.</p>
      </div>
      <div className="overflow-x-auto rounded-3xl border border-line">
        <table className="table">
          <thead><tr><th>Email</th><th>Country</th><th>Lang</th><th>Joined</th></tr></thead>
          <tbody>{(data ?? []).map((w) => <tr key={w.email}><td>{w.email}</td><td>{w.region}</td><td>{w.lang}</td><td className="font-mono text-xs text-muted">{new Date(w.created_at).toLocaleString("en-GB")}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
