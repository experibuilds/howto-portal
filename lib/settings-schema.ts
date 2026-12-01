// Typed settings schema (#2): every key in the `settings` table → control type, range, default, plain-language text.
// The Settings page renders controls from this automatically; a key that isn't listed here still gets a proper
// control inferred from its value (see inferField), so new engine settings never fall back to raw JSON.

export type Unit = "count" | "percent" | "km" | "hours" | "days" | "seconds" | "chars" | "ratio" | "rate";

export type Field =
  | { type: "number"; min: number; max: number; step: number; unit?: Unit; suffix?: string }
  | { type: "bool"; onLabel?: string; offLabel?: string }
  | { type: "choice"; options: { value: string; label: string }[]; optionsFrom?: "regions" }
  | { type: "list"; options?: string[]; ordered?: boolean; placeholder?: string }
  | { type: "map"; keys?: { key: string; label: string; hint?: string }[]; allowAdd?: boolean; keyPattern?: string; keyHint?: string;
      min: number; max: number; step: number; unit?: Unit; suffix?: string }
  | { type: "text"; maxLength?: number };

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

export type SettingDef = {
  key: string;
  group: GroupKey;
  label: string;
  what: string;                       // one line: what it does
  field: Field;
  default: Json;
  low?: string;                       // what the low / off end means
  high?: string;                      // what the high / on end means
  impact?: (v: Json, prev: Json) => string;   // live hint while the control moves
  danger?: (v: Json) => string | null;          // warning shown for risky values
  inferred?: boolean;                 // not in the schema yet: no known default
};

export const GROUPS = {
  limits: { title: "Limits & access", blurb: "How much people can use HowTo, and the brakes that protect the free AI and search quotas." },
  search: { title: "Search", blurb: "Where the engine looks and how many results it reads before picking an answer." },
  answers: { title: "Answers", blurb: "What the app shows once the engine has picked." },
  learning: { title: "Learning", blurb: "How careful the nightly learner is before it changes trust, weights or examples. Stricter = slower but harder to game." },
  usernames: { title: "Usernames", blurb: "Rules for the name each user picks on first launch." },
  regions: { title: "Countries & money", blurb: "Fallback country and currency conversion for budgets." },
  data: { title: "Data", blurb: "What is kept." },
} as const;
export type GroupKey = keyof typeof GROUPS;

const n = (v: Json) => (typeof v === "number" ? v : Number(v));
const pct = (v: Json) => `${Math.round(n(v) * 100)}%`;
const plural = (x: number, one: string, many = one + "s") => `${x} ${x === 1 ? one : many}`;
const obj = (v: Json) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, Json>) : {});

