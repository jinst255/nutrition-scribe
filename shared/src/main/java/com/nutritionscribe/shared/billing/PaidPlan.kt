package com.nutritionscribe.shared.billing

/**
 * How someone pays for the AI (owner, 11-21: "If someone pays with their own key, they can
 * change models and view charges, if they pay through the subscription, don't let them").
 *
 * - [OWN_KEY]: their own OpenAI or Anthropic key, so the bills are theirs. They pick each
 *   job's model and see what every call cost. This is how the app has always worked.
 * - [SUBSCRIPTION]: they pay Nutrition Scribe and the app picks the models. No model
 *   choice, and no AI spending screen or per-entry costs, since those costs aren't theirs.
 *
 * Billing isn't connected yet (Google Play Billing or Stripe, still being chosen), so for
 * now the plan is only set by hand on test builds. Anything unknown reads as [OWN_KEY]:
 * an install from before plans existed keeps everything it had.
 */
enum class PaidPlan(val key: String) {
    OWN_KEY("own_key"),
    SUBSCRIPTION("subscription");

    /** Whether Advanced › AI models shows, and a chosen model is used instead of the default. */
    val choosesModels: Boolean get() = this == OWN_KEY

    /** Whether AI spending, its Settings row and an entry's AI cost show. */
    val seesCharges: Boolean get() = this == OWN_KEY

    companion object {
        fun fromKey(key: String?): PaidPlan = entries.firstOrNull { it.key == key } ?: OWN_KEY

        /**
         * What the app shows: a subscriber's view once Google Play says the subscription is
         * active, or while a test build previews it. Otherwise own key, as it always was.
         */
        fun resolve(subscribed: Boolean, preview: Boolean): PaidPlan = if (subscribed || preview) SUBSCRIPTION else OWN_KEY

        /**
         * Whether AI calls go through Nutrition Scribe's server instead of the person's own key:
         * only with a server address in this build, and only for a real subscription, or a
         * preview on a debug build pointed at a local test server. A preview on a test build
         * someone was handed never routes, so their own key keeps paying.
         */
        fun routes(subscribed: Boolean, preview: Boolean, debuggable: Boolean, hasServer: Boolean): Boolean =
            hasServer && (subscribed || (preview && debuggable))
    }
}
