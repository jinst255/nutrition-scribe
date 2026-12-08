package com.nutritionscribe.app.data.update

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * The Play build (11-21) must not update itself. Play's Device and Network Abuse policy
 * forbids an app updating by any route but Play or downloading executable code, and
 * REQUEST_INSTALL_PACKAGES is a restricted permission. A Play upload with the GitHub
 * updater inside would be rejected, or the app removed later. So the updater, its
 * permission and its receiver live only in the github flavour, and nothing the play
 * flavour builds from may bring them back.
 */
class PlayBuildTest {
    private fun sources(dir: String) = File(dir).walkTopDown().filter { it.isFile && (it.extension == "kt" || it.extension == "xml") }.toList()

    @Test
    fun noManifestThePlayBuildUsesAsksToInstallApps() {
        for (m in listOf("src/main/AndroidManifest.xml", "src/play/AndroidManifest.xml").map(::File).filter { it.exists() }) {
            val text = m.readText()
            assertFalse("$m asks to install packages", text.contains("REQUEST_INSTALL_PACKAGES"))
            assertFalse("$m declares the update receiver", text.contains("UpdateResultReceiver"))
        }
    }

    @Test
    fun noCodeThePlayBuildCompilesInstallsOrDownloadsApks() {
        val files = sources("src/main/java") + sources("src/play/java")
        assertTrue("found the sources", files.size > 50)
        for (f in files) {
            val text = f.readText()
            assertFalse("${f.path} uses PackageInstaller", text.contains("PackageInstaller"))
            assertFalse("${f.path} opens the unknown-sources setting", text.contains("MANAGE_UNKNOWN_APP_SOURCES"))
            assertFalse("${f.path} downloads an APK", Regex("""\.apk["']""").containsMatchIn(text) && text.contains("openConnection"))
        }
    }

    @Test
    fun thePlayStandInNeverLooksForUpdates() {
        val stub = File("src/play/java/com/nutritionscribe/app/data/update/AppUpdater.kt").readText()
        assertTrue(stub.contains("val enabled: Boolean = false"))
        assertFalse(stub.contains("RELEASES_API") || stub.contains("openConnection") || stub.contains("OkHttp"))
    }
}