export const SETTINGS: SettingDef[] = [
  // ── limits & access ──
  {
    key: "queries_per_device_per_day", group: "limits", label: "Free questions per user per day",
    what: "How many fresh answers each free account gets per day. Reopening history, cached answers and “nothing found” never count.",
    field: { type: "number", min: 0, max: 50, step: 1, unit: "count", suffix: "/ day" }, default: 4,
    low: "0 = free users can’t ask at all", high: "50 = burns the free AI quota fast",
    impact: (v, p) => `${n(p) !== n(v) ? `${n(p)} → ${n(v)}: ` : ""}Each free user can ask ${plural(n(v), "question")} a day. Testers and per-account overrides are not affected.`,
    danger: (v) => (n(v) === 0 ? "Nobody on the free plan can ask anything." : null),
  },
  {
    key: "global_queries_per_day", group: "limits", label: "Daily stop for everyone",
    what: "A hard ceiling on fresh answers across all users per day, so the free tiers can’t be drained.",
    field: { type: "number", min: 50, max: 10000, step: 50, unit: "count", suffix: "/ day" }, default: 2000,
    low: "low = safe, but users get “try again tomorrow” early", high: "high = may hit provider limits first",
    impact: (v) => `After ${n(v).toLocaleString("en")} fresh answers in one day, new searches pause until the next day.`,
  },
  {
    key: "queries_per_ip_per_minute", group: "limits", label: "Questions per network per minute",
    what: "Burst protection per IP address — stops scripts hammering the engine.",
    field: { type: "number", min: 1, max: 60, step: 1, unit: "rate", suffix: "/ min" }, default: 10,
    impact: (v) => `A single network can send at most ${n(v)} questions a minute; people behind one Wi-Fi share this.`,
  },
  {
    key: "provider_daily_quota", group: "limits", label: "Daily budget per provider",
    what: "Calls the engine may make to each AI or search provider per rolling day. When one is used up the engine skips it.",
    field: {
      type: "map", min: 0, max: 5000, step: 10, unit: "count", suffix: "calls",
      keys: [
        { key: "groq", label: "Groq (AI)", hint: "≈ 2 calls per question; free tier ≈ 200k tokens/day per model" },
        { key: "keenable", label: "Keenable (search)", hint: "100k requests/month" },
        { key: "tavily", label: "Tavily (search)", hint: "1,000 credits/month ≈ 30/day" },
        { key: "exa", label: "Exa (search)", hint: "$10/month credit" },
      ],
      allowAdd: true, keyPattern: "^[a-z][a-z0-9_]{1,20}$", keyHint: "provider name, e.g. gemini",
    },
    default: { groq: 1800, keenable: 3000, tavily: 30, exa: 60 },
    impact: (v) => {
      const m = obj(v);
      return `Up to ≈ ${Math.floor(n(m.groq ?? 0) / 2)} fresh questions/day before the AI budget runs out (2 Groq calls each).`;
    },
  },
  {
    key: "require_auth", group: "limits", label: "Only the app can ask",
    what: "Requires a signed-in app user (or the internal key) for every question.",
    field: { type: "bool", onLabel: "App users only", offLabel: "Open to anyone" }, default: true,
    impact: (v) => (v ? "Only the HowTo app and your evals can call the engine." : "Anyone who finds the API address can use your quotas."),
    danger: (v) => (v ? null : "Leaves the engine open to the whole internet."),
  },
  {
    key: "maintenance_mode", group: "limits", label: "Maintenance mode",
    what: "Pauses the engine for app users (they see a maintenance message). Evals with the internal key still work.",
    field: { type: "bool", onLabel: "Paused", offLabel: "Running" }, default: false,
    impact: (v) => (v ? "App users can’t ask anything right now." : "Engine is open to app users."),
    danger: (v) => (v ? "The app is down for everyone while this is on." : null),
  },

  // ── search ──
  {
    key: "search_providers", group: "search", label: "Search providers",
    what: "Which search APIs are asked. They all run at the same time; order only matters for the wider-web fallback (first two).",
    field: { type: "list", options: ["keenable", "tavily", "exa"], ordered: true }, default: ["keenable", "tavily", "exa"],
    impact: (v) => {
      const l = Array.isArray(v) ? v : [];
      return l.length ? `${l.length} provider${l.length > 1 ? "s" : ""} searched in parallel. Fewer = saves quota but finds fewer listings.` : "No provider: every question returns “nothing found”.";
    },
    danger: (v) => (Array.isArray(v) && v.length === 0 ? "With no provider the engine can’t find anything." : null),
  },
  {
    key: "results_per_provider", group: "search", label: "Results per provider",
    what: "How many results each search provider returns per query.",
    field: { type: "number", min: 1, max: 20, step: 1, unit: "count" }, default: 8,
    impact: (v) => `Up to ${n(v) * 3} raw results per question (with 3 providers) before filtering.`,
  },
  {
    key: "max_candidates", group: "search", label: "Results the AI reads",
    what: "After filtering to trusted sources, the top results the AI actually reads and compares.",
    field: { type: "number", min: 4, max: 30, step: 1, unit: "count" }, default: 16,
    low: "fewer = faster, cheaper, may miss the best one", high: "more = better choice, slower and more tokens",
    impact: (v, p) => (n(v) === n(p) ? `The AI compares ${n(v)} results per question.` : `${n(p)} → ${n(v)}: the AI compares ${n(v)} results. Roughly ${n(v) > n(p) ? "+" : ""}${Math.round(((n(v) - n(p)) / Math.max(1, n(p))) * 100)}% tokens and reading time.`),
  },
  {
    key: "result_text_chars", group: "search", label: "Text read per result",
    what: "How many characters of each result’s text are sent to the AI.",
    field: { type: "number", min: 200, max: 1500, step: 50, unit: "chars", suffix: "chars" }, default: 550,
    impact: (v) => `≈ ${Math.round((n(v) * 16) / 4).toLocaleString("en")} tokens of result text per question at 16 results. More text = better prices/steps found, but slower and fewer free questions per day.`,
  },
  {
    key: "open_web_fallback", group: "search", label: "Search the wider web when trusted sources find nothing",
    what: "If no whitelisted source has anything usable, do one country-scoped search of the whole web. Those answers are labelled and get lower trust.",
    field: { type: "bool", onLabel: "On", offLabel: "Off" }, default: true,
    impact: (v) => (v
      ? "ON = when your trusted sources have nothing, users get a labelled “found on the wider web” answer instead of nothing."
      : "OFF = only your trusted sources. When they have nothing, users get “nothing found” (see the no-results rate on the Dashboard)."),
  },
  {
    key: "open_web_trust", group: "search", label: "Trust given to wider-web results",
    what: "The trust score a wider-web result gets (whitelisted sources have their own trust on the Sources page).",
    field: { type: "number", min: 0, max: 1, step: 0.05, unit: "percent" }, default: 0.35,
    impact: (v) => `Wider-web answers start at ${pct(v)} trust — ${n(v) < 0.5 ? "they only win when nothing trusted is close" : "they can beat weaker whitelisted sources"}.`,
  },
  {
    key: "default_radius_km", group: "search", label: "How far is still “nearby”",
    what: "Marketplace, rental and service results farther than this from the user are dropped (unless they ship nationwide).",
    field: { type: "map", min: 2, max: 200, step: 1, unit: "km", suffix: "km", keys: [{ key: "DE", label: "Germany" }, { key: "PK", label: "Pakistan" }] },
    default: { DE: 30, PK: 25 },
    impact: (v) => Object.entries(obj(v)).map(([k, x]) => `${k}: results beyond ${n(x)} km are dropped`).join(" · "),
  },
  {
    key: "cache_ttl_hours", group: "search", label: "Reuse an answer for…",
    what: "If someone asks the same thing in the same place within this time, they get the saved answer instantly (free, doesn’t count).",
    field: {
      type: "map", min: 0, max: 336, step: 1, unit: "hours", suffix: "h",
      keys: [
        { key: "marketplace", label: "Used items / marketplaces", hint: "listings sell fast" },
        { key: "rent", label: "Renting" }, { key: "shop", label: "Shops (new items)" },
        { key: "gov", label: "Government paperwork" }, { key: "legal", label: "Legal" }, { key: "business", label: "Business" },
        { key: "default", label: "Everything else" },
      ],
      allowAdd: true, keyPattern: "^[a-z_]{2,30}$", keyHint: "source group, e.g. services",
    },
    default: { marketplace: 3, rent: 6, shop: 12, gov: 168, legal: 168, business: 168, default: 24 },
    impact: (v) => `Shorter = fresher listings but more AI calls. Marketplaces: ${n(obj(v).marketplace ?? 0)} h, paperwork: ${n(obj(v).gov ?? 0)} h.`,
  },

  // ── answers ──
  {
    key: "show_alternatives", group: "answers", label: "Show 2 alternatives",
    what: "Show the top pick plus two runner-ups the user can swipe to.",
    field: { type: "bool" }, default: true,
    impact: (v) => (v ? "Users see the pick + 2 alternatives." : "Users see only the top pick."),
  },
  {
    key: "max_clarifying_questions", group: "answers", label: "Follow-up questions the engine may ask",
    what: "If a request is too vague, the engine may ask this many questions before searching (separate from the optional “Add details” step).",
    field: { type: "number", min: 0, max: 3, step: 1, unit: "count" }, default: 1,
    impact: (v) => (n(v) === 0 ? "Never asks back — always guesses sensible defaults." : `May ask up to ${plural(n(v), "question")} when a request is too vague.`),
  },
  {
    key: "require_source_for_numbers", group: "answers", label: "Fees and deadlines only with a source",
    what: "Numbers in steps (fees, thresholds, deadlines) are shown only if the source text actually contains them.",
    field: { type: "bool" }, default: true,
    impact: (v) => (v ? "Unverified numbers are removed from steps." : "The AI’s numbers are shown even if no source backs them."),
    danger: (v) => (v ? null : "Users may see made-up fees or deadlines."),
  },
  {
    key: "urdu_script_enabled", group: "answers", label: "Urdu (Arabic script)",
    what: "Offer Urdu in Nastaliq script in the app (Roman Urdu is always available).",
    field: { type: "bool" }, default: true,
  },
  {
    key: "feedback_enabled", group: "answers", label: "Feedback buttons",
    what: "“I went with it” and “I know better” in the app.",
    field: { type: "bool" }, default: true,
    impact: (v) => (v ? "Users can send feedback; the learner uses it." : "No feedback is collected — the engine stops learning."),
  },

  // ── learning ──
  {
    key: "learning_enabled", group: "learning", label: "Nightly learning",
    what: "Every night at 02:41 the learner adjusts source trust, ranking weights and examples from cleaned feedback.",
    field: { type: "bool", onLabel: "Learning", offLabel: "Frozen" }, default: true,
    impact: (v) => (v ? "The engine keeps improving from feedback." : "Everything stays exactly as configured."),
  },
  {
    key: "learning_min_distinct_accounts", group: "learning", label: "Different people needed",
    what: "Distinct accounts that must agree before any learned change.",
    field: { type: "number", min: 1, max: 50, step: 1, unit: "count", suffix: "accounts" }, default: 5,
    low: "1 = one person can move things (easy to game)", high: "high = very safe, learns slowly",
    impact: (v) => `A change needs feedback from at least ${plural(n(v), "different account")}.`,
    danger: (v) => (n(v) < 3 ? "One or two fake accounts could shift rankings." : null),
  },
  {
    key: "learning_min_feedback", group: "learning", label: "Feedback needed per source",
    what: "Feedback events on a source before its trust is adjusted.",
    field: { type: "number", min: 1, max: 50, step: 1, unit: "count" }, default: 5,
    impact: (v) => `A source’s trust changes only after ${plural(n(v), "feedback event")}.`,
  },
  {
    key: "learning_min_weight_samples", group: "learning", label: "Feedback needed to retune weights",
    what: "Feedback events for one country + intent before its ranking weights are tuned.",
    field: { type: "number", min: 5, max: 200, step: 5, unit: "count" }, default: 20,
    impact: (v) => `Weights for e.g. “buy used in Germany” change only after ${n(v)} feedback events there.`,
  },
  {
    key: "learning_max_step", group: "learning", label: "Biggest change per night",
    what: "The most any single weight or trust can move in one night.",
    field: { type: "number", min: 0.01, max: 0.2, step: 0.01, unit: "percent" }, default: 0.05,
    impact: (v) => `Each weight moves by at most ${pct(v)} per night — a bad night can be undone in History.`,
  },
  {
    key: "learning_examples_per_intent", group: "learning", label: "Learned examples shown to the AI",
    what: "Answers people acted on, given to the AI as examples of good picks for the same intent.",
    field: { type: "number", min: 0, max: 10, step: 1, unit: "count" }, default: 3,
    impact: (v) => (n(v) === 0 ? "The AI gets no learned examples." : `Up to ${plural(n(v), "example")} per question (more = more tokens).`),
  },
  {
    key: "learning_max_feedback_per_account_day", group: "learning", label: "Feedback that counts per account per day",
    what: "Feedback beyond this per account per day is stored but ignored by the learner.",
    field: { type: "number", min: 1, max: 20, step: 1, unit: "count" }, default: 3,
    impact: (v) => `One account can influence learning at most ${plural(n(v), "time")} a day.`,
  },
  {
    key: "learning_min_seconds_after_answer", group: "learning", label: "Ignore feedback faster than",
    what: "Feedback sent within this many seconds of the answer is treated as a reflex tap and ignored.",
    field: { type: "number", min: 0, max: 60, step: 1, unit: "seconds", suffix: "s" }, default: 8,
    impact: (v) => `Taps within ${n(v)} s of seeing the answer don’t count.`,
  },
  {
    key: "learning_acted_requires_open", group: "learning", label: "“I went with it” needs an opened link",
    what: "Only count “I went with it” if the user opened the link first.",
    field: { type: "bool" }, default: true,
    impact: (v) => (v ? "Blind taps without opening the link don’t count." : "Any tap counts, even without looking."),
  },
  {
    key: "learning_disagreement_cutoff", group: "learning", label: "Ignore accounts that always disagree",
    what: "Accounts that disagree with everyone else more than this share of the time are ignored.",
    field: { type: "number", min: 0.5, max: 1, step: 0.05, unit: "percent" }, default: 0.85,
    impact: (v) => (n(v) >= 1 ? "Nobody is ignored for disagreeing." : `Accounts disagreeing with the majority over ${pct(v)} of the time are ignored.`),
  },

  // ── usernames ──
  {
    key: "username_change_days", group: "usernames", label: "Days between username changes",
    what: "How long a user must wait between changes. The first pick is always free.",
    field: { type: "number", min: 0, max: 365, step: 1, unit: "days", suffix: "days" }, default: 30,
    impact: (v) => (n(v) === 0 ? "Users can change their name any time." : `After a change, the next one is possible ${plural(n(v), "day")} later (≈ ${Math.max(1, Math.round(30 / Math.max(1, n(v))))}× a month at most).`),
  },
  {
    key: "username_hold_days", group: "usernames", label: "Old name reserved for",
    what: "After a change or account deletion, the old name stays blocked so nobody can grab it right away.",
    field: { type: "number", min: 0, max: 90, step: 1, unit: "days", suffix: "days" }, default: 14,
    impact: (v) => (n(v) === 0 ? "Old names are free immediately (impersonation risk)." : `An old name becomes available ${plural(n(v), "day")} after it was dropped.`),
  },

  // ── countries & money ──
  {
    key: "default_region", group: "regions", label: "Country when nothing else tells",
    what: "Used only when the request has no country, city, location or written currency. Language never decides the country.",
    field: { type: "choice", options: [{ value: "DE", label: "Germany" }, { value: "PK", label: "Pakistan" }], optionsFrom: "regions" }, default: "DE",
    impact: (v) => `A request with no hints is answered for ${v === "PK" ? "Pakistan" : v === "DE" ? "Germany" : String(v)}.`,
  },
  {
    key: "fx_rates", group: "regions", label: "Exchange rates for budgets",
    what: "Converts a budget written in another currency (e.g. “1 lakh” while in Germany) into the local currency.",
    field: { type: "map", min: 0.0001, max: 100000, step: 0.01, unit: "ratio", keys: [{ key: "EUR_PKR", label: "1 EUR in PKR" }], allowAdd: true, keyPattern: "^[A-Z]{3}_[A-Z]{3}$", keyHint: "FROM_TO, e.g. USD_PKR" },
    default: { EUR_PKR: 320 },
    impact: (v) => {
      const r = n(obj(v).EUR_PKR ?? 0);
      return r ? `1 EUR = ${r} PKR → “1 lakh” (100,000 PKR) in Germany becomes ≈ €${Math.round(100000 / r).toLocaleString("en")}.` : "No EUR↔PKR rate: foreign-currency budgets are ignored.";
    },
  },

  // ── data ──
  {
    key: "retention_days", group: "data", label: "Keep question logs for",
    what: "Days to keep questions, answers and feedback. 0 = forever (needed for learning and training data).",
    field: { type: "number", min: 0, max: 3650, step: 30, unit: "days", suffix: "days" }, default: 0,
    impact: (v) => (n(v) === 0 ? "Everything is kept forever." : `Logs older than ${n(v)} days are deleted nightly — learning loses that history.`),
    danger: (v) => (n(v) === 0 ? null : "Old questions and feedback will be deleted for good."),
  },
];

