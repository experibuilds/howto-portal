import PendingLink from "@/components/pending-link";
import { supabaseServer } from "@/lib/supabase/server";
import PageHeader, { Section } from "@/components/page-header";
import SettingCard from "@/components/setting-card";
import WeightsEditor, { type WeightRow } from "@/components/weights-editor";
import RecordTable, { AddRecord, type FieldCol } from "@/components/record-table";
import { BlocklistEditor, ModelsEditor, PromptEditor, TextsEditor, ThemeEditor, type BlockTerm, type ModelRow, type PromptInfo, type TextRow } from "@/components/config-editors";
import { GROUPS, SETTINGS, SETTINGS_BY_KEY, type GroupKey, type Json } from "@/lib/settings-schema";
import { PROMPTS } from "@/lib/prompt-defaults";

const P = "/admin/settings";
const TABS = [
  ["engine", "Engine", "Limits, search, answers, learning"],
  ["ranking", "Ranking", "What makes an answer win"],
  ["models", "AI models", "Which AI runs each step"],
  ["prompts", "Prompts", "What the AI is told"],
  ["usernames", "Usernames", "Rules and blocked words"],
  ["catalog", "Intents & places", "Intents, countries, cities"],
  ["app", "App look & texts", "Texts, colours, motion"],
] as const;
type Tab = (typeof TABS)[number][0];

type SettingRow = { key: string; value: Json; description: string | null };

async function regionOptions(sb: Awaited<ReturnType<typeof supabaseServer>>) {
  const { data } = await sb.from("regions").select("code,name").order("code");
  return (data ?? []).map((r) => ({ value: r.code as string, label: r.name as string }));
}

function SettingsGroups({ rows, groups, regions }: { rows: SettingRow[]; groups: GroupKey[]; regions: { value: string; label: string }[] }) {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const unknown = rows.filter((r) => !SETTINGS_BY_KEY.has(r.key));
  return (
    <>
      {groups.map((g) => {
        const defs = SETTINGS.filter((s) => s.group === g && byKey.has(s.key));
        const extra = g === "data" ? unknown : [];
        if (!defs.length && !extra.length) return null;
        return (
          <Section key={g} id={g} title={GROUPS[g].title} blurb={GROUPS[g].blurb}>
            <div className="grid gap-4 xl:grid-cols-2">
              {defs.map((d) => { const r = byKey.get(d.key)!; return <SettingCard key={d.key} k={d.key} value={r.value} description={r.description} regionOptions={regions} />; })}
              {extra.map((r) => <SettingCard key={r.key} k={r.key} value={r.value} description={r.description} regionOptions={regions} />)}
            </div>
          </Section>
        );
      })}
    </>
  );
}

