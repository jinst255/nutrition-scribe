package com.nutritionscribe.app.data.billing

import android.content.Context
import com.nutritionscribe.app.data.repository.SettingsRepository
import com.nutritionscribe.app.ui.debuglog.DebugEvents
import com.nutritionscribe.shared.billing.PaidPlan
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch

/**
 * The AI subscription (11-21): whether there is one, what the app shows because of it
 * ([plan]), and where AI calls go ([AiRoute]).
 *
 * While calls go through the server, the phone's OpenAI "key" is its subscriber token
 * (SettingsRepository.getApiKey), so every existing "is there a key" check, consent prompt
 * and client works unchanged, and only requests carrying that token are rerouted.
 */
class Subscription(
    context: Context,
    private val settings: SettingsRepository,
    private val events: DebugEvents,
    val billing: Billing,
    private val serverUrl: String,
    revenuecatKey: String,
    private val debuggable: Boolean,
    scope: CoroutineScope,
) {
    /** Whether this build sells the subscription: the Play build, set up with its keys. */
    val offered: Boolean = billing.available && revenuecatKey.isNotBlank() && serverUrl.isNotBlank()

    val state: StateFlow<SubState> = billing.state

    private val _plan = MutableStateFlow<PaidPlan?>(null)
    /** Own key or subscriber, for what the screens show (model choice, charges). Null until first worked out. */
    val plan: StateFlow<PaidPlan?> = _plan

    private val _routing = MutableStateFlow(false)
    /** True while AI calls go through Nutrition Scribe's server. */
    val routing: StateFlow<Boolean> = _routing

    init {
        // The token is read from the encrypted store (slow on first open): off the main thread.
        if (offered) scope.launch {
            val token = settings.subscriberToken() ?: return@launch
            kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Main) { billing.start(context, revenuecatKey, token) }
        }
        scope.launch {
            combine(state, settings.paidPlan) { s, preview -> Pair(s is SubState.Active, preview == PaidPlan.SUBSCRIPTION) }
                .distinctUntilChanged()
                .collect { (subscribed, preview) ->
                    _plan.value = PaidPlan.resolve(subscribed, preview)
                    val route = PaidPlan.routes(subscribed, preview, debuggable, serverUrl.isNotBlank())
                    val token = if (route) settings.subscriberToken() else null
                    AiRoute.set(token, if (token != null) serverUrl else null)
                    settings.setSubscriptionKey(token)
                    _routing.value = token != null
                    events.event("subscription", "subscribed" to subscribed, "preview" to preview, "routing" to (token != null))
                }
        }
    }
}
