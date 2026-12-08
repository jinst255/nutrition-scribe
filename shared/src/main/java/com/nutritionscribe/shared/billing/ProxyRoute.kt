package com.nutritionscribe.shared.billing

/**
 * Where a subscriber's AI calls go (11-21). With the subscription, the phone's "OpenAI
 * key" is its subscriber token (its RevenueCat app user id), and the same requests go to
 * Nutrition Scribe's server (backend/convex/http.ts), which checks the subscription and
 * forwards them to OpenAI with our key.
 *
 * Only a request carrying exactly that token is rerouted, and only an OpenAI one, so a
 * person's own key is never sent to our server.
 */
object ProxyRoute {
    const val OPENAI = "https://api.openai.com/"

    fun url(url: String, authorization: String?, token: String?, base: String?): String {
        if (token.isNullOrBlank() || base.isNullOrBlank()) return url
        if (authorization != "Bearer $token") return url
        if (!url.startsWith(OPENAI)) return url
        return base.trimEnd('/') + "/" + url.removePrefix(OPENAI)
    }

    /** A fresh subscriber token: a random UUID, which the server's token check accepts. */
    fun newToken(): String = java.util.UUID.randomUUID().toString()
}
