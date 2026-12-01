"use server";
import { revalidatePath } from "next/cache";
import { currentAdmin, supabaseServer } from "@/lib/supabase/server";
import { METRICS, defFor, validate, type Json, type MetricKey } from "@/lib/settings-schema";

// Only these tables can be edited from the portal (the DB's RLS also requires an admin session).
const EDITABLE = new Set([
  "sources", "settings", "ranking_weights", "prompts", "models", "account_limits",
  "ui_texts", "theme_tokens", "regions", "cities", "intent_types", "learned_examples", "username_blocklist",
]);

type Match = Record<string, string | number>;
type Result = { ok: true } | { ok: false; error: string };

async function guard(table?: string) {
  if (table && !EDITABLE.has(table)) throw new Error("table not editable");
  const admin = await currentAdmin();
  if (!admin) throw new Error("not an admin");
  return supabaseServer();
}

function applyMatch<T extends { eq: (c: string, v: string | number) => T }>(q: T, match: Match): T {
  return Object.entries(match).reduce((acc, [k, v]) => acc.eq(k, v), q);
}

export async function updateRow(table: string, match: Match, patch: Record<string, unknown>, path = "/admin"): Promise<Result> {
  try {
    const sb = await guard(table);
    const { error } = await applyMatch(sb.from(table).update(patch), match);
    if (error) return { ok: false, error: error.message };
    revalidatePath(path);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function insertRow(table: string, row: Record<string, unknown>, path = "/admin"): Promise<Result> {
  try {
    const sb = await guard(table);
    const { error } = await sb.from(table).insert(row);
    if (error) return { ok: false, error: error.message };
    revalidatePath(path);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function deleteRow(table: string, match: Match, path = "/admin"): Promise<Result> {
  try {
    const sb = await guard(table);
    const { error } = await applyMatch(sb.from(table).delete(), match);
    if (error) return { ok: false, error: error.message };
    revalidatePath(path);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function rollback(historyId: number): Promise<Result> {
  try {
    const sb = await guard();
    const { error } = await sb.rpc("rollback_config", { history_id: historyId });
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/history");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function runLearner(): Promise<Result> {
  try {
    const sb = await guard();
    const { error } = await sb.rpc("admin_run_learner");
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function signOut() {
  const sb = await supabaseServer();
  await sb.auth.signOut();
}

// ── accounts (#9/#10): rename, lock username, block ──
export async function adminRename(userId: string, name: string): Promise<Result> {
  try {
    const sb = await guard();
    const { data, error } = await sb.rpc("admin_set_username", { p_user: userId, p_name: name.trim() });
    if (error) return { ok: false, error: error.message };
    const r = data as { ok: boolean; error?: string };
    if (!r.ok) return { ok: false, error: r.error ?? "could not rename" };
    revalidatePath("/admin/accounts");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function setUsernameLock(userId: string, locked: boolean): Promise<Result> {
  try {
    const sb = await guard();
    const { error } = await sb.from("profiles").update({ username_locked: locked }).eq("user_id", userId);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/accounts");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function setPlan(userId: string, plan: string, daily: number | null, note?: string): Promise<Result> {
  try {
    const sb = await guard("account_limits");
    if (plan === "free" && daily == null) {
      const { error } = await sb.from("account_limits").delete().eq("subject", userId);
      if (error) return { ok: false, error: error.message };
    } else {
      const { error } = await sb.from("account_limits").upsert({ subject: userId, plan, daily_queries: plan === "blocked" ? 0 : (daily ?? 4), note: note ?? null, updated_at: new Date().toISOString() });
      if (error) return { ok: false, error: error.message };
    }
    revalidatePath("/admin/accounts");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

// ── settings (#2): validated against the typed schema on the server too ──
type Saved = { ok: true; historyId: number | null } | { ok: false; error: string };

async function lastHistoryId(sb: Awaited<ReturnType<typeof supabaseServer>>, table: string, rowKey: string): Promise<number | null> {
  const { data } = await sb.from("config_history").select("id").eq("table_name", table).eq("row_key", rowKey).order("id", { ascending: false }).limit(1);
  return (data?.[0]?.id as number | undefined) ?? null;
}

export async function saveSetting(key: string, value: Json): Promise<Saved> {
  try {
    const sb = await guard("settings");
    const { data: row } = await sb.from("settings").select("value,description").eq("key", key).maybeSingle();
    if (!row) return { ok: false, error: "unknown setting" };
    const err = validate(defFor(key, row.value as Json, row.description as string | null), value);
    if (err) return { ok: false, error: err };
    const { error } = await sb.from("settings").update({ value }).eq("key", key);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/settings");
    return { ok: true, historyId: await lastHistoryId(sb, "settings", key) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function undoChange(historyId: number, path = "/admin/settings"): Promise<Result> {
  const r = await rollback(historyId);
  if (r.ok) revalidatePath(path);
  return r;
}

/** Impact preview on real recent data, for the settings where we can compute it cheaply. */
export async function previewSetting(key: string, value: Json): Promise<string | null> {
  try {
    const sb = await guard();
    const since = new Date(Date.now() - 14 * 86400e3).toISOString();
    if (key === "queries_per_device_per_day" && typeof value === "number") {
      const [{ data }, { data: over }] = await Promise.all([
        sb.from("queries").select("user_id,created_at").gte("created_at", since).eq("cached", false).is("error", null).is("clarifying_question", null).not("user_id", "is", null).limit(5000),
        sb.from("account_limits").select("subject"),
      ]);
      const skip = new Set((over ?? []).map((r) => r.subject as string));
      const perDay = new Map<string, number>();
      for (const q of data ?? []) {
        if (skip.has(q.user_id as string)) continue;
        const k = `${q.user_id}|${(q.created_at as string).slice(0, 10)}`;
        perDay.set(k, (perDay.get(k) ?? 0) + 1);
      }
      const days = perDay.size;
      const blocked = [...perDay.values()].filter((c) => c > value).length;
      const users = new Set([...perDay.entries()].filter(([, c]) => c > value).map(([k]) => k.split("|")[0])).size;
      if (!days) return "No free-plan questions in the last 14 days to preview against.";
      return `Last 14 days: ${blocked} of ${days} user-days would have hit this limit (${users} account${users === 1 ? "" : "s"}).`;
    }
    if (key === "open_web_fallback") {
      const { data } = await sb.from("pipeline_daily").select("no_results,open_web_tried,open_web_answers,questions").gte("day", since.slice(0, 10));
      if (!data?.length) return null;
      const s = (k: string) => data.reduce((a, r) => a + Number((r as Record<string, number>)[k] ?? 0), 0);
      return `Last 14 days: ${s("open_web_answers")} answers came from the wider web; ${s("no_results")} questions still ended with nothing found (of ${s("questions")}).`;
    }
    return null;
  } catch {
    return null;
  }
}

// ── ranking weights: linked sliders + preview on recent answers ──
type WeightPreview = { questions: number; changed: number; examples: { q: string; from: string; to: string }[] };

export async function previewWeights(region: string | null, intent: string | null, weights: Record<MetricKey, number>, current: Record<MetricKey, number>): Promise<WeightPreview | { error: string }> {
  try {
    const sb = await guard();
    let q = sb.from("queries").select("text,region,intent,answers(rank,title,metrics)").is("error", null).eq("cached", false)
      .order("created_at", { ascending: false }).limit(300);
    if (region) q = q.eq("region", region);
    if (intent) q = q.eq("intent->>type", intent);
    const { data, error } = await q;
    if (error) return { error: error.message };
    const score = (m: Record<string, number>, w: Record<string, number>) => {
      const ws = METRICS.reduce((a, k) => a + Math.max(0, w[k.key] ?? 0), 0) || 1;
      return METRICS.reduce((a, k) => a + Math.max(0, w[k.key] ?? 0) * Number(m?.[k.key] ?? 0), 0) / ws;
    };
    let n = 0, changed = 0;
    const examples: WeightPreview["examples"] = [];
    for (const row of data ?? []) {
      const ans = ((row.answers ?? []) as { rank: number; title: string; metrics: Record<string, number> }[]).filter((a) => a.metrics);
      if (ans.length < 2) continue;
      n++;
      const best = (w: Record<string, number>) => [...ans].sort((a, b) => score(b.metrics, w) - score(a.metrics, w))[0];
      const before = best(current), after = best(weights);
      if (before.title !== after.title) {
        changed++;
        if (examples.length < 3) examples.push({ q: String(row.text).slice(0, 90), from: before.title, to: after.title });
      }
    }
    return { questions: n, changed, examples };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function saveWeights(id: number | null, region: string | null, intent: string | null, weights: Record<MetricKey, number>): Promise<Result> {
  try {
    const sb = await guard("ranking_weights");
    const sum = METRICS.reduce((a, k) => a + (weights[k.key] ?? 0), 0);
    if (Math.abs(sum - 1) > 0.011 || METRICS.some((k) => !(weights[k.key] >= 0 && weights[k.key] <= 1))) return { ok: false, error: "weights must add up to 100%" };
    const clean = Object.fromEntries(METRICS.map((k) => [k.key, Math.round((weights[k.key] ?? 0) * 100) / 100]));
    const { error } = id
      ? await sb.from("ranking_weights").update({ weights: clean }).eq("id", id)
      : await sb.from("ranking_weights").insert({ region: region || null, intent: intent || null, weights: clean });
    if (error) return { ok: false, error: /duplicate|unique/i.test(error.message) ? "that scope already has weights" : error.message };
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

// ── AI models: reorder within a role ──
export async function reorderModels(ids: number[]): Promise<Result> {
  try {
    const sb = await guard("models");
    for (const [i, id] of ids.entries()) {
      const { error } = await sb.from("models").update({ priority: (i + 1) * 10 }).eq("id", id);
      if (error) return { ok: false, error: error.message };
    }
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

// ── prompts: override or reset to the engine's built-in text ──
export async function savePrompt(key: string, body: string, role: string): Promise<Result> {
  try {
    const sb = await guard("prompts");
    if (!["intent_parse", "extract", "refine"].includes(key) && !/^[a-z_]{2,40}$/.test(key)) return { ok: false, error: "bad key" };
    if (body.trim().length < 40) return { ok: false, error: "Prompt is too short to work (min 40 characters)." };
    if (body.length > 8000) return { ok: false, error: "Prompt is too long (max 8,000 characters)." };
    if (!["fast", "extract", "vision"].includes(role)) return { ok: false, error: "bad model role" };
    const { error } = await sb.from("prompts").upsert({ key, body, model_role: role });
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function resetPrompt(key: string): Promise<Result> {
  return deleteRow("prompts", { key }, "/admin/settings");
}
