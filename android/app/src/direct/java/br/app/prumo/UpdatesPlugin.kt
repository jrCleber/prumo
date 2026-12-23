package br.app.prumo

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.util.concurrent.Executors

@CapacitorPlugin(name = "PrumoUpdates", permissions = [
    Permission(alias = "updates", strings = [Manifest.permission.POST_NOTIFICATIONS])
])
class UpdatesPlugin : Plugin() {
    private val executor = Executors.newSingleThreadExecutor()

    override fun handleOnDestroy() {
        executor.shutdownNow()
        super.handleOnDestroy()
    }

    private fun status(): JSObject = versionStatus(context, if (GitHubUpdates.configured()) "direct" else "disabled")
        .put("available", GitHubUpdates.update(context)?.json())
        .put("notifications", GitHubUpdates.enabled(context) && GitHubUpdates.permissionGranted(context))

    @PluginMethod fun status(call: PluginCall) {
        ReleaseUpdateJob.configure(context)
        call.resolve(status())
    }

    @PluginMethod fun check(call: PluginCall) {
        executor.execute {
            val force = call.getBoolean("force", false) == true
            val result = runCatching { GitHubUpdates.refresh(context, force) }
            if (result.isFailure && force) call.reject("Não foi possível consultar as versões do Prumo. Tente novamente.")
            else call.resolve(status())
        }
    }

    @PluginMethod fun open(call: PluginCall) {
        val update = GitHubUpdates.update(context) ?: return call.reject("Consulte as atualizações novamente.")
        try {
            activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(update.url)))
            call.resolve()
        } catch (_: ActivityNotFoundException) {
            call.reject("Não foi possível abrir o navegador.")
        }
    }

    @PluginMethod fun notifications(call: PluginCall) {
        if (!GitHubUpdates.configured()) return call.reject("Este app não tem um repositório de atualizações configurado.")
        if (call.getBoolean("enabled") != true) {
            GitHubUpdates.enable(context, false)
            ReleaseUpdateJob.configure(context)
            return call.resolve(status())
        }
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("updates") != PermissionState.GRANTED) {
            requestPermissionForAlias("updates", call, "notificationPermission")
        } else {
            notificationPermission(call)
        }
    }

    @PermissionCallback private fun notificationPermission(call: PluginCall) {
        if (!GitHubUpdates.permissionGranted(context)) {
            return call.reject("Permita as notificações do Prumo nas configurações do Android.")
        }
        GitHubUpdates.enable(context, true)
        ReleaseUpdateJob.configure(context)
        check(call)
    }
}
