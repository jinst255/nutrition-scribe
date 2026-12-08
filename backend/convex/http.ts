import { httpRouter } from "convex/server";
import { httpAction, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { config } from "./config";
import {
  checkAudio,
  checkJson,
  completedFromSse,
  entitlementFrom,
  errorJson,
  PATHS,
  usageUsd,
  userIdFrom,
  type ProxyPath,
} from "./rules";

/**
 * The AI proxy for subscribers (owner, 11-21). A subscriber's phone sends the same
 * OpenAI requests it would with its own key, to this server's /v1/... paths, with its
 * RevenueCat app user id as the bearer token. This server checks the subscription and
 * the limits, swaps in Nutrition Scribe's OpenAI key, forwards the request, and records
 * what it cost. Nothing the person sends is stored here: only their id, costs and counts.
 */

function fail(status: number, code: string, message: string) {
  return new Response(errorJson(code, message), { status, headers: { "Content-Type": "application/json" } });
}

/** Whether this token has the subscription, from the cache or RevenueCat. */
async function entitled(ctx: ActionCtx, userId: string, cfg: ReturnType<typeof config>, now: number): Promise<boolean> {
  const row = await ctx.runQuery(internal.subscribers.get, { userId });
  const fresh = row && now - row.checkedAt < cfg.entitlementCacheMs;
  if (fresh && (!row.active || row.expiresAt === null || row.expiresAt > now)) return row.active;
  const res = await fetch(`${cfg.revenuecatBase}/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${cfg.revenuecatSecret}`, Accept: "application/json" },
  });
  if (!res.ok) {
    // RevenueCat down: trust a recent "yes" for up to a day rather than cut a paying person off.
    return !!row && row.active && (row.expiresAt === null || row.expiresAt > now) && now - row.checkedAt < 86400000;
  }
  const { active, expiresAt } = entitlementFrom(await res.json(), cfg.entitlement, now);
  await ctx.runMutation(internal.subscribers.put, { userId, active, expiresAt, checkedAt: now });
  return active;
}

function proxy(path: ProxyPath) {
  return httpAction(async (ctx, request) => {
    const cfg = config();
    if (!cfg.openaiKey || !cfg.revenuecatSecret) return fail(503, "not_configured", "AI help isn't set up yet.");
    const userId = userIdFrom(request.headers.get("Authorization"));
    if (!userId) return fail(401, "no_token", "Sign in to your subscription again.");
    const now = Date.now();

    // Read and check the body before anything is charged.
    const contentType = request.headers.get("Content-Type") ?? "";
    const raw = await request.arrayBuffer();
    let checked;
    if (path === "/v1/audio/transcriptions") {
      if (!contentType.startsWith("multipart/form-data")) return fail(400, "bad_body", "No recording was sent.");
      let form: FormData;
      try {
        form = await new Response(raw, { headers: { "Content-Type": contentType } }).formData();
      } catch {
        return fail(400, "bad_body", "No recording was sent.");
      }
      checked = checkAudio(raw.byteLength, form.get("model"), form.get("file") !== null);
    } else {
      let body: unknown;
      try {
        body = JSON.parse(new TextDecoder().decode(raw));
      } catch {
        body = null;
      }
      checked = checkJson(path, raw.byteLength, body);
    }
    if (!checked.ok) return fail(checked.status, checked.code, checked.message);

    if (!(await entitled(ctx, userId, cfg, now))) return fail(402, "no_subscription", "Your subscription isn't active. Check it in Google Play.");

    const no = await ctx.runMutation(internal.usage.reserve, { userId, reserveUsd: checked.reserveUsd, now, limits: cfg.limits });
    if (no) return fail(no.status, no.code, no.message);

    const settle = (actualUsd: number) =>
      ctx.runMutation(internal.usage.settle, { userId, startedAt: now, reservedUsd: checked.reserveUsd, actualUsd });

    let upstream: Response;
    try {
      upstream = await fetch(cfg.openaiBase + path, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.openaiKey}`, "Content-Type": contentType || "application/json" },
        body: raw,
      });
    } catch {
      await settle(0);
      return fail(502, "upstream", "Couldn't reach the AI. Try again.");
    }

    if (checked.stream && upstream.ok && upstream.body) {
      // Ask streams its answer: pass it through as it comes, and read the cost from the end.
      const decoder = new TextDecoder();
      let seen = "";
      const model = checked.model;
      const tap = new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          seen += decoder.decode(chunk, { stream: true });
          controller.enqueue(chunk);
        },
        async flush() {
          const done = completedFromSse(seen);
          const usd = done ? usageUsd(model, done) : null;
          if (usd !== null) await settle(usd);
        },
      });
      return new Response(upstream.body.pipeThrough(tap), {
        status: upstream.status,
        headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "text/event-stream" },
      });
    }

    const text = await upstream.text();
    if (!upstream.ok) {
      // OpenAI doesn't bill a refused request.
      await settle(0);
    } else if (path === "/v1/audio/transcriptions") {
      // Speech is billed by length, which the reserve already is.
    } else {
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        // Keep the reserve.
      }
      const usd = usageUsd(checked.model, parsed);
      if (usd !== null) await settle(usd);
    }
    return new Response(text, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "application/json" },
    });
  });
}

/**
 * RevenueCat calls this on every purchase, renewal, cancellation and expiry. It only
 * makes the next AI call ask RevenueCat afresh, so a fake call can't grant anything.
 */
const webhook = httpAction(async (ctx, request) => {
  const cfg = config();
  if (!cfg.webhookAuth || request.headers.get("Authorization") !== cfg.webhookAuth) return fail(401, "auth", "No.");
  let body: any = null;
  try {
    body = await request.json();
  } catch {
    return fail(400, "bad_body", "Not JSON.");
  }
  const e = body?.event ?? {};
  const ids = [e.app_user_id, e.original_app_user_id, ...(e.aliases ?? []), ...(e.transferred_from ?? []), ...(e.transferred_to ?? [])]
    .filter((x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 100);
  if (ids.length) await ctx.runMutation(internal.subscribers.forget, { userIds: [...new Set(ids)] });
  return new Response("ok");
});

const http = httpRouter();
for (const path of PATHS) http.route({ path, method: "POST", handler: proxy(path) });
http.route({ path: "/revenuecat/webhook", method: "POST", handler: webhook });
export default http;
