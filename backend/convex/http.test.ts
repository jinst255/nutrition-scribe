/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { internal } from "./_generated/api";

const modules = import.meta.glob("./**/*.ts");
const USER = "3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70";
const lookup = { model: "gpt-6-luna", max_completion_tokens: 3000, messages: [{ role: "user", content: "two eggs" }] };

type Call = { url: string; init: RequestInit };
let calls: Call[];
let subscribed: boolean;
let openai: () => Response;

function mockFetch() {
  calls = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (url.startsWith("https://api.revenuecat.com/")) {
      const ent = subscribed ? { ai: { expires_date: new Date(Date.now() + 30 * 86400000).toISOString() } } : {};
      return new Response(JSON.stringify({ subscriber: { entitlements: ent } }), { status: 200 });
    }
    return openai();
  });
}

function post(t: ReturnType<typeof convexTest>, path: string, body: unknown, token = USER) {
  return t.fetch(path, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const openaiCalls = () => calls.filter((c) => c.url.startsWith("https://api.openai.com/"));
const rcCalls = () => calls.filter((c) => c.url.startsWith("https://api.revenuecat.com/"));

beforeEach(() => {
  process.env.OPENAI_API_KEY = "sk-server";
  process.env.REVENUECAT_SECRET_KEY = "sk_rc";
  process.env.REVENUECAT_WEBHOOK_AUTH = "hook-secret";
  delete process.env.USER_MONTHLY_USD;
  delete process.env.GLOBAL_DAILY_USD;
  subscribed = true;
  openai = () => new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }], usage: { prompt_tokens: 1000, completion_tokens: 200 } }), { status: 200 });
  mockFetch();
});
afterEach(() => vi.unstubAllGlobals());

