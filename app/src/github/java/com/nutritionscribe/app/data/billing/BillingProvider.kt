package com.nutritionscribe.app.data.billing

import android.app.Activity
import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** The GitHub build takes no payments: no subscription, own key or offline only. */
object BillingProvider {
    fun create(): Billing = object : Billing {
        override val available = false
        override val state: StateFlow<SubState> = MutableStateFlow(SubState.None)
        override fun start(context: Context, apiKey: String, userId: String) = Unit
        override suspend fun offer(): Offer? = null
        override suspend fun buy(activity: Activity): BuyResult = BuyResult.Failed("Subscriptions are sold through Google Play.")
        override suspend fun restore(): BuyResult = BuyResult.Failed("Subscriptions are sold through Google Play.")
    }
}
