/**
 * What a subscriber's phone may ask OpenAI for through this server, and what it costs.
 *
 * Kept free of Convex so it is tested directly (rules.test.ts). The app sends exactly
 * the bodies it sends with a person's own key; this server swaps the subscriber's token
 * for Nutrition Scribe's OpenAI key. So everything here is about not letting a
 * subscriber's token be used for anything else: other models, huge outputs, other tools,
 * stored or background responses.
 */

/** OpenAI list prices in US dollars, per million tokens (mirrors the app's PriceBook, checked 2026-10-17). */
export const TOKEN_RATES: Record<string, { input: number; cachedInput: number; output: number }> = {
  "gpt-6-luna": { input: 0.1, cachedInput: 0.01, output: 0.5 },
};
/** Anything unknown is costed at the dearest rate the app has ever used, never zero. */
const FALLBACK_RATE = { input: 2.0, cachedInput: 0.2, output: 12.0 };

/** Speech, per minute of audio. */
export const AUDIO_PER_MINUTE: Record<string, number> = {
  "gpt-4o-mini-transcribe": 0.003,
};

/** One web search on top of the tokens ($10 per 1,000). */
export const WEB_SEARCH_USD = 0.01;

/** The models a subscriber's calls may use: the app's defaults (AiModels.default). */
export const TEXT_MODELS = new Set(Object.keys(TOKEN_RATES));
export const SPEECH_MODELS = new Set(Object.keys(AUDIO_PER_MINUTE));

export const PATHS = ["/v1/chat/completions", "/v1/responses", "/v1/audio/transcriptions"] as const;
export type ProxyPath = (typeof PATHS)[number];

/** The largest outputs the app asks for (lookups: 6,000 for a recipe; Ask: 4,000). */
export const MAX_COMPLETION_TOKENS = 6000;
export const MAX_OUTPUT_TOKENS = 4000;
/** JSON bodies: Ask with a long conversation and summaries is well under this. */
export const MAX_JSON_BYTES = 256 * 1024;
/** Speech: the app records 16 kHz mono 16-bit WAV, at most about a minute. */
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
export const AUDIO_BYTES_PER_SECOND = 32000;

export type Checked =
  | { ok: true; model: string; stream: boolean; reserveUsd: number }
  | { ok: false; status: number; code: string; message: string };

function bad(code: string, message: string, status = 400): Checked {
  return { ok: false, status, code, message };
}

/** A subscriber's token: the RevenueCat app user id the app made, a UUID. */
export function userIdFrom(authorization: string | null): string | null {
  const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(authorization ?? "");
  return m ? m[1] : null;
}

function rate(model: string) {
  return TOKEN_RATES[model] ?? FALLBACK_RATE;
}

/**
 * Checks a JSON body for chat completions or responses. The reserve is the most the call
 * could cost, held against the person's limits until the real cost is known.
 */
export function checkJson(path: ProxyPath, bytes: number, body: unknown): Checked {
  if (bytes > MAX_JSON_BYTES) return bad("too_large", "That request is too large.", 413);
  if (typeof body !== "object" || body === null || Array.isArray(body)) return bad("bad_body", "The request isn't JSON.");
  const b = body as Record<string, unknown>;
  const model = b.model;
  if (typeof model !== "string" || !TEXT_MODELS.has(model)) return bad("model", "That model isn't part of the subscription.");
  let maxOut: number;
  let searches = 0;
  if (path === "/v1/chat/completions") {
    if (b.stream === true) return bad("stream", "Streaming isn't used for lookups.");
    if (b.n !== undefined && b.n !== 1) return bad("n", "One answer at a time.");
    if (b.max_tokens !== undefined) return bad("max_tokens", "Use max_completion_tokens.");
    const m = b.max_completion_tokens;
    if (typeof m !== "number" || !Number.isInteger(m) || m < 1 || m > MAX_COMPLETION_TOKENS) return bad("max_tokens", "Answer length is out of range.");
    if (b.tools !== undefined || b.functions !== undefined || b.audio !== undefined || b.modalities !== undefined) return bad("tools", "Not available on the subscription.");
    maxOut = m;
  } else if (path === "/v1/responses") {
    if (b.background === true) return bad("background", "Background responses aren't available.");
    if (b.store === true) return bad("store", "Responses aren't stored.");
    if (b.previous_response_id !== undefined || b.conversation !== undefined || b.prompt !== undefined) return bad("state", "Not available on the subscription.");
    const m = b.max_output_tokens;
    if (typeof m !== "number" || !Number.isInteger(m) || m < 1 || m > MAX_OUTPUT_TOKENS) return bad("max_tokens", "Answer length is out of range.");
    if (b.tools !== undefined) {
      if (!Array.isArray(b.tools) || b.tools.length > 4) return bad("tools", "Not available on the subscription.");
      for (const t of b.tools) {
        const type = (t as Record<string, unknown> | null)?.type;
        if (type === "web_search") searches = 3;
        else if (type !== "function") return bad("tools", "Not available on the subscription.");
      }
    }
    maxOut = m;
  } else {
    return bad("path", "Not found.", 404);
  }
  const r = rate(model);
  const reserveUsd = ((bytes / 3) * r.input + maxOut * r.output) / 1e6 + searches * WEB_SEARCH_USD;
  return { ok: true, model, stream: b.stream === true, reserveUsd };
}

