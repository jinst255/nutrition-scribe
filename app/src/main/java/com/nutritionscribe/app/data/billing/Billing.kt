package com.nutritionscribe.app.data.billing

import android.app.Activity
import android.content.Context
import kotlinx.coroutines.flow.StateFlow

/** Whether this phone's Google account has the AI subscription, as Google Play last said. */
sealed interface SubState {
    /** Not asked yet, or Play couldn't be reached and nothing is remembered. */
    data object Unknown : SubState
    data object None : SubState
    data class Active(val expiresAt: Long?, val willRenew: Boolean) : SubState
}

/** The subscription on sale, in the person's own currency, e.g. "$2.99" a "month". */
data class Offer(val price: String, val period: String, val trial: String?)

sealed interface BuyResult {
    data object Done : BuyResult
    data object Cancelled : BuyResult
    data class Failed(val message: String) : BuyResult
}

/**
 * Buying the AI subscription. The Play build sells it through Google Play Billing (via
 * RevenueCat); the GitHub build can't take payments, so its [available] is false and the
 * subscription never shows there.
 */
interface Billing {
    val available: Boolean
    val state: StateFlow<SubState>
    fun start(context: Context, apiKey: String, userId: String)
    suspend fun offer(): Offer?
    suspend fun buy(activity: Activity): BuyResult
    suspend fun restore(): BuyResult

    companion object {
        /** RevenueCat's entitlement id; the server checks the same one (REVENUECAT_ENTITLEMENT). */
        const val ENTITLEMENT = "ai"
        const val MANAGE_URL = "https://play.google.com/store/account/subscriptions?package=com.nutritionscribe"
    }
}