export default async function Settings({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  const tab: Tab = (TABS.find(([k]) => k === sp.tab)?.[0] ?? "engine") as Tab;
  const sb = await supabaseServer();

  let body: React.ReactNode = null;

  if (tab === "engine") {
    const [{ data }, regions] = await Promise.all([sb.from("settings").select("key,value,description").order("key"), regionOptions(sb)]);
    const groups: GroupKey[] = ["limits", "search", "answers", "learning", "regions", "data"];
    body = (
      <>
        <nav className="flex flex-wrap gap-2 text-sm" aria-label="Jump to group">
          {groups.map((g) => <a key={g} href={`#${g}`} className="rounded-full border border-line px-3 py-1 text-soft hover:border-lantern hover:text-paper">{GROUPS[g].title}</a>)}
        </nav>
        <SettingsGroups rows={(data ?? []) as SettingRow[]} groups={groups} regions={regions} />
      </>
    );
  }

  if (tab === "ranking") {
    const [{ data: w }, { data: intents }, regions] = await Promise.all([
      sb.from("ranking_weights").select("id,region,intent,weights").order("region", { nullsFirst: true }).order("intent", { nullsFirst: true }),
      sb.from("intent_types").select("key,label").order("sort"),
      regionOptions(sb),
    ]);
    const names = Object.fromEntries((intents ?? []).map((i) => [i.key as string, ((i.label as Record<string, string>)?.en ?? i.key) as string]));
    body = (
      <Section title="Ranking weights" blurb="Every candidate gets six scores from 0 to 1. The weights decide how much each score counts in the final 0–100 score. The nightly learner can nudge these (capped); every change is in History.">
        <WeightsEditor rows={(w ?? []) as WeightRow[]} intents={names} regions={regions} />
      </Section>
    );
  }

  if (tab === "models") {
    const { data } = await sb.from("models").select("id,role,provider,model,priority,enabled").order("role").order("priority");
    body = (
      <Section title="AI model chain" blurb="Each step tries its models top to bottom. All are on free tiers; the next one is only used when the one above fails or is out of quota.">
        <ModelsEditor rows={(data ?? []) as ModelRow[]} />
      </Section>
    );
  }

  if (tab === "prompts") {
    const { data } = await sb.from("prompts").select("key,body,model_role");
    const rows = new Map((data ?? []).map((r) => [r.key as string, r]));
    const known = Object.entries(PROMPTS).map(([key, d]): PromptInfo => ({
      key, label: d.label, what: d.what, role: (rows.get(key)?.model_role as string) ?? d.role, builtIn: d.default, override: (rows.get(key)?.body as string) ?? null,
    }));
    const extra = (data ?? []).filter((r) => !(r.key in PROMPTS)).map((r): PromptInfo => ({ key: r.key, label: r.key, what: "Custom prompt.", role: r.model_role, builtIn: null, override: r.body }));
    body = (
      <Section title="Prompts" blurb="The instructions each AI step gets. User text is always passed as quoted data, never as instructions. Built-in defaults live in the engine; saving here overrides them, “Reset” goes back.">
        <div className="flex flex-col gap-4">{[...known, ...extra].map((p) => <PromptEditor key={p.key} p={p} />)}</div>
      </Section>
    );
  }

  if (tab === "usernames") {
    const [{ data: s }, { data: bl }, regions] = await Promise.all([
      sb.from("settings").select("key,value,description").in("key", ["username_change_days", "username_hold_days"]),
      sb.from("username_blocklist").select("term,match,note").order("term"),
      regionOptions(sb),
    ]);
    body = (
      <>
        <SettingsGroups rows={(s ?? []) as SettingRow[]} groups={["usernames"]} regions={regions} />
        <Section title="Blocked words" blurb="Checked every time someone picks or changes a username. Format rules (3–20 characters, starts with a letter, no emails/phones/links) always apply on top.">
          <BlocklistEditor rows={(bl ?? []) as BlockTerm[]} />
        </Section>
      </>
    );
  }

  if (tab === "catalog") {
    const [{ data: intents }, { data: regions }, { data: cities }] = await Promise.all([
      sb.from("intent_types").select("key,label,source_group,sort,enabled").order("sort"),
      sb.from("regions").select("code,name,currency,default_lang,langs,enabled").order("code"),
      sb.from("cities").select("id,region,name,aliases,lat,lng").order("region").order("name"),
    ]);
    const groups = [...new Set((intents ?? []).map((i) => i.source_group as string))].sort().map((g) => ({ value: g, label: g }));
    const langs = ["en", "de", "ur", "roman_ur"];
    const intentCols: FieldCol[] = [
      { key: "key", label: "Intent", type: "readonly", render: "mono" },
      { key: "label", label: "Name in the app", type: "langs", langs },
      { key: "source_group", label: "Searches sources tagged", type: "select", options: groups },
      { key: "sort", label: "Order", type: "number", min: 0, max: 999, step: 10 },
      { key: "enabled", label: "Shown", type: "bool", onLabel: "Shown", offLabel: "Hidden" },
    ];
    const regionCols: FieldCol[] = [
      { key: "code", label: "Code", type: "readonly", render: "mono" },
      { key: "name", label: "Name", type: "text", required: true },
      { key: "currency", label: "Currency", type: "text", pattern: "^[A-Z]{3}$", patternHint: "3 capital letters, e.g. EUR", width: "80px" },
      { key: "default_lang", label: "Default language", type: "select", options: langs.map((l) => ({ value: l, label: l })) },
      { key: "langs", label: "Languages", type: "chips", options: langs },
      { key: "enabled", label: "Live", type: "bool", onLabel: "Live", offLabel: "Off" },
    ];
    const cityCols: FieldCol[] = [
      { key: "region", label: "Country", type: "readonly", render: "mono" },
      { key: "name", label: "City", type: "text", required: true },
      { key: "aliases", label: "Other spellings", type: "chips", placeholder: "add spelling" },
      { key: "lat", label: "Latitude", type: "number", min: -90, max: 90, step: 0.0001 },
      { key: "lng", label: "Longitude", type: "number", min: -180, max: 180, step: 0.0001 },
    ];
    body = (
      <>
        <Section title="Intents" blurb="The kinds of request HowTo understands. Each one searches the sources tagged with its group (see Sources).">
          <RecordTable rows={intents ?? []} cols={intentCols} table="intent_types" keys={["key"]} path={P} />
        </Section>
        <Section title="Countries" blurb="Turning a country off stops new questions being answered for it.">
          <RecordTable rows={regions ?? []} cols={regionCols} table="regions" keys={["code"]} path={P} />
        </Section>
        <Section title="Cities" blurb="Known cities with coordinates — used to work out distance and to keep each city’s answers local. Other spellings help match how people write them (e.g. Köln / Koeln / Cologne).">
          <RecordTable rows={cities ?? []} cols={cityCols} table="cities" keys={["id"]} path={P} allowDelete />
          <AddRecord table="cities" path={P} title="Add a city" defaults={{ region: "DE", aliases: [], lat: 0, lng: 0 }}
            cols={[{ key: "region", label: "Country", type: "select", options: (regions ?? []).map((r) => ({ value: r.code as string, label: r.name as string })) }, ...cityCols.slice(1)]} />
        </Section>
      </>
    );
  }

  if (tab === "app") {
    const [{ data: texts }, { data: theme }] = await Promise.all([
      sb.from("ui_texts").select("key,lang,text").order("key"),
      sb.from("theme_tokens").select("mode,tokens"),
    ]);
    const order = ["dark", "light", "motion", "type"];
    body = (
      <>
        <Section title="App texts" blurb="Overrides for the app’s copy, per language. The app reloads them on launch.">
          <TextsEditor rows={(texts ?? []) as TextRow[]} />
        </Section>
        <Section title="Look & motion" blurb="The Lantern design tokens the app reads on launch.">
          <div className="flex flex-col gap-4">
            {(theme ?? []).sort((a, b) => order.indexOf(a.mode) - order.indexOf(b.mode)).map((t) => <ThemeEditor key={t.mode} mode={t.mode} tokens={t.tokens} />)}
          </div>
        </Section>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Settings" purpose="Every knob the engine and app read live (within about a minute). Each control says what it does and what changes if you move it. Every save is versioned — undo here or in History."
        look="the amber line under each control: it tells you the effect before you save." />
      <nav className="-mx-1 flex gap-1 overflow-x-auto border-b border-line pb-px" aria-label="Settings sections">
        {TABS.map(([k, label, hint]) => (
          <PendingLink key={k} href={`${P}?tab=${k}`} title={hint} current={tab === k}
            className={`whitespace-nowrap rounded-t-xl px-4 py-2.5 text-sm ${tab === k ? "border-b-2 border-lantern font-semibold text-paper" : "text-soft hover:text-paper"}`}>
            {label}
          </PendingLink>
        ))}
      </nav>
      {body}
    </div>
  );
}
