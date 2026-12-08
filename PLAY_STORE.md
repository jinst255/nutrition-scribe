# Google Play launch

Where the Play launch stands (rewritten 2026-11-21, when the owner chose Google Play with
a subscription). The code side is done and tested; what's left needs the owner's accounts.

## Done in the code

- **Two builds of one app.** `github` is the sideloaded APK in `releases/`, which updates
  itself from GitHub. `play` is the Play upload (`:app:bundlePlayRelease`). It has no
  self-updater, no install permission and no APK download (Play's Device and Network Abuse
  policy; `PlayBuildTest`), and it sells the subscription. Same applicationId, same key.
- **The subscription.**
  - Google Play Billing 8.3 through RevenueCat 10.30.1. The 11.x line needs Kotlin 2.2.
  - Settings › AI › AI subscription, and "Subscribe instead" at setup's key step.
  - A subscriber gets no model choice, no spending screen and no prices, and their calls use
    the default models (`PaidPlan`, `AiModels.forPlan`).
- **The server** (`backend/`, Convex). It checks every request against what the app sends,
  checks the subscription with RevenueCat, enforces per-person and global spending limits,
  forwards to OpenAI with our key, and records only counts and costs.
  - 31 tests.
  - Run end to end on 2026-11-21: Android 16 emulator → local Convex → fake OpenAI and
    RevenueCat.
- **Target API.**
  - The phone targets 36. Checked on an Android 16 emulator: edge-to-edge layout, onboarding,
    logging, the camera, light and dark.
  - The watch targets 35, which Play has required of Wear OS apps since 2026-08-31. Checked on
    a Wear OS 6 emulator. `PlayTargetSdkTest` guards both.
- **16 KB memory pages.** CameraX was 1.3.4, whose camera library wouldn't load on 16 KB-page
  phones, and Play refuses that for Android 15+ targets. It's now 1.4.2 (`SixteenKbPagesTest`
  reads every built APK).
- **Store material** (`docs/play/`):
  - listing text that fits the limits;
  - the 512 icon, the 1024×500 feature graphic, five phone screenshots and three watch ones,
    all from made-up data;
  - the privacy policy;
  - Data safety answers.
- **Signing.** Both builds are signed with the one release key
  (`989f0462…edace2f`).

## What needs you, in order

1. **Play Console account.** It costs $25 and needs ID verification, which can take days.
   A personal account must run a closed test with **12 testers opted in for 14 days** before
   it can publish; an organization account (needs a D-U-N-S number) skips that.
2. **App signing (when creating the app).** Choose to **upload your own app signing key**
   (`~/keystores/protein-scribe.jks`, through Play's PEPK tool) rather than letting Google
   make one.
   - Same key: the GitHub APK and the Play app are the same app to Android, so a tester can
     move from one to the other without losing their log.
   - Google's key: they can't. Moving would mean uninstalling, and a backup and restore.
3. **An internal test release first.** Play won't let you create the subscription product
   until a build that uses Billing has been uploaded.
   - Build `:app:bundlePlayRelease` and `:wear:bundleRelease`, then upload to Internal testing.
   - Each upload needs a new versionCode, and phone and watch codes must never repeat each
     other. Easiest: keep the watch's codes from 1000 up.
4. **The subscription product.** Play Console › Monetize › Subscriptions: one monthly base
   plan, optionally with a free-trial offer (`docs/play/listing.md`).
5. **RevenueCat** (check its current pricing; small apps have been free).
   - Make a project with a Google Play app. Give it a Play service account JSON (Play
     Console › Setup › API access).
   - Make an entitlement **`ai`** and an offering **default** with the monthly package.
   - Copy the public SDK key (`goog_…`) into `local.properties` as `nutritionscribe.revenuecatKey=`.
6. **The server.** Follow `backend/README.md` › First deploy.
   - `npx convex login`, then `npx convex deploy`.
   - Set the OpenAI key (a separate project key with a monthly budget set at OpenAI), the
     RevenueCat secret key, and the webhook secret.
   - Put the `.convex.site` URL in `local.properties` as `nutritionscribe.aiProxyUrl=`.
   - Add the RevenueCat webhook.
7. **Rebuild with both keys and test a real purchase.** Use a license-tester Google account
   (Play Console › Settings › License testing): subscribe, log a food, check the server
   recorded it, cancel, and check AI stops.
8. **Fill in the listing** from `docs/play/`.
   - The privacy policy URL works once this is pushed.
   - Add a support email, also in the policy's last line.
   - Content rating questionnaire; target audience 13+; ads: none.
   - Health apps declaration: diet and nutrition tracking, not a medical device.
9. **Turn beta off for the Play build.** A versionName without "-test" (1.11, say) hides
   the tester screens. The beta code stays in for later.
10. **Closed test, then production.** 12 testers for 14 days, then apply for production
    access.

## Should fix before launch, not blocking

- **`isMinifyEnabled = false`.** R8 would roughly halve the 50 MB download, but Room,
  Moshi and serialization need keep rules that have never been tested. Doing it untested
  trades size for release-only crashes. Worth one session with a full emulator pass.
- **`allowBackup="false"`** means a new phone doesn't get the log back automatically
  (Back up & restore still works). Worth reconsidering for strangers.
- **The debug log screen** is under Settings › Advanced in release builds. That's harmless
  (it only shows the person's own log), but strangers don't need it.
- **The subscription screenshot** was left out of the listing because it showed "Not on
  sale" on the emulator. Retake it once the product exists (`docs/play/src/`).
