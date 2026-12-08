package com.nutritionscribe.app.data.update

import android.content.Context
import android.content.Intent
import com.nutritionscribe.app.ui.debuglog.DebugEvents
import com.nutritionscribe.shared.update.AppUpdates
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/**
 * The Play build's stand-in for the GitHub updater: Google Play updates this build, and
 * Play's rules forbid an app updating itself any other way or downloading an APK. So it
 * never looks, downloads or installs, and Settings hides its Updates section ([enabled]).
 * Same shape as the GitHub build's AppUpdater, so the shared screens compile against both.
 */
@Suppress("UNUSED_PARAMETER")
class AppUpdater(context: Context, events: DebugEvents) {
    val enabled: Boolean = false
    val currentVersion: String = runCatching {
        context.packageManager.getPackageInfo(context.packageName, 0).versionName
    }.getOrNull().orEmpty()
    val status: StateFlow<UpdateStatus> = MutableStateFlow(UpdateStatus.Idle)
    val confirm: StateFlow<Intent?> = MutableStateFlow(null)
    val auto: StateFlow<Boolean> = MutableStateFlow(false)
    val skipped: StateFlow<String?> = MutableStateFlow(null)
    val lastCheckAt: Long? = null

    fun setAuto(on: Boolean) = Unit
    fun later(release: AppUpdates.Release) = Unit
    fun checkIfDue() = Unit
    fun check(byHand: Boolean = true) = Unit
    fun update(release: AppUpdates.Release) = Unit
    fun onResume() = Unit
    fun permissionIntent(): Intent = Intent(android.provider.Settings.ACTION_SETTINGS)
    fun confirmShown() = Unit
}
