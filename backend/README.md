# Subscription server (Convex)

The AI for people who subscribe in the Play build. A subscriber's phone sends the same
OpenAI requests it would send with its own key, to this server, with its RevenueCat app
user id as the bearer token. The server:

1. checks the request is one the app makes: the default models only, capped answer
   lengths, no stored or background responses, no tools but the app's own
   (`convex/rules.ts`);
2. asks RevenueCat whether that id has the `ai` entitlement, remembered for 10 minutes;
   a RevenueCat webhook makes it ask again at once;
3. holds the most the call can cost against the subscriber's limits and the daily cap
   for everyone (`convex/usage.ts`), in one transaction;
4. forwards it to OpenAI with Nutrition Scribe's key, streams Ask's answer straight
   through, then swaps the held cost for the real one from OpenAI's usage numbers.

It stores no food, words or audio: only the random id, call counts and costs per minute,
day and month. Minute rows go after an hour and day rows after 40 days (`convex/crons.ts`).

## Limits (environment variables, with defaults)

| Variable | Default | What |
|---|---|---|
| `USER_MONTHLY_USD` | 1.50 | One subscriber's AI cost per calendar month (UTC) |
| `USER_DAILY_USD` | 0.30 | Per UTC day |
| `USER_PER_DAY` | 400 | Calls per UTC day |
| `USER_PER_MINUTE` | 20 | Calls per minute |
| `GLOBAL_DAILY_USD` | 25 | Everyone together per UTC day: the cap on the OpenAI bill |
| `ENTITLEMENT_CACHE_MS` | 600000 | How long a RevenueCat answer is trusted |
| `REVENUECAT_ENTITLEMENT` | `ai` | Must match the app's `Billing.ENTITLEMENT` |

A typical day's logging costs well under a cent (about $0.0002 a lookup, $0.003 a minute of
speech, $0.01 a web search), so these limits are only reached by heavy use or abuse.

## Secrets (set once, never in git)

```bash
npx convex env set OPENAI_API_KEY sk-...            # a project key with a monthly budget set at OpenAI
npx convex env set REVENUECAT_SECRET_KEY sk_...     # RevenueCat › Project › API keys › secret (v1)
npx convex env set REVENUECAT_WEBHOOK_AUTH <random> # the same value in RevenueCat's webhook "Authorization header"
```

Without the first two every call is refused with "AI help isn't set up yet".
`OPENAI_BASE_URL` and `REVENUECAT_BASE_URL` exist only for testing against local fakes;
leave them unset in production.

## First deploy

Needs Node 22 (`~/tools/node-v22.23.5-linux-x64/bin` on the desktop).

```bash
cd backend
npm ci
npx convex login           # opens a browser
npx convex deploy          # creates the production deployment and pushes the functions
```

Then:

1. Set the three secrets above (add `--prod` if `convex env` asks which deployment).
2. Copy the deployment's **HTTP actions URL** (`https://<name>.convex.site`) into the root
   `local.properties` as `nutritionscribe.aiProxyUrl=` and rebuild the Play app.
3. In RevenueCat add a webhook to `https://<name>.convex.site/revenuecat/webhook` with
   the Authorization header value from `REVENUECAT_WEBHOOK_AUTH`.

## Deletion requests

The app shows the first 8 characters of its id at the bottom of Settings › AI subscription.

```bash
npx convex run usage:forgetUser '{"idStart":"3f1c2a9e"}'   # prints how many records went
```

## Tests

```bash
npm test          # vitest: the rules, and every route through convex-test with OpenAI and RevenueCat mocked
npm run typecheck
```

To try it end to end without accounts, run the local backend and the fakes:

```bash
CONVEX_AGENT_MODE=anonymous npx convex dev          # a local backend on 127.0.0.1:3210/3211
node tools/fake-upstreams.mjs                        # fake OpenAI + RevenueCat on :4999
CONVEX_AGENT_MODE=anonymous npx convex env set OPENAI_BASE_URL http://127.0.0.1:4999   # and the others
```

A debug Play build pointed at it (`-Pnutritionscribe.debugProxyUrl=http://127.0.0.1:3211`,
`adb reverse tcp:3211 tcp:3211`) routes through it when Settings › Debugging › "Preview the
subscription" is on. This was run on 2026-11-21: a lookup from the Android 16 emulator went
phone → server → fake OpenAI with the server's key, and its cost was recorded.
