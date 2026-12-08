import { describe, expect, test } from "vitest";
import {
  audioUsd,
  checkAudio,
  checkJson,
  completedFromSse,
  entitlementFrom,
  MAX_JSON_BYTES,
  refusal,
  usageUsd,
  userIdFrom,
  type Limits,
} from "./rules";

// The bodies the app really sends (OpenAiItemLookup, AskClient), trimmed to the fields the rules read.
const lookup = { model: "gpt-6-luna", reasoning_effort: "none", temperature: 0, seed: 7, max_completion_tokens: 3000, response_format: { type: "json_schema" }, messages: [] };
const recipe = { ...lookup, reasoning_effort: "medium", max_completion_tokens: 6000 };
const webLookup = { model: "gpt-6-luna", tools: [{ type: "web_search", search_context_size: "low" }], tool_choice: "auto", max_output_tokens: 3000, store: false, input: "x" };
const ask = {
  model: "gpt-6-luna", instructions: "x", input: [], store: false, include: ["reasoning.encrypted_content"], reasoning: { effort: "low" },
  max_output_tokens: 4000, stream: true, tools: [{ type: "function", name: "query_log" }, { type: "function", name: "find_my_foods" }, { type: "web_search" }],
};

describe("what a subscriber's token may be used for", () => {
  test("every request the app makes passes", () => {
    expect(checkJson("/v1/chat/completions", 2000, lookup).ok).toBe(true);
    expect(checkJson("/v1/chat/completions", 2000, recipe).ok).toBe(true);
    expect(checkJson("/v1/responses", 2000, webLookup).ok).toBe(true);
    const a = checkJson("/v1/responses", 2000, ask);
    expect(a.ok && a.stream).toBe(true);
    expect(checkAudio(200_000, "gpt-4o-mini-transcribe", true).ok).toBe(true);
  });

  test("other models are refused, so the subscription can't run a dear one", () => {
    for (const model of ["gpt-5.6-sol", "gpt-6-sol", "o3", "", 5, undefined]) {
      expect(checkJson("/v1/chat/completions", 100, { ...lookup, model })).toMatchObject({ ok: false, code: "model" });
      expect(checkJson("/v1/responses", 100, { ...webLookup, model })).toMatchObject({ ok: false, code: "model" });
    }
    expect(checkAudio(100, "gpt-4o-transcribe", true)).toMatchObject({ ok: false, code: "model" });
  });

  test("long answers, many answers and missing limits are refused", () => {
    expect(checkJson("/v1/chat/completions", 100, { ...lookup, max_completion_tokens: 6001 }).ok).toBe(false);
    expect(checkJson("/v1/chat/completions", 100, { ...lookup, max_completion_tokens: undefined }).ok).toBe(false);
    expect(checkJson("/v1/chat/completions", 100, { ...lookup, max_tokens: 100 }).ok).toBe(false);
    expect(checkJson("/v1/chat/completions", 100, { ...lookup, n: 5 }).ok).toBe(false);
    expect(checkJson("/v1/chat/completions", 100, { ...lookup, stream: true }).ok).toBe(false);
    expect(checkJson("/v1/responses", 100, { ...webLookup, max_output_tokens: 4001 }).ok).toBe(false);
    expect(checkJson("/v1/responses", 100, { ...webLookup, max_output_tokens: 1.5 }).ok).toBe(false);
  });

  test("tools and stored state beyond what the app uses are refused", () => {
    expect(checkJson("/v1/chat/completions", 100, { ...lookup, tools: [] }).ok).toBe(false);
    for (const t of [{ type: "code_interpreter" }, { type: "image_generation" }, { type: "file_search" }, { type: "mcp" }, null])
      expect(checkJson("/v1/responses", 100, { ...webLookup, tools: [t] }).ok).toBe(false);
    expect(checkJson("/v1/responses", 100, { ...webLookup, tools: Array(5).fill({ type: "function" }) }).ok).toBe(false);
    expect(checkJson("/v1/responses", 100, { ...webLookup, background: true }).ok).toBe(false);
    expect(checkJson("/v1/responses", 100, { ...webLookup, store: true }).ok).toBe(false);
    expect(checkJson("/v1/responses", 100, { ...webLookup, previous_response_id: "resp_1" }).ok).toBe(false);
  });

  test("oversized or broken bodies are refused", () => {
    expect(checkJson("/v1/chat/completions", MAX_JSON_BYTES + 1, lookup)).toMatchObject({ ok: false, status: 413 });
    for (const b of [null, [], "x", 3]) expect(checkJson("/v1/chat/completions", 10, b).ok).toBe(false);
    expect(checkAudio(5 * 1024 * 1024, "gpt-4o-mini-transcribe", true)).toMatchObject({ ok: false, status: 413 });
    expect(checkAudio(100, "gpt-4o-mini-transcribe", false).ok).toBe(false);
  });

  test("the token is a long random id, nothing else", () => {
    expect(userIdFrom("Bearer 3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70")).toBe("3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70");
    for (const h of [null, "", "Bearer short", "3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70", "Bearer ../../etc/passwd/xxxxxxxxxxxx", "Bearer " + "a".repeat(101), "Basic 3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70"])
      expect(userIdFrom(h)).toBeNull();
  });
});

