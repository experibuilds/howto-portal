import { supabaseServer } from "@/lib/supabase/server";
import Undo from "./undo";

type H = { id: number; table_name: string; op: string; row_key: string; old_row: Record<string, unknown> | null; new_row: Record<string, unknown> | null; changed_by: string | null; changed_at: string };

function diff(a: Record<string, unknown> | null, b: Record<string, unknown> | null): string {
  if (!a) return "created";
  if (!b) return "deleted";
  return Object.keys(b).filter((k) => k !== "updated_at" && JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .map((k) => `${k}: ${JSON.stringify(a[k])} → ${JSON.stringify(b[k])}`).join("; ");
}

export default async function History() {
  const sb = await supabaseServer();
  const { data } = await sb.from("config_history").select("*").order("changed_at", { ascending: false }).limit(200);
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-4xl font-extrabold tracking-tight">History</h1>
        <p className="text-soft">Every config change — yours and the learner’s (shown as “learner”). Undo restores the row as it was before that change.</p>
      </div>
      <div className="overflow-x-auto rounded-3xl border border-line">
        <table className="table">
          <thead><tr><th>When</th><th>By</th><th>Table</th><th>Row</th><th>Change</th><th /></tr></thead>
          <tbody>
            {((data ?? []) as H[]).map((h) => (
              <tr key={h.id}>
                <td className="whitespace-nowrap font-mono text-xs text-muted">{new Date(h.changed_at).toLocaleString("en-GB")}</td>
                <td className="text-xs">{h.changed_by ? "you" : "learner / seed"}</td>
                <td>{h.table_name}</td>
                <td className="font-mono text-xs">{h.row_key}</td>
                <td className="max-w-[560px] break-words font-mono text-xs text-soft">{h.op === "UPDATE" ? diff(h.old_row, h.new_row) : h.op.toLowerCase()}</td>
                <td><Undo id={h.id} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
