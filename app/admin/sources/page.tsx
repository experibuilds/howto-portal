import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import PageHeader from "@/components/page-header";
import RecordTable, { AddRecord, type FieldCol } from "@/components/record-table";

const KINDS = ["marketplace", "shop", "comparison", "classifieds", "forum", "social", "gov", "legal", "news", "directory", "travel", "education", "services"];
const STATUS = [
  { value: "active", label: "Active — searched" }, { value: "suggested", label: "Suggested — waiting for you" },
  { value: "paused", label: "Paused" }, { value: "rejected", label: "Rejected" },
];
const PER = 50;

export default async function Sources({ searchParams }: { searchParams: Promise<{ region?: string; status?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const sb = await supabaseServer();
  const page = Math.max(1, Number(sp.page) || 1);
  let query = sb.from("sources").select("id,region,domain,name,groups,kind,trust,status,note", { count: "exact" })
    .order("status", { ascending: false }).order("trust", { ascending: false }).range((page - 1) * PER, page * PER - 1);
  if (sp.region) query = query.eq("region", sp.region);
  if (sp.status) query = query.eq("status", sp.status);
  if (sp.q) query = query.ilike("domain", `%${sp.q}%`);
  const [{ data, count }, { data: intents }, { count: waiting }] = await Promise.all([
    query,
    sb.from("intent_types").select("source_group"),
    sb.from("sources").select("id", { count: "exact", head: true }).eq("status", "suggested"),
  ]);
  const groups = [...new Set([...(intents ?? []).map((i) => i.source_group as string), "howto"])].sort();
  const cols: FieldCol[] = [
    { key: "region", label: "Country", type: "readonly", render: "mono" },
    { key: "domain", label: "Site", type: "text", required: true, pattern: "^[a-z0-9.-]+\\.[a-z]{2,}(/[^\\s]*)?$", patternHint: "a domain like kleinanzeigen.de (a path is ok)", width: "190px" },
    { key: "name", label: "Name", type: "text", required: true },
    { key: "groups", label: "Used for (intent groups)", type: "chips", options: groups },
    { key: "kind", label: "Kind", type: "select", options: KINDS.map((k) => ({ value: k, label: k })) },
    { key: "trust", label: "Trust", type: "trust" },
    { key: "status", label: "Status", type: "select", options: STATUS },
  ];
  const href = (patch: Record<string, string>) => "/admin/sources?" + new URLSearchParams(Object.fromEntries(Object.entries({ ...sp, page: "", ...patch }).filter(([, v]) => v)) as Record<string, string>).toString();
  const chip = (label: string, patch: Record<string, string>, on: boolean) => (
    <Link href={href(patch)} className={`rounded-full px-3 py-1.5 text-sm ${on ? "bg-lantern text-night" : "border border-line text-soft hover:bg-slate"}`}>{label}</Link>
  );
  const pages = Math.max(1, Math.ceil((count ?? 0) / PER));
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Sources" purpose="The whitelist: the only sites the engine searches (plus the labelled wider-web fallback). Each source serves some intent groups and has a trust score that feeds ranking."
        look={waiting ? `${waiting} site${waiting === 1 ? "" : "s"} suggested by users via “I know better” — set to Active to approve.` : "trust: higher = this site’s results win more often. The learner nudges it from feedback (see Dashboard)."} />
      <div className="flex flex-wrap items-center gap-2">
        {chip("All countries", { region: "" }, !sp.region)}{chip("Germany", { region: "DE" }, sp.region === "DE")}{chip("Pakistan", { region: "PK" }, sp.region === "PK")}
        <span className="mx-1 h-5 w-px bg-line" />
        {chip("Any status", { status: "" }, !sp.status)}{chip(`Suggested${waiting ? ` (${waiting})` : ""}`, { status: "suggested" }, sp.status === "suggested")}{chip("Active", { status: "active" }, sp.status === "active")}{chip("Paused", { status: "paused" }, sp.status === "paused")}
        <form className="ml-auto flex gap-2">
          {sp.region && <input type="hidden" name="region" value={sp.region} />}{sp.status && <input type="hidden" name="status" value={sp.status} />}
          <input name="q" defaultValue={sp.q} placeholder="Search site…" className="input h-9 w-56" aria-label="Search site" />
        </form>
      </div>
      <RecordTable rows={data ?? []} cols={cols} table="sources" keys={["id"]} path="/admin/sources" allowDelete empty="No sources match." />
      {pages > 1 && (
        <nav className="flex items-center justify-between text-sm">
          {page > 1 ? <Link className="btn-ghost h-9" href={href({ page: String(page - 1) })}>← Previous</Link> : <span />}
          <span className="text-muted">Page {page} of {pages} · {count} sources</span>
          {page < pages ? <Link className="btn-ghost h-9" href={href({ page: String(page + 1) })}>Next →</Link> : <span />}
        </nav>
      )}
      <AddRecord table="sources" path="/admin/sources" title="Add a source" defaults={{ region: "DE", groups: ["marketplace"], kind: "marketplace", trust: 0.7, status: "active" }}
        cols={[{ key: "region", label: "Country", type: "select", options: [{ value: "DE", label: "Germany" }, { value: "PK", label: "Pakistan" }] }, ...cols.slice(1)]} />
    </div>
  );
}
