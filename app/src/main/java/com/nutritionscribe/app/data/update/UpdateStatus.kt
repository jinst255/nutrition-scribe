package com.nutritionscribe.app.data.update

import com.nutritionscribe.shared.update.AppUpdates

/**
 * Where an update from GitHub stands. Shared by both builds: the GitHub build's
 * AppUpdater moves through these; the Play build's stays [Idle], since Play updates it.
 */
sealed class UpdateStatus {
    data object Idle : UpdateStatus()
    data object Checking : UpdateStatus()
    data class UpToDate(val checkedAt: Long) : UpdateStatus()
    data class Available(val release: AppUpdates.Release) : UpdateStatus()
    data class Downloading(val release: AppUpdates.Release, val bytes: Long) : UpdateStatus()
    /** Android needs "Install unknown apps" turned on for this app once. */
    data class NeedsPermission(val release: AppUpdates.Release) : UpdateStatus()
    data class Installing(val release: AppUpdates.Release) : UpdateStatus()
    data class Failed(val message: String, val release: AppUpdates.Release?) : UpdateStatus()
}
