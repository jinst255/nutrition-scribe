package com.nutritionscribe.app.data.billing

import android.app.Activity
import android.content.Context
import com.revenuecat.purchases.CustomerInfo
import com.revenuecat.purchases.LogLevel
import com.revenuecat.purchases.Package
import com.revenuecat.purchases.PurchaseParams
import com.revenuecat.purchases.Purchases
import com.revenuecat.purchases.PurchasesConfiguration
import com.revenuecat.purchases.PurchasesException
import com.revenuecat.purchases.PurchasesTransactionException
import com.revenuecat.purchases.awaitCustomerInfo
import com.revenuecat.purchases.awaitOfferings
import com.revenuecat.purchases.awaitPurchase
import com.revenuecat.purchases.awaitRestore
import com.revenuecat.purchases.interfaces.UpdatedCustomerInfoListener
import com.revenuecat.purchases.models.Period
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

/** The Play build sells the subscription through Google Play Billing, by way of RevenueCat. */
object BillingProvider {
    fun create(): Billing = RevenueCatBilling()
}

/**
 * The phone's RevenueCat app user id is its subscriber token (a random UUID, kept in the
 * encrypted preferences), so Nutrition Scribe's server can ask RevenueCat about exactly
 * this subscriber. A new phone restores the purchase onto its own new id.
 */
private class RevenueCatBilling : Billing {
    override val available = true
    private val _state = MutableStateFlow<SubState>(SubState.Unknown)
    override val state: StateFlow<SubState> = _state
    @Volatile private var started = false

    override fun start(context: Context, apiKey: String, userId: String) {
        if (started) return
        started = true
        Purchases.logLevel = LogLevel.WARN
        Purchases.configure(PurchasesConfiguration.Builder(context.applicationContext, apiKey).appUserID(userId).build())
        Purchases.sharedInstance.updatedCustomerInfoListener = UpdatedCustomerInfoListener { publish(it) }
        CoroutineScope(SupervisorJob() + Dispatchers.IO).launch {
            // RevenueCat answers from its cache when offline; a failure here means it truly can't
            // say (no Play, a bad key), so show "not subscribed" rather than "checking" for ever.
            runCatching { Purchases.sharedInstance.awaitCustomerInfo() }
                .onSuccess { publish(it) }
                .onFailure { if (_state.value == SubState.Unknown) _state.value = SubState.None }
        }
    }

    private fun publish(info: CustomerInfo) {
        val e = info.entitlements[Billing.ENTITLEMENT]
        _state.value = if (e?.isActive == true) SubState.Active(e.expirationDate?.time, e.willRenew) else SubState.None
    }

    private suspend fun current(): Package? {
        if (!started) return null
        val offering = Purchases.sharedInstance.awaitOfferings().current ?: return null
        return offering.monthly ?: offering.availablePackages.firstOrNull()
    }

    override suspend fun offer(): Offer? = runCatching {
        val p = current()?.product ?: return null
        Offer(p.price.formatted, p.period?.let(::periodWord) ?: "month", p.defaultOption?.freePhase?.billingPeriod?.let(::trialWords))
    }.getOrNull()

    override suspend fun buy(activity: Activity): BuyResult = try {
        val pkg = current() ?: return BuyResult.Failed("The subscription isn't on sale right now. Try again later.")
        val result = Purchases.sharedInstance.awaitPurchase(PurchaseParams.Builder(activity, pkg).build())
        publish(result.customerInfo)
        BuyResult.Done
    } catch (e: PurchasesTransactionException) {
        if (e.userCancelled) BuyResult.Cancelled else BuyResult.Failed(e.error.message)
    } catch (e: PurchasesException) {
        BuyResult.Failed(e.error.message)
    }

    override suspend fun restore(): BuyResult = try {
        if (!started) BuyResult.Failed("Google Play isn't ready yet.")
        else {
            publish(Purchases.sharedInstance.awaitRestore())
            if (_state.value is SubState.Active) BuyResult.Done
            else BuyResult.Failed("No subscription was found on this phone's Google account.")
        }
    } catch (e: PurchasesException) {
        BuyResult.Failed(e.error.message)
    }

    private fun periodWord(p: Period): String = when (p.unit) {
        Period.Unit.YEAR -> if (p.value == 1) "year" else "${p.value} years"
        Period.Unit.MONTH -> if (p.value == 1) "month" else "${p.value} months"
        Period.Unit.WEEK -> if (p.value == 1) "week" else "${p.value} weeks"
        else -> if (p.value == 1) "day" else "${p.value} days"
    }

    private fun trialWords(p: Period): String = when (p.unit) {
        Period.Unit.WEEK -> "${p.value * 7}-day free trial"
        Period.Unit.MONTH -> if (p.value == 1) "1-month free trial" else "${p.value}-month free trial"
        Period.Unit.YEAR -> "${p.value}-year free trial"
        else -> "${p.value}-day free trial"
    }
}
