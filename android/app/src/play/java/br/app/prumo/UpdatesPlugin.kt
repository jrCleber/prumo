package br.app.prumo

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "PrumoUpdates")
class UpdatesPlugin : Plugin() {
    @PluginMethod fun status(call: PluginCall) = call.resolve(versionStatus(context, "play"))

    @PluginMethod fun open(call: PluginCall) {
        val uri = Uri.parse("https://play.google.com/store/apps/details")
            .buildUpon().appendQueryParameter("id", context.packageName).build()
        try {
            activity.startActivity(Intent(Intent.ACTION_VIEW, uri))
            call.resolve()
        } catch (_: ActivityNotFoundException) {
            call.reject("Não foi possível abrir a Google Play.")
        }
    }
}
