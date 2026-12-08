package com.nutritionscribe.shared.billing

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * A subscriber's AI calls go to Nutrition Scribe's server instead of OpenAI (11-21). The
 * one thing that must never happen: someone's own OpenAI key sent to our server. So only
 * a request carrying the subscriber token is rerouted, and only an OpenAI one.
 */
class ProxyRouteTest {
    private val token = "3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70"
    private val base = "https://example-123.convex.site"

    @Test
    fun aSubscribersOpenAiCallGoesToTheServer() {
        assertEquals("$base/v1/chat/completions", ProxyRoute.url("https://api.openai.com/v1/chat/completions", "Bearer $token", token, base))
        assertEquals("$base/v1/responses", ProxyRoute.url("https://api.openai.com/v1/responses", "Bearer $token", token, "$base/"))
        assertEquals("$base/v1/audio/transcriptions", ProxyRoute.url("https://api.openai.com/v1/audio/transcriptions", "Bearer $token", token, base))
    }

    @Test
    fun someonesOwnKeyNeverGoesToTheServer() {
        for (auth in listOf("Bearer sk-proj-abc", "Bearer $token-x", "Bearer ", null, token)) {
            assertEquals("https://api.openai.com/v1/responses", ProxyRoute.url("https://api.openai.com/v1/responses", auth, token, base))
        }
    }

    @Test
    fun nothingButOpenAiIsRerouted() {
        for (u in listOf("https://api.anthropic.com/v1/messages", "https://world.openfoodfacts.org/api/v2/product/1", "http://api.openai.com/v1/responses", "https://api.openai.com.evil.example/v1/responses")) {
            assertEquals(u, ProxyRoute.url(u, "Bearer $token", token, base))
        }
    }

    @Test
    fun withoutATokenOrAServerNothingChanges() {
        val u = "https://api.openai.com/v1/responses"
        assertEquals(u, ProxyRoute.url(u, "Bearer $token", null, base))
        assertEquals(u, ProxyRoute.url(u, "Bearer $token", "", base))
        assertEquals(u, ProxyRoute.url(u, "Bearer $token", token, ""))
        assertEquals(u, ProxyRoute.url(u, "Bearer $token", token, null))
    }

    @Test
    fun aNewTokenIsALongRandomIdTheServerAccepts() {
        val a = ProxyRoute.newToken()
        val b = ProxyRoute.newToken()
        assertFalse(a == b)
        assertTrue(a, Regex("^[A-Za-z0-9_-]{20,100}$").matches(a))
    }
}