export const SETTINGS_BY_KEY = new Map(SETTINGS.map((s) => [s.key, s]));

const human = (k: string) => k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** A key the schema doesn't know yet still gets a real control, inferred from its current value. */
export function inferField(key: string, value: Json, description?: string | null): SettingDef {
  let field: Field;
  if (typeof value === "boolean") field = { type: "bool" };
  else if (typeof value === "number") {
    const max = value <= 1 && value >= 0 && !Number.isInteger(value) ? 1 : Math.max(10, Math.ceil(Math.abs(value) * 4));
    field = max === 1 ? { type: "number", min: 0, max: 1, step: 0.01, unit: "percent" } : { type: "number", min: 0, max, step: 1 };
  } else if (Array.isArray(value) && value.every((x) => typeof x === "string")) field = { type: "list" };
  else if (value && typeof value === "object" && !Array.isArray(value) && Object.values(value).every((x) => typeof x === "number")) {
    const mx = Math.max(10, ...Object.values(value as Record<string, number>).map((x) => Math.ceil(x * 4)));
    field = { type: "map", min: 0, max: mx, step: 1, allowAdd: true };
  } else field = { type: "text" };
  return { key, group: "data", label: human(key), what: description || "New setting — not described yet.", field, default: value, inferred: true };
}

export function defFor(key: string, value: Json, description?: string | null): SettingDef {
  return SETTINGS_BY_KEY.get(key) ?? inferField(key, value, description);
}

