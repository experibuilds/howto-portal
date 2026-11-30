"use server";
import { revalidatePath } from "next/cache";
import { currentAdmin, supabaseServer } from "@/lib/supabase/server";

// Only these tables can be edited from the portal (the DB's RLS also requires an admin session).
const EDITABLE = new Set([
  "sources", "settings", "ranking_weights", "prompts", "models", "account_limits",
  "ui_texts", "theme_tokens", "regions", "cities", "intent_types", "learned_examples",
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
