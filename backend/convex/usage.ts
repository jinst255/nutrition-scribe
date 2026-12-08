import { v } from "convex/values";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { dayKey, minuteKey, monthKey, refusal, type Limits } from "./rules";

const limitsArg = v.object({
  userMonthlyUsd: v.number(),
  userDailyUsd: v.number(),
  userPerMinute: v.number(),
  userPerDay: v.number(),
  globalDailyUsd: v.number(),
});

async function userRow(ctx: MutationCtx, userId: string, period: string) {
  return await ctx.db
    .query("userPeriods")
    .withIndex("by_user_period", (q) => q.eq("userId", userId).eq("period", period))
    .unique();
}

async function globalRow(ctx: MutationCtx, period: string) {
  return await ctx.db.query("globalPeriods").withIndex("by_period", (q) => q.eq("period", period)).unique();
}

async function addUser(ctx: MutationCtx, userId: string, period: string, costUsd: number, calls: number, now: number) {
  const row = await userRow(ctx, userId, period);
  if (row) await ctx.db.patch(row._id, { costUsd: Math.max(0, row.costUsd + costUsd), calls: row.calls + calls });
  else await ctx.db.insert("userPeriods", { userId, period, costUsd: Math.max(0, costUsd), calls, at: now });
}

async function addGlobal(ctx: MutationCtx, period: string, costUsd: number, calls: number) {
  const row = await globalRow(ctx, period);
  if (row) await ctx.db.patch(row._id, { costUsd: Math.max(0, row.costUsd + costUsd), calls: row.calls + calls });
  else await ctx.db.insert("globalPeriods", { period, costUsd: Math.max(0, costUsd), calls });
}

/**
 * Checks the limits and, when the call may go ahead, holds its most likely-high cost
 * against them in the same transaction, so two calls at once can't both slip under a limit.
 */
export const reserve = internalMutation({
  args: { userId: v.string(), reserveUsd: v.number(), now: v.number(), limits: limitsArg },
  handler: async (ctx, { userId, reserveUsd, now, limits }) => {
    const [m, d, min, g] = await Promise.all([
      userRow(ctx, userId, monthKey(now)),
      userRow(ctx, userId, dayKey(now)),
      userRow(ctx, userId, minuteKey(now)),
      globalRow(ctx, dayKey(now)),
    ]);
    const no = refusal(
      {
        monthUsd: m?.costUsd ?? 0,
        dayUsd: d?.costUsd ?? 0,
        dayCalls: d?.calls ?? 0,
        minuteCalls: min?.calls ?? 0,
        globalDayUsd: g?.costUsd ?? 0,
      },
      reserveUsd,
      limits as Limits,
    );
    if (no) return no;
    await addUser(ctx, userId, monthKey(now), reserveUsd, 1, now);
    await addUser(ctx, userId, dayKey(now), reserveUsd, 1, now);
    await addUser(ctx, userId, minuteKey(now), 0, 1, now);
    await addGlobal(ctx, dayKey(now), reserveUsd, 1);
    return null;
  },
});

/** Swaps the held cost for the real one once OpenAI has answered (both counted in the period they started). */
export const settle = internalMutation({
  args: { userId: v.string(), startedAt: v.number(), reservedUsd: v.number(), actualUsd: v.number() },
  handler: async (ctx, { userId, startedAt, reservedUsd, actualUsd }) => {
    const delta = actualUsd - reservedUsd;
    if (delta === 0) return;
    await addUser(ctx, userId, monthKey(startedAt), delta, 0, startedAt);
    await addUser(ctx, userId, dayKey(startedAt), delta, 0, startedAt);
    await addGlobal(ctx, dayKey(startedAt), delta, 0);
  },
});

/** Drops minute rows over an hour old and day rows over 40 days old; months stay. */
export const prune = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const old = await ctx.db
      .query("userPeriods")
      .withIndex("by_at", (q) => q.lt("at", now - 60 * 60 * 1000))
      .take(2000);
    for (const r of old) {
      if (r.period.startsWith("min:") || (r.period.startsWith("d:") && r.at < now - 40 * 86400000)) await ctx.db.delete(r._id);
    }
  },
});

/**
 * A deletion request (privacy policy): removes every usage and subscription record for
 * the subscriber whose id starts with the 8 characters the app shows them. Run by hand:
 *   npx convex run usage:forgetUser '{"idStart":"3f1c2a9e"}'
 */
export const forgetUser = internalMutation({
  args: { idStart: v.string() },
  handler: async (ctx, { idStart }) => {
    if (!/^[A-Za-z0-9_-]{8,}$/.test(idStart)) throw new Error("Give at least the 8 characters the app shows.");
    let removed = 0;
    for (const r of await ctx.db.query("userPeriods").collect()) {
      if (r.userId.startsWith(idStart)) { await ctx.db.delete(r._id); removed++; }
    }
    for (const r of await ctx.db.query("subscribers").collect()) {
      if (r.userId.startsWith(idStart)) { await ctx.db.delete(r._id); removed++; }
    }
    return removed;
  },
});