describe("costs", () => {
  test("chat completions: cached input at its own rate", () => {
    const usd = usageUsd("gpt-6-luna", { usage: { prompt_tokens: 3000, completion_tokens: 400, prompt_tokens_details: { cached_tokens: 1000 } } });
    expect(usd).toBeCloseTo((2000 * 0.1 + 1000 * 0.01 + 400 * 0.5) / 1e6, 12);
  });

  test("responses: tokens plus a cent per web search", () => {
    const usd = usageUsd("gpt-6-luna", {
      usage: { input_tokens: 5000, output_tokens: 600, input_tokens_details: { cached_tokens: 0 } },
      output: [{ type: "web_search_call" }, { type: "web_search_call" }, { type: "message" }],
    });
    expect(usd).toBeCloseTo((5000 * 0.1 + 600 * 0.5) / 1e6 + 0.02, 12);
  });

  test("no usage means no figure, so the reserve stands", () => {
    expect(usageUsd("gpt-6-luna", {})).toBeNull();
    expect(usageUsd("gpt-6-luna", null)).toBeNull();
  });

  test("the reserve is never below what the call can cost", () => {
    const c = checkJson("/v1/chat/completions", 9000, recipe);
    expect(c.ok && c.reserveUsd).toBeGreaterThanOrEqual(usageUsd("gpt-6-luna", { usage: { prompt_tokens: 3000, completion_tokens: 6000 } })!);
    const w = checkJson("/v1/responses", 900, webLookup);
    expect(w.ok && w.reserveUsd).toBeGreaterThanOrEqual(0.03);
  });

  test("speech by length: a minute of 16 kHz audio is the per-minute price", () => {
    expect(audioUsd("gpt-4o-mini-transcribe", 32000 * 60)).toBeCloseTo(0.003, 12);
    expect(audioUsd("gpt-4o-mini-transcribe", 10)).toBeCloseTo(0.003 / 60, 12);
  });

  test("the finished response is read from a stream's last event", () => {
    const sse = 'event: response.created\ndata: {"type":"response.created"}\n\ndata: {"type":"response.output_text.delta","delta":"Hi"}\n\n' +
      'data: {"type":"response.completed","response":{"usage":{"input_tokens":10,"output_tokens":2}}}\n\ndata: [DONE]\n';
    expect(completedFromSse(sse)).toEqual({ usage: { input_tokens: 10, output_tokens: 2 } });
    expect(completedFromSse("data: {broken\n")).toBeNull();
  });
});

describe("limits", () => {
  const l: Limits = { userMonthlyUsd: 1.5, userDailyUsd: 0.3, userPerMinute: 20, userPerDay: 400, globalDailyUsd: 25 };
  const none = { monthUsd: 0, dayUsd: 0, dayCalls: 0, minuteCalls: 0, globalDayUsd: 0 };

  test("a fresh subscriber goes ahead", () => expect(refusal(none, 0.01, l)).toBeNull());
  test("each limit stops a call", () => {
    expect(refusal({ ...none, globalDayUsd: 24.995 }, 0.01, l)?.code).toBe("busy");
    expect(refusal({ ...none, minuteCalls: 20 }, 0.01, l)?.code).toBe("too_fast");
    expect(refusal({ ...none, dayCalls: 400 }, 0.01, l)?.code).toBe("daily_limit");
    expect(refusal({ ...none, dayUsd: 0.295 }, 0.01, l)?.code).toBe("daily_limit");
    expect(refusal({ ...none, monthUsd: 1.495 }, 0.01, l)?.code).toBe("monthly_limit");
  });
});

describe("RevenueCat's answer", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  test("an entitlement expiring later is active", () =>
    expect(entitlementFrom({ subscriber: { entitlements: { ai: { expires_date: "2026-12-21T12:00:00Z" } } } }, "ai", now).active).toBe(true));
  test("an expired one, a missing one or another one isn't", () => {
    expect(entitlementFrom({ subscriber: { entitlements: { ai: { expires_date: "2026-11-20T12:00:00Z" } } } }, "ai", now).active).toBe(false);
    expect(entitlementFrom({ subscriber: { entitlements: {} } }, "ai", now).active).toBe(false);
    expect(entitlementFrom({ subscriber: { entitlements: { other: { expires_date: null } } } }, "ai", now).active).toBe(false);
    expect(entitlementFrom(null, "ai", now).active).toBe(false);
    expect(entitlementFrom({ subscriber: { entitlements: { ai: { expires_date: "soon" } } } }, "ai", now).active).toBe(false);
  });
  test("no expiry means for good", () =>
    expect(entitlementFrom({ subscriber: { entitlements: { ai: { expires_date: null } } } }, "ai", now)).toEqual({ active: true, expiresAt: null }));
});
