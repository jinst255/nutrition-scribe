package com.nutritionscribe.app

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/*
 * Found 11-21 while preparing the Play upload: the watch app still targeted API 34, but since
 * 31 August 2026 Google Play takes Wear OS apps and updates only when they target API 35 or
 * higher (phone apps: 36). The upload would have been refused. Raise these with each year's
 * Play deadline; never lower them.
 */
class PlayTargetSdkTest {
    private fun target(module: String): Int =
        Regex("""targetSdk\s*=\s*(\d+)""").find(File("../$module/build.gradle.kts").readText())!!.groupValues[1].toInt()

    @Test
    fun thePhoneAppTargetsWhatPlayAsksOfPhoneApps() = assertTrue(target("app") >= 36)

    @Test
    fun theWatchAppTargetsWhatPlayAsksOfWearOsApps() = assertTrue("wear targetSdk ${target("wear")}", target("wear") >= 35)
}