/** Server and client both validate with this: invalid values are blocked before saving. */
export function validate(def: SettingDef, v: Json): string | null {
  const f = def.field;
  const inRange = (x: unknown, min: number, max: number) => typeof x === "number" && Number.isFinite(x) && x >= min && x <= max;
  switch (f.type) {
    case "number": return inRange(v, f.min, f.max) ? null : `Must be a number from ${f.min} to ${f.max}.`;
    case "bool": return typeof v === "boolean" ? null : "Must be on or off.";
    case "choice": return typeof v === "string" && v.length > 0 && v.length < 40 ? null : "Pick one option.";
    case "text": return typeof v === "string" && v.length <= (f.maxLength ?? 2000) ? null : "Text too long.";
    case "list":
      if (!Array.isArray(v) || !v.every((x) => typeof x === "string" && x.trim().length > 0 && x.length < 80)) return "Each item must be a short text.";
      if (new Set(v).size !== v.length) return "Duplicate item.";
      if (f.options && !v.every((x) => f.options!.includes(x as string))) return `Allowed: ${f.options.join(", ")}.`;
      return null;
    case "map": {
      if (!v || typeof v !== "object" || Array.isArray(v)) return "Invalid values.";
      for (const [k, x] of Object.entries(v)) {
        if (f.keyPattern && !new RegExp(f.keyPattern).test(k) && !f.keys?.some((d) => d.key === k)) return `“${k}” isn’t a valid name (${f.keyHint ?? f.keyPattern}).`;
        if (!inRange(x, f.min, f.max)) return `${k}: must be from ${f.min} to ${f.max}.`;
      }
      return null;
    }
  }
}

