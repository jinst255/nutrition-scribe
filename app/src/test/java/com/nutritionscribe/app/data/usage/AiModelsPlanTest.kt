package com.nutritionscribe.app.data.usage

import com.nutritionscribe.app.data.repository.AiBackendKind
import com.nutritionscribe.app.data.repository.AiJob
import com.nutritionscribe.shared.billing.PaidPlan
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * A subscriber can't choose models (11-21), so a model picked earlier on their own key
 * must stop being used once they subscribe. Hiding the AI models screen alone would leave
 * that saved pick running, perhaps the costly one, on a bill that's now ours.
 */
class AiModelsPlanTest {

    @Test
    fun ownKeyUsesTheModelTheyPicked() {
        assertEquals("gpt-5.6-sol", AiModels.forPlan(PaidPlan.OWN_KEY, AiJob.LOOKUP, AiBackendKind.OPENAI, "gpt-5.6-sol"))
        assertEquals("claude-haiku-4-5", AiModels.forPlan(PaidPlan.OWN_KEY, AiJob.ASK, AiBackendKind.ANTHROPIC, "claude-haiku-4-5"))
        assertEquals("gpt-4o-transcribe", AiModels.forPlan(PaidPlan.OWN_KEY, AiJob.SPEECH, AiBackendKind.OPENAI, "gpt-4o-transcribe"))
    }

    @Test
    fun aSubscriberGetsTheDefaultWhateverWasPickedBefore() {
        for (job in AiJob.entries) for (kind in AiBackendKind.entries) {
            val k = if (job == AiJob.SPEECH) AiBackendKind.OPENAI else kind
            for (picked in listOf(null, AiModels.options(job, k).last().id, "gpt-5.6-sol", "not-a-model")) {
                assertEquals("$job $k $picked", AiModels.default(job, k), AiModels.forPlan(PaidPlan.SUBSCRIPTION, job, k, picked))
            }
        }
    }
}
