package com.nutritionscribe.app

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.zip.ZipFile

/*
 * Found 11-21 while preparing the Play upload: CameraX 1.3.4's libimage_processing_util_jni.so
 * had its LOAD segments aligned to 4 KB. Google Play refuses apps targeting Android 15+ whose
 * 64-bit native libraries can't load on 16 KB-page devices, and on such a phone the camera
 * would have failed to start. CameraX 1.4 ships them 16 KB-aligned.
 */
class SixteenKbPagesTest {

    @Test
    fun cameraXIsAVersionWithSixteenKbLibraries() {
        val gradle = File("build.gradle.kts").readText()
        val versions = Regex("""androidx\.camera:camera-[a-z0-9]+:(\d+)\.(\d+)""").findAll(gradle).map { it.groupValues[1].toInt() to it.groupValues[2].toInt() }.toList()
        assertTrue("CameraX is declared", versions.isNotEmpty())
        for ((major, minor) in versions) assertTrue("CameraX $major.$minor", major > 1 || minor >= 4)
    }

    /** Checks whichever release APKs have been built; nothing to check on a clean checkout. */
    @Test
    fun everyBuilt64BitLibraryLoadsOnSixteenKbPages() {
        val apks = File("build/outputs/apk").walkTopDown().filter { it.extension == "apk" && it.path.contains("release") }.toList()
        for (apk in apks) ZipFile(apk).use { zip ->
            for (e in zip.entries()) {
                if (!e.name.endsWith(".so") || !(e.name.contains("arm64-v8a") || e.name.contains("x86_64"))) continue
                val bytes = zip.getInputStream(e).readBytes()
                for (align in loadAlignments(bytes)) assertTrue("${apk.name} ${e.name} LOAD align $align", align >= 16384)
            }
        }
    }

    private fun loadAlignments(elf: ByteArray): List<Long> {
        val b = ByteBuffer.wrap(elf).order(ByteOrder.LITTLE_ENDIAN)
        if (elf.size < 64 || elf[4].toInt() != 2) return emptyList() // not ELF64
        val phoff = b.getLong(0x20).toInt()
        val size = b.getShort(0x36).toInt()
        val count = b.getShort(0x38).toInt()
        return (0 until count).mapNotNull { i ->
            val at = phoff + i * size
            if (b.getInt(at) == 1) b.getLong(at + 0x30) else null // PT_LOAD
        }
    }
}