export function formatValue(def: SettingDef, v: Json): string {
  const f = def.field;
  if (f.type === "bool") return v ? (f.onLabel ?? "On") : (f.offLabel ?? "Off");
  if (f.type === "number") return f.unit === "percent" ? pct(v) : `${n(v).toLocaleString("en")}${f.suffix ? " " + f.suffix : ""}`;
  if (f.type === "choice") return f.options.find((o) => o.value === v)?.label ?? String(v);
  if (f.type === "list") return Array.isArray(v) ? v.join(", ") || "none" : "";
  if (f.type === "map") return Object.entries(obj(v)).map(([k, x]) => `${k} ${n(x).toLocaleString("en")}`).join(" · ");
  return String(v ?? "");
}

// ── ranking weights ──
export const METRICS = [
  { key: "relevance", label: "Relevance", what: "matches what they asked for" },
  { key: "price", label: "Price", what: "cheaper than the local median, within budget" },
  { key: "trust", label: "Trust", what: "reliable source and seller" },
  { key: "freshness", label: "Freshness", what: "recent listing or up-to-date page" },
  { key: "distance", label: "Distance", what: "close to the user (or ships)" },
  { key: "completeness", label: "Completeness", what: "has price, place, steps — enough to act" },
] as const;
export type MetricKey = (typeof METRICS)[number]["key"];
export const DEFAULT_WEIGHTS: Record<MetricKey, number> = { relevance: 0.3, price: 0.25, trust: 0.15, freshness: 0.1, distance: 0.1, completeness: 0.1 };

export function weightImpact(key: MetricKey, from: number, to: number): string {
  if (Math.abs(to - from) < 0.005) return "";
  const up = to > from;
  const msg: Record<MetricKey, [string, string]> = {
    relevance: ["closer matches to the exact request win", "looser matches can win on price or distance"],
    price: ["cheaper options win more often", "price matters less than quality and trust"],
    trust: ["well-known, reliable sources win over random listings", "lesser-known sources can win more often"],
    freshness: ["newer listings win over older, cheaper ones", "older listings compete equally"],
    distance: ["closer options win, even if a bit pricier", "farther options can win"],
    completeness: ["answers with price, place and steps win", "thin listings can win"],
  };
  return `${up ? "Higher" : "Lower"} ${key} = ${msg[key][up ? 0 : 1]}.`;
}