/** Checks a speech upload's fields. */
export function checkAudio(bytes: number, model: unknown, hasFile: boolean): Checked {
  if (bytes > MAX_AUDIO_BYTES) return bad("too_large", "That recording is too long.", 413);
  if (typeof model !== "string" || !SPEECH_MODELS.has(model)) return bad("model", "That model isn't part of the subscription.");
  if (!hasFile) return bad("bad_body", "No recording was sent.");
  return { ok: true, model, stream: false, reserveUsd: audioUsd(model, bytes) };
}

/** Speech cost from the upload's size: 16 kHz mono 16-bit, rounded up to a second. */
export function audioUsd(model: string, bytes: number): number {
  const seconds = Math.max(1, Math.ceil(bytes / AUDIO_BYTES_PER_SECOND));
  return ((AUDIO_PER_MINUTE[model] ?? 0.006) * seconds) / 60;
}

function n(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
}

/**
 * The real cost of a finished call, from OpenAI's usage block: chat completions'
 * prompt/completion tokens or responses' input/output tokens, cached input at its own
 * rate, plus a cent for each web search in a response's output. Null when there's no
 * usage to read (then the reserve stands, the cautious choice).
 */
export function usageUsd(model: string, response: unknown): number | null {
  const r = response as Record<string, any> | null;
  const u = r?.usage as Record<string, any> | undefined;
  if (!u || typeof u !== "object") return null;
  const rt = rate(model);
  const input = n(u.prompt_tokens) || n(u.input_tokens);
  const cached = n(u.prompt_tokens_details?.cached_tokens) || n(u.input_tokens_details?.cached_tokens);
  const output = n(u.completion_tokens) || n(u.output_tokens);
  const uncached = Math.max(0, input - cached);
  const searches = Array.isArray(r?.output) ? r!.output.filter((o: any) => o?.type === "web_search_call").length : 0;
  return (uncached * rt.input + cached * rt.cachedInput + output * rt.output) / 1e6 + searches * WEB_SEARCH_USD;
}

/** From a streamed response's server-sent events, the finished response (with its usage), if it arrived. */
export function completedFromSse(text: string): unknown | null {
  let found: unknown = null;
  for (const line of text.split("\n")) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") continue;
    try {
      const ev = JSON.parse(data);
      if (ev?.type === "response.completed" && ev.response) found = ev.response;
    } catch {
      // A partial or non-JSON line: skip it.
    }
  }
  return found;
}

export interface Limits {
  userMonthlyUsd: number;
  userDailyUsd: number;
  userPerMinute: number;
  userPerDay: number;
  globalDailyUsd: number;
}

export interface Spent {
  monthUsd: number;
  dayUsd: number;
  dayCalls: number;
  minuteCalls: number;
  globalDayUsd: number;
}

/** Why a call can't go ahead now, or null when it can. Global first: it protects the bill. */
export function refusal(spent: Spent, reserveUsd: number, l: Limits): { status: number; code: string; message: string } | null {
  if (spent.globalDayUsd + reserveUsd > l.globalDailyUsd)
    return { status: 503, code: "busy", message: "AI help is busy right now. Try again later; your food log still works." };
  if (spent.minuteCalls >= l.userPerMinute)
    return { status: 429, code: "too_fast", message: "That's a lot of requests at once. Wait a minute and try again." };
  if (spent.dayCalls >= l.userPerDay || spent.dayUsd + reserveUsd > l.userDailyUsd)
    return { status: 429, code: "daily_limit", message: "You've reached today's AI limit. It resets at midnight UTC; the food log still works." };
  if (spent.monthUsd + reserveUsd > l.userMonthlyUsd)
    return { status: 429, code: "monthly_limit", message: "You've reached this month's AI limit. It resets on the 1st; the food log still works." };
  return null;
}

export function monthKey(now: number): string {
  return "m:" + new Date(now).toISOString().slice(0, 7);
}
export function dayKey(now: number): string {
  return "d:" + new Date(now).toISOString().slice(0, 10);
}
export function minuteKey(now: number): string {
  return "min:" + Math.floor(now / 60000);
}

/** An OpenAI-shaped error, so the app reads the message the same way it reads OpenAI's. */
export function errorJson(code: string, message: string): string {
  return JSON.stringify({ error: { message, type: "nutrition_scribe", code } });
}

/**
 * Whether RevenueCat's subscriber record has the entitlement active: no expiry (lifetime)
 * or an expiry still ahead. Returns the expiry (ms) when there is one.
 */
export function entitlementFrom(body: unknown, entitlement: string, now: number): { active: boolean; expiresAt: number | null } {
  const e = (body as any)?.subscriber?.entitlements?.[entitlement];
  if (!e || typeof e !== "object") return { active: false, expiresAt: null };
  if (e.expires_date === null || e.expires_date === undefined) return { active: true, expiresAt: null };
  const t = Date.parse(e.expires_date);
  if (!Number.isFinite(t)) return { active: false, expiresAt: null };
  return { active: t > now, expiresAt: t };
}
