import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import EditableTable, { AddRow, type Col } from "@/components/editable-table";

const KINDS = ["marketplace", "shop", "comparison", "classifieds", "forum", "social", "gov", "legal", "news", "directory", "travel", "education", "services"];
const STATUS = ["active", "suggested", "paused", "rejected"];

const cols: Col[] = [
  { key: "region", type: "readonly", width: "50px" },
  { key: "domain", type: "text", width: "200px" },
  { key: "name", type: "text" },
  { key: "groups", type: "json", label: "intent groups", width: "220px" },
  { key: "kind", type: "select", options: KINDS },
  { key: "trust", type: "number", width: "90px" },
  { key: "status", type: "select", options: STATUS },
  { key: "note", type: "text" },
];

export default async function Sources({ searchParams }: { searchParams: Promise<{ region?: string; status?: string; q?: string }> }) {
  const sp = await searchParams;
  const sb = await supabaseServer();
  let query = sb.from("sources").select("id,region,domain,name,groups,kind,trust,status,note").order("status", { ascending: false }).order("trust", { ascending: false });
  if (sp.region) query = query.eq("region", sp.region);
  if (sp.status) query = query.eq("status", sp.status);
  if (sp.q) query = query.ilike("domain", `%${sp.q}%`);
  const { data } = await query;
  const chip = (label: string, params: Record<string, string>) => {
    const href = "/admin/sources?" + new URLSearchParams({ ...sp, ...params } as Record<string, string>).toString();
    return <Link href={href} className="rounded-full border border-line px-3 py-1.5 text-sm hover:bg-slate">{label}</Link>;
  };
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Sources</h1>
        <p className="text-soft">The only sites the engine searches (plus the wider-web fallback). Suggested sources come from “I know better” links — set them to active to approve.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {chip("All", { region: "", status: "" })}{chip("Germany", { region: "DE" })}{chip("Pakistan", { region: "PK" })}
        {chip("Suggested", { status: "suggested" })}{chip("Paused", { status: "paused" })}
        <form className="ml-auto"><input name="q" defaultValue={sp.q} placeholder="Search domain…" className="input h-9 w-56" /></form>
      </div>
      <EditableTable rows={data ?? []} cols={cols} table="sources" keys={["id"]} path="/admin/sources" allowDelete />
      <AddRow table="sources" path="/admin/sources"
        cols={[{ key: "region", type: "select", options: ["DE", "PK"] }, { key: "domain" }, { key: "name" }, { key: "groups", type: "json", label: "groups (JSON)" }, { key: "kind", type: "select", options: KINDS }, { key: "trust", type: "number" }]}
        defaults={{ region: "DE", groups: ["marketplace"], kind: "marketplace", trust: 0.7 }} />
    </div>
  );
}
