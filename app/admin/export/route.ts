import { NextResponse } from "next/server";
import { currentAdmin, supabaseServer } from "@/lib/supabase/server";

// Anonymous training dataset (no user/device ids) as JSON Lines.
export async function GET() {
  if (!(await currentAdmin())) return new NextResponse("not found", { status: 404 });
  const sb = await supabaseServer();
  const lines: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from("training_examples").select("*").order("created_at").range(from, from + 999);
    if (error) return new NextResponse(error.message, { status: 500 });
    (data ?? []).forEach((r) => lines.push(JSON.stringify(r)));
    if (!data || data.length < 1000) break;
  }
  return new NextResponse(lines.join("\n") + "\n", {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Content-Disposition": `attachment; filename="howto-training-${new Date().toISOString().slice(0, 10)}.jsonl"`,
      "Cache-Control": "no-store",
    },
  });
}
