import type { Limits } from "./rules";

/**
 * Settings, from the deployment's environment variables (npx convex env set NAME value).
 * The keys have no defaults: without them the proxy refuses every call.
 */
export function config() {
  const num = (k: string, d: number) => {
    const v = Number(process.env[k]);
    return Number.isFinite(v) && v > 0 ? v : d;
  };
  const limits: Limits = {
    userMonthlyUsd: num("USER_MONTHLY_USD", 1.5),
    userDailyUsd: num("USER_DAILY_USD", 0.3),
    userPerMinute: num("USER_PER_MINUTE", 20),
    userPerDay: num("USER_PER_DAY", 400),
    globalDailyUsd: num("GLOBAL_DAILY_USD", 25),
  };
  return {
    openaiKey: process.env.OPENAI_API_KEY ?? "",
    revenuecatSecret: process.env.REVENUECAT_SECRET_KEY ?? "",
    webhookAuth: process.env.REVENUECAT_WEBHOOK_AUTH ?? "",
    entitlement: process.env.REVENUECAT_ENTITLEMENT ?? "ai",
    /** Only for testing against local fakes; leave unset in production. */
    openaiBase: process.env.OPENAI_BASE_URL || "https://api.openai.com",
    revenuecatBase: process.env.REVENUECAT_BASE_URL || "https://api.revenuecat.com",
    entitlementCacheMs: num("ENTITLEMENT_CACHE_MS", 10 * 60 * 1000),
    limits,
  };
}
