package com.nutritionscribe.app.ui.billing

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Forum
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.TravelExplore
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nutritionscribe.app.data.billing.Billing
import com.nutritionscribe.app.data.billing.BuyResult
import com.nutritionscribe.app.data.billing.Offer
import com.nutritionscribe.app.data.billing.SubState
import com.nutritionscribe.app.di.ServiceLocator
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.util.Date

/** Settings › AI's line about the subscription. */
fun subscriptionLine(s: SubState): String = when (s) {
    is SubState.Active -> when {
        s.expiresAt == null -> "Active"
        s.willRenew -> "Active · renews ${day(s.expiresAt)}"
        else -> "Active until ${day(s.expiresAt)}"
    }
    SubState.Unknown -> "AI help without a key of your own · checking Google Play…"
    SubState.None -> "AI help without a key of your own, billed by Google Play"
}

private fun day(ms: Long): String = DateFormat.getDateInstance(DateFormat.MEDIUM).format(Date(ms))

private fun Context.activity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.activity()
    else -> null
}

/**
 * Settings › AI › AI subscription (11-21): what the subscription gives, its price from
 * Google Play, Subscribe at the bottom, and Restore. Someone with their own key never
 * needs this; the last line takes them back to the key box.
 */
@Composable
fun SubscriptionScreen(onUseOwnKey: () -> Unit) {
    val subscription = ServiceLocator.subscription
    val state by subscription.state.collectAsState()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var offer by remember { mutableStateOf<Offer?>(null) }
    var loading by remember { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) {
        offer = subscription.billing.offer()
        loading = false
    }
    val active = state is SubState.Active
    val events = ServiceLocator.debugEvents

    fun manage() {
        events.event("subscription_manage")
        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(Billing.MANAGE_URL))) }
    }

    Column(Modifier.fillMaxSize()) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("AI help, no key needed", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text(
                "Say or type what you ate and the AI works out the numbers. The subscription pays for the AI, " +
                    "so you don't need an OpenAI or Anthropic account of your own.",
                style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.secondary,
            )
            val scheme = MaterialTheme.colorScheme
            Surface(shape = MaterialTheme.shapes.medium, color = scheme.surface, border = BorderStroke(1.dp, scheme.outlineVariant)) {
                Column {
                    Perk(Icons.Outlined.Mic, "Speech that gets brand names right", "Hold to say what you ate; it's written out for you.")
                    HorizontalDivider(color = scheme.outlineVariant)
                    Perk(Icons.Outlined.TravelExplore, "Restaurant and brand foods", "Looked up, online when the AI doesn't know one.")
                    HorizontalDivider(color = scheme.outlineVariant)
                    Perk(Icons.Outlined.Forum, "Ask about your log", "What you're short on, how a week went, what to eat next.")
                    HorizontalDivider(color = scheme.outlineVariant)
                    Perk(Icons.Outlined.Lock, "Your log stays on this phone", "What you log is sent to the AI to work it out, never kept by us.")
                }
            }
            if (active) {
                Text(subscriptionLine(state), style = MaterialTheme.typography.titleMedium, color = scheme.primary)
            }
            Text(
                (offer?.let { "Billed by Google Play every ${it.period} until you cancel. " } ?: "Billed by Google Play until you cancel. ") +
                    "Cancel any time in Google Play › Subscriptions. A fair-use limit keeps the price low; if you reach it, " +
                    "the food log keeps working and AI help comes back the next day or month.",
                style = MaterialTheme.typography.bodySmall, color = scheme.secondary,
            )
            note?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = scheme.error) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (!active) TextButton(enabled = !busy, onClick = {
                    busy = true; note = null
                    events.event("subscription_restore")
                    scope.launch {
                        when (val r = subscription.billing.restore()) {
                            BuyResult.Done -> note = null
                            BuyResult.Cancelled -> Unit
                            is BuyResult.Failed -> note = r.message
                        }
                        busy = false
                    }
                }, modifier = Modifier.heightIn(min = 48.dp)) { Text("Restore a purchase") }
                TextButton(onClick = onUseOwnKey, modifier = Modifier.heightIn(min = 48.dp)) { Text("Use my own key instead") }
            }
            // For a deletion request (privacy policy): enough to find this phone's usage records,
            // too little to use as the token itself.
            val idStart by androidx.compose.runtime.produceState<String?>(null) {
                value = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                    ServiceLocator.settingsRepository.subscriberToken()?.take(8)
                }
            }
            idStart?.let { Text("Subscription id $it", style = MaterialTheme.typography.labelSmall, color = scheme.secondary) }
        }
        Surface(tonalElevation = 2.dp) {
            Box(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 16.dp, vertical = 12.dp)) {
                if (active) {
                    Button(onClick = ::manage, modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp)) { Text("Manage in Google Play") }
                } else {
                    val o = offer
                    Button(
                        enabled = !busy && o != null,
                        onClick = {
                            val activity = context.activity() ?: return@Button
                            busy = true; note = null
                            events.event("subscription_buy")
                            scope.launch {
                                when (val r = subscription.billing.buy(activity)) {
                                    BuyResult.Done -> events.event("subscription_bought")
                                    BuyResult.Cancelled -> events.event("subscription_cancelled")
                                    is BuyResult.Failed -> { note = r.message; events.event("subscription_failed", "message" to r.message) }
                                }
                                busy = false
                            }
                        },
                        modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp),
                    ) {
                        Text(
                            when {
                                o == null && loading -> "Checking Google Play…"
                                o == null -> "Not on sale right now"
                                o.trial != null -> "Start ${o.trial} · then ${o.price} a ${o.period}"
                                else -> "Subscribe · ${o.price} a ${o.period}"
                            },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun Perk(icon: ImageVector, title: String, detail: String) {
    val scheme = MaterialTheme.colorScheme
    Row(
        Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(40.dp).background(scheme.secondaryContainer, CircleShape), contentAlignment = Alignment.Center) {
            Icon(icon, null, tint = scheme.primary)
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            Text(detail, style = MaterialTheme.typography.bodySmall, color = scheme.secondary)
        }
    }
}