describe("the proxy", () => {
  test("forwards a subscriber's lookup with the server's key, never theirs, body unchanged", async () => {
    const t = convexTest(schema, modules);
    const res = await post(t, "/v1/chat/completions", lookup);
    expect(res.status).toBe(200);
    const [c] = openaiCalls();
    expect(c.url).toBe("https://api.openai.com/v1/chat/completions");
    expect((c.init.headers as Record<string, string>).Authorization).toBe("Bearer sk-server");
    expect(JSON.parse(new TextDecoder().decode(c.init.body as ArrayBuffer))).toEqual(lookup);
    expect(await res.json()).toMatchObject({ choices: [{ message: { content: "{}" } }] });
  });

  test("records the real cost, not the reserve", async () => {
    const t = convexTest(schema, modules);
    await post(t, "/v1/chat/completions", lookup);
    const rows = await t.run((ctx) => ctx.db.query("userPeriods").collect());
    const month = rows.find((r) => r.period.startsWith("m:"))!;
    expect(month.costUsd).toBeCloseTo((1000 * 0.1 + 200 * 0.5) / 1e6, 12);
    expect(month.calls).toBe(1);
  });

  test("no token, a bad token or no subscription never reaches OpenAI", async () => {
    const t = convexTest(schema, modules);
    expect((await t.fetch("/v1/chat/completions", { method: "POST", body: JSON.stringify(lookup) })).status).toBe(401);
    expect((await post(t, "/v1/chat/completions", lookup, "short")).status).toBe(401);
    subscribed = false;
    const res = await post(t, "/v1/chat/completions", lookup);
    expect(res.status).toBe(402);
    expect((await res.json()).error.code).toBe("no_subscription");
    expect(openaiCalls()).toHaveLength(0);
  });

  test("a refused body is turned away before RevenueCat or OpenAI is asked", async () => {
    const t = convexTest(schema, modules);
    const res = await post(t, "/v1/chat/completions", { ...lookup, model: "gpt-5.6-sol" });
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  test("RevenueCat is asked once, then remembered", async () => {
    const t = convexTest(schema, modules);
    await post(t, "/v1/chat/completions", lookup);
    await post(t, "/v1/chat/completions", lookup);
    expect(rcCalls()).toHaveLength(1);
    expect(openaiCalls()).toHaveLength(2);
  });

  test("the monthly limit stops calls before OpenAI is asked", async () => {
    process.env.USER_MONTHLY_USD = "0.004";
    const t = convexTest(schema, modules);
    expect((await post(t, "/v1/chat/completions", lookup)).status).toBe(200); // reserve ~0.0015
    const before = openaiCalls().length;
    let last: Response | null = null;
    for (let i = 0; i < 5; i++) last = await post(t, "/v1/chat/completions", { ...lookup, max_completion_tokens: 6000 });
    expect(last!.status).toBe(429);
    expect((await last!.json()).error.code).toBe("monthly_limit");
    expect(openaiCalls().length - before).toBeLessThan(5);
  });

  test("the daily cap on everyone together protects the bill", async () => {
    process.env.GLOBAL_DAILY_USD = "0.000001";
    const t = convexTest(schema, modules);
    const res = await post(t, "/v1/chat/completions", lookup);
    expect(res.status).toBe(503);
    expect(openaiCalls()).toHaveLength(0);
  });

  test("an OpenAI error is passed back and not charged", async () => {
    openai = () => new Response(JSON.stringify({ error: { message: "overloaded" } }), { status: 500 });
    const t = convexTest(schema, modules);
    expect((await post(t, "/v1/chat/completions", lookup)).status).toBe(500);
    const month = (await t.run((ctx) => ctx.db.query("userPeriods").collect())).find((r) => r.period.startsWith("m:"))!;
    expect(month.costUsd).toBe(0);
  });

  test("Ask's stream passes through and its cost is read from the end", async () => {
    const sse = 'data: {"type":"response.output_text.delta","delta":"Hi"}\n\n' +
      'data: {"type":"response.completed","response":{"usage":{"input_tokens":2000,"output_tokens":100},"output":[{"type":"web_search_call"}]}}\n\n';
    openai = () => new Response(sse, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    const t = convexTest(schema, modules);
    const res = await post(t, "/v1/responses", { model: "gpt-6-luna", max_output_tokens: 4000, stream: true, store: false, input: [], tools: [{ type: "web_search" }] });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(sse);
    const month = (await t.run((ctx) => ctx.db.query("userPeriods").collect())).find((r) => r.period.startsWith("m:"))!;
    expect(month.costUsd).toBeCloseTo((2000 * 0.1 + 100 * 0.5) / 1e6 + 0.01, 9);
  });

  test("speech goes through as the same upload", async () => {
    openai = () => new Response(JSON.stringify({ text: "two eggs" }), { status: 200 });
    const t = convexTest(schema, modules);
    const form = new FormData();
    form.set("model", "gpt-4o-mini-transcribe");
    form.set("file", new Blob([new Uint8Array(64000)], { type: "audio/wav" }), "speech.wav");
    const body = new Response(form);
    const res = await t.fetch("/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${USER}`, "Content-Type": body.headers.get("Content-Type")! },
      body: await body.arrayBuffer(),
    });
    expect(res.status).toBe(200);
    expect(openaiCalls()[0].url).toBe("https://api.openai.com/v1/audio/transcriptions");
  });

  test("without the server's keys nothing is forwarded", async () => {
    delete process.env.OPENAI_API_KEY;
    const t = convexTest(schema, modules);
    expect((await post(t, "/v1/chat/completions", lookup)).status).toBe(503);
    expect(calls).toHaveLength(0);
  });
});

describe("the RevenueCat webhook", () => {
  test("needs its secret", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/revenuecat/webhook", { method: "POST", headers: { Authorization: "wrong" }, body: "{}" });
    expect(res.status).toBe(401);
  });

  test("makes the next call ask RevenueCat again, so a cancellation takes effect", async () => {
    const t = convexTest(schema, modules);
    await post(t, "/v1/chat/completions", lookup);
    subscribed = false;
    const hook = await t.fetch("/revenuecat/webhook", {
      method: "POST",
      headers: { Authorization: "hook-secret", "Content-Type": "application/json" },
      body: JSON.stringify({ event: { type: "EXPIRATION", app_user_id: USER } }),
    });
    expect(hook.status).toBe(200);
    expect((await post(t, "/v1/chat/completions", lookup)).status).toBe(402);
    expect(rcCalls()).toHaveLength(2);
  });
});

describe("a deletion request", () => {
  test("removes that subscriber's records and nobody else's", async () => {
    const t = convexTest(schema, modules);
    await post(t, "/v1/chat/completions", lookup);
    await post(t, "/v1/chat/completions", lookup, "aaaaaaaa-8b7d-4c6e-9a1f-2b3c4d5e6f70");
    const removed = await t.mutation(internal.usage.forgetUser, { idStart: USER.slice(0, 8) });
    expect(removed).toBeGreaterThan(0);
    const left = await t.run((ctx) => ctx.db.query("userPeriods").collect());
    expect(left.every((r) => r.userId.startsWith("aaaaaaaa"))).toBe(true);
    expect(left.length).toBeGreaterThan(0);
    expect(await t.run((ctx) => ctx.db.query("subscribers").collect())).toHaveLength(1);
    await expect(t.mutation(internal.usage.forgetUser, { idStart: "3f" })).rejects.toThrow();
  });
});
