import { supabaseServer } from "@/lib/supabase/server";
import EditableTable, { AddRow } from "@/components/editable-table";

export default async function Settings() {
  const sb = await supabaseServer();
  const [settings, weights, models, prompts, texts, theme] = await Promise.all([
    sb.from("settings").select("key,value,kind,description").order("kind").order("key"),
    sb.from("ranking_weights").select("id,region,intent,weights").order("intent", { nullsFirst: true }),
    sb.from("models").select("id,role,provider,model,priority,enabled").order("role").order("priority"),
    sb.from("prompts").select("key,body,model_role").order("key"),
    sb.from("ui_texts").select("key,lang,text").order("key").order("lang"),
    sb.from("theme_tokens").select("mode,tokens").order("mode"),
  ]);
  const P = "/admin/settings";
  return (
    <div className="flex flex-col gap-10">
      <div>
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Settings</h1>
        <p className="text-soft">Everything the engine and app read live (within ~60 s). Every change is versioned — undo in History.</p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-extrabold">Flags, limits &amp; switches</h2>
        <p className="text-sm text-soft">Values are JSON: <code className="font-mono">true</code>, <code className="font-mono">4</code>, <code className="font-mono">{'{"DE":30}'}</code>. Free plan questions per day = <code className="font-mono">queries_per_device_per_day</code>.</p>
        <EditableTable rows={settings.data ?? []} table="settings" keys={["key"]} path={P}
          cols={[{ key: "key", type: "readonly" }, { key: "value", type: "json", width: "280px" }, { key: "kind", type: "readonly" }, { key: "description", type: "text" }]} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-extrabold">Ranking weights</h2>
        <p className="text-sm text-soft">Most specific match wins (region + intent → intent → default). The learner may adjust these nightly.</p>
        <EditableTable rows={weights.data ?? []} table="ranking_weights" keys={["id"]} path={P} allowDelete
          cols={[{ key: "region", type: "readonly" }, { key: "intent", type: "readonly" }, { key: "weights", type: "json", width: "520px" }]} />
        <AddRow table="ranking_weights" path={P} cols={[{ key: "region", label: "region (DE/PK or empty)" }, { key: "intent", label: "intent (or empty)" }, { key: "weights", type: "json" }]}
          defaults={{ weights: { relevance: 0.3, price: 0.25, trust: 0.15, freshness: 0.1, distance: 0.1, completeness: 0.1 } }} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-extrabold">AI models (fallback order)</h2>
        <EditableTable rows={models.data ?? []} table="models" keys={["id"]} path={P}
          cols={[{ key: "role", type: "readonly" }, { key: "provider", type: "readonly" }, { key: "model", type: "text" }, { key: "priority", type: "number" }, { key: "enabled", type: "bool" }]} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-extrabold">Prompts</h2>
        <EditableTable rows={prompts.data ?? []} table="prompts" keys={["key"]} path={P}
          cols={[{ key: "key", type: "readonly" }, { key: "body", type: "textarea", width: "760px" }, { key: "model_role", type: "select", options: ["fast", "extract", "vision"] }]} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-extrabold">App texts</h2>
        <EditableTable rows={texts.data ?? []} table="ui_texts" keys={["key", "lang"]} path={P} allowDelete
          cols={[{ key: "key", type: "readonly" }, { key: "lang", type: "readonly" }, { key: "text", type: "text" }]} />
        <AddRow table="ui_texts" path={P} cols={[{ key: "key" }, { key: "lang", type: "select", options: ["en", "de", "ur", "roman_ur"] }, { key: "text" }]} defaults={{ lang: "en" }} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-extrabold">Theme tokens</h2>
        <EditableTable rows={theme.data ?? []} table="theme_tokens" keys={["mode"]} path={P}
          cols={[{ key: "mode", type: "readonly" }, { key: "tokens", type: "json", width: "760px" }]} />
      </section>
    </div>
  );
}
