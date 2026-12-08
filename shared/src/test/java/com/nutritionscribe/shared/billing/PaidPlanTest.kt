package com.nutritionscribe.shared.billing

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Own key or subscription (11-21). Someone on their own key pays the provider, so they
 * choose the models and see the charges. A subscriber pays us, so neither shows.
 */
class PaidPlanTest {

    @Test
    fun ownKeyChoosesModelsAndSeesCharges() {
        assertTrue(PaidPlan.OWN_KEY.choosesModels)
        assertTrue(PaidPlan.OWN_KEY.seesCharges)
    }

    @Test
    fun aSubscriberNeitherChoosesModelsNorSeesCharges() {
        assertFalse(PaidPlan.SUBSCRIPTION.choosesModels)
        assertFalse(PaidPlan.SUBSCRIPTION.seesCharges)
    }

    @Test
    fun anInstallFromBeforePlansKeepsEverything() {
        for (k in listOf(null, "", "OWN_KEY", "Subscription", "family", " subscription")) {
            assertEquals(k.toString(), PaidPlan.OWN_KEY, PaidPlan.fromKey(k))
        }
    }

    @Test
    fun aRealSubscriptionOrAPreviewShowsTheSubscribersView() {
        assertEquals(PaidPlan.OWN_KEY, PaidPlan.resolve(subscribed = false, preview = false))
        assertEquals(PaidPlan.SUBSCRIPTION, PaidPlan.resolve(subscribed = true, preview = false))
        assertEquals(PaidPlan.SUBSCRIPTION, PaidPlan.resolve(subscribed = false, preview = true))
    }

    /*
     * The preview switch on a test build (11-21) says "your key still pays". If it routed
     * calls to the server, a tester's lookups would fail there (no subscription) or, worse,
     * run on our key. Only a debug build pointed at a local test server may route a preview.
     */
    @Test
    fun onlyARealSubscriptionRoutesCallsThroughTheServer() {
        assertTrue(PaidPlan.routes(subscribed = true, preview = false, debuggable = false, hasServer = true))
        assertFalse(PaidPlan.routes(subscribed = false, preview = true, debuggable = false, hasServer = true))
        assertTrue(PaidPlan.routes(subscribed = false, preview = true, debuggable = true, hasServer = true))
        assertFalse(PaidPlan.routes(subscribed = false, preview = false, debuggable = true, hasServer = true))
        for (s in listOf(true, false)) for (p in listOf(true, false)) for (d in listOf(true, false))
            assertFalse(PaidPlan.routes(s, p, d, hasServer = false))
    }

    @Test
    fun theSavedKeyReadsBack() {
        for (p in PaidPlan.entries) assertEquals(p, PaidPlan.fromKey(p.key))
    }
}
