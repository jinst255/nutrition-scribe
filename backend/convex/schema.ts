import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  /**
   * Whether a subscriber's token has the AI entitlement, as RevenueCat last said.
   * Re-checked after ENTITLEMENT_CACHE_MS, or at once after a RevenueCat webhook.
   */
  subscribers: defineTable({
    userId: v.string(),
    active: v.boolean(),
    expiresAt: v.union(v.number(), v.null()),
    checkedAt: v.number(),
  }).index("by_user", ["userId"]),

  /** One row per subscriber per month, day and minute: what their AI calls cost and how many. */
  userPeriods: defineTable({
    userId: v.string(),
    period: v.string(),
    costUsd: v.number(),
    calls: v.number(),
    at: v.number(),
  })
    .index("by_user_period", ["userId", "period"])
    .index("by_at", ["at"]),

  /** All subscribers together, per day: the cap that protects the OpenAI bill. */
  globalPeriods: defineTable({
    period: v.string(),
    costUsd: v.number(),
    calls: v.number(),
  }).index("by_period", ["period"]),
});
