package com.nutritionscribe.app.data.billing

import com.nutritionscribe.shared.billing.ProxyRoute

/**
 * Where OpenAI calls go right now: straight to OpenAI, or, for a subscriber, to Nutrition
 * Scribe's server ([ProxyRoute]). Set by [Subscription]; read by every transport that
 * talks to OpenAI (UsageMeter, the speech upload, the older OkHttp client).
 */
object AiRoute {
    @Volatile private var token: String? = null
    @Volatile private var base: String? = null

    fun set(token: String?, base: String?) {
        this.token = token
        this.base = base
    }

    fun url(url: String, authorization: String?): String = ProxyRoute.url(url, authorization, token, base)
}
