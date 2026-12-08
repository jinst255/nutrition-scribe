# Google Play listing

Paste these into Play Console › Grow › Store presence › Main store listing. Graphics are in
this folder: `icon-512.png`, `feature-graphic.png` (1024×500), `screenshots/phone-*.png`
(1080×1920) and `screenshots/watch-*.png` (384×384, for the Wear OS form factor). They're all
made from the demo log in `tools/demo_seed.py`, never a real one. `src/` rebuilds them.

## App name (30 max)

Nutrition Scribe: Food Log

## Short description (80 max)

Say what you ate and get the nutrition. Calories, protein and more, no account.

## Full description (4000 max)

Nutrition Scribe is a food log you talk to. Say, type or scan what you ate, in your own
words, and it works out the calories, protein, carbs, fat, fiber, sugar, sodium and more.

"Two eggs and toast." "Half a cup of cottage cheese." "My usual lunch but two burritos."

CHECK IT ONCE, THEN IT JUST LOGS
The first time you log a food, you see what it found and fix the amount if you need to.
After that, the same food logs straight away.

BUILT-IN FOOD DATA THAT WORKS OFFLINE
• 230,000 package labels and 13,400 USDA foods are on your phone from the start.
• Scan a barcode or a Nutrition Facts label; the phone reads it itself.
• Add the stores you shop at for their own products.
• No connection needed for any of it.

AI HELP WHEN YOU WANT IT
Turn on AI and it handles anything you can say in words: restaurant meals, recipes, a
plate you can only describe. Speech that gets brand names right, and Ask, which answers
questions about your own log: what you're short on, how a week went, what to eat next.
Use AI with your own OpenAI or Anthropic key, or subscribe in the app and it comes with it.

GOALS THAT FIT YOU
Set targets for what matters to you, or let it work them out from your height, weight and
activity. Limits read as "stay under", goals as "reach". A streak that forgives rest days.

SEE HOW IT'S GOING
Daily averages against the two weeks before, a chart for every nutrient, and the foods
that brought you there. Search everything you've ever logged.

ON YOUR WATCH
The Wear OS app shows today's goals, logs by voice, and repeats a usual meal in one tap.

YOUR LOG STAYS ON YOUR PHONE
No account, no ads, no tracking. Nothing you eat leaves your phone unless you turn on AI,
and before anything is sent the app shows what goes and what the AI provider says it does
with it. Back up and restore your log whenever you like.

The numbers are estimates to help you keep track, not medical advice.

## Category and contact

- App category: Health & Fitness
- Tags: food log, calorie counter, nutrition tracker, protein tracker
- Email: (the owner's support address)
- Website: https://github.com/jinst255/nutrition-scribe
- Privacy policy: https://github.com/jinst255/nutrition-scribe/blob/main/docs/play/privacy-policy.md

## Subscription (Play Console › Monetize › Subscriptions)

- Product id: `ai_monthly` (any id works; RevenueCat maps it to the `ai` entitlement)
- One base plan, monthly, auto-renewing. Price is the owner's call; the server's default
  limits assume at least $1.99 a month (`backend/README.md`).
- Optional free trial offer (e.g. 7 days): the app's button reads "Start 7-day free trial".
- Benefits shown in Play: "AI food lookups", "Speech to text", "Ask about your log".
