import { supabaseServer } from "@/lib/supabase/server";
import PageHeader from "@/components/page-header";

export default async function Waitlist() {
  const sb = await supabaseServer();
  const { data, count } = await sb.from("waitlist").select("email,region,lang,created_at", { count: "exact" }).order("created_at", { ascending: false }).limit(500);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Waitlist" purpose={`${count ?? 0} people signed up on the landing page (gethowto.vercel.app) to hear when HowTo launches.`}
        look="country and language — they show where demand is." />
      <div className="overflow-x-auto rounded-3xl border border-line">
        <table className="table">
          <thead><tr><th>Email</th><th>Country</th><th>Lang</th><th>Joined</th></tr></thead>
          <tbody>{(data ?? []).map((w) => <tr key={w.email}><td>{w.email}</td><td>{w.region}</td><td>{w.lang}</td><td className="font-mono text-xs text-muted">{new Date(w.created_at).toLocaleString("en-GB")}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
