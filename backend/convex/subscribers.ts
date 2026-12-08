import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

export const get = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) =>
    await ctx.db.query("subscribers").withIndex("by_user", (q) => q.eq("userId", userId)).unique(),
});

export const put = internalMutation({
  args: { userId: v.string(), active: v.boolean(), expiresAt: v.union(v.number(), v.null()), checkedAt: v.number() },
  handler: async (ctx, a) => {
    const row = await ctx.db.query("subscribers").withIndex("by_user", (q) => q.eq("userId", a.userId)).unique();
    if (row) await ctx.db.patch(row._id, { active: a.active, expiresAt: a.expiresAt, checkedAt: a.checkedAt });
    else await ctx.db.insert("subscribers", a);
  },
});

/** After a RevenueCat webhook: forget what we knew, so the next call asks RevenueCat again. */
export const forget = internalMutation({
  args: { userIds: v.array(v.string()) },
  handler: async (ctx, { userIds }) => {
    for (const userId of userIds) {
      const row = await ctx.db.query("subscribers").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
      if (row) await ctx.db.patch(row._id, { checkedAt: 0 });
    }
  },
});
