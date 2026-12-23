package br.app.prumo

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import mobile.Bridge
import mobile.Mobile
import java.util.concurrent.Executors

@CapacitorPlugin(name = "Prumo")
class PrumoPlugin : Plugin() {
    private companion object {
        val worker = Executors.newSingleThreadExecutor()
        var database: Bridge? = null
    }

    private fun run(call: PluginCall, operation: (Bridge, String) -> String) {
        val payload = call.getString("payload")
        if (payload == null || payload.length > 16 * 1024 * 1024) {
            call.reject("Solicitação inválida.")
            return
        }
        worker.execute {
            try {
                val auth = projectAuth(context)
                val user = auth?.currentUser ?: run {
                    call.reject("Entre na sua conta para acessar o orçamento.", "AUTH_REQUIRED")
                    return@execute
                }
                val core = database ?: Mobile.open(context.filesDir.resolve("prumo.sqlite").absolutePath)
                    .also { database = it }
                val result = operation(core, payload)
                if (auth.currentUser?.uid != user.uid) {
                    call.reject("A sessão foi encerrada.", "AUTH_REQUIRED")
                    return@execute
                }
                call.resolve(JSObject().put("json", result))
            } catch (error: Exception) {
                val details = error.message.orEmpty()
                val message = if (details.endsWith(".") && details.length < 160 && !details.contains('/')) {
                    details
                } else {
                    "Não foi possível concluir a operação local."
                }
                call.reject(message)
            }
        }
    }

    @PluginMethod fun summary(call: PluginCall) = run(call, Bridge::summary)
    @PluginMethod fun list(call: PluginCall) = run(call, Bridge::list)
    @PluginMethod fun create(call: PluginCall) = run(call, Bridge::create)
    @PluginMethod fun edit(call: PluginCall) = run(call, Bridge::edit)
    @PluginMethod fun delete(call: PluginCall) = run(call, Bridge::delete)
    @PluginMethod fun saveAccount(call: PluginCall) = run(call, Bridge::saveAccount)
    @PluginMethod fun saveCategory(call: PluginCall) = run(call, Bridge::saveCategory)
    @PluginMethod fun reclassify(call: PluginCall) = run(call, Bridge::reclassify)
    @PluginMethod fun saveBudget(call: PluginCall) = run(call, Bridge::saveBudget)
    @PluginMethod fun copyBudget(call: PluginCall) = run(call, Bridge::copyBudget)

    @PluginMethod fun analysis(call: PluginCall) = run(call, Bridge::analysis)
    @PluginMethod fun backup(call: PluginCall) = run(call, Bridge::backup)
    @PluginMethod fun csv(call: PluginCall) = run(call, Bridge::csv)
    @PluginMethod fun preview(call: PluginCall) = run(call, Bridge::preview)
    @PluginMethod fun restore(call: PluginCall) = run(call, Bridge::restore)

    override fun shouldOverrideLoad(url: android.net.Uri): Boolean {
        if (url.scheme == "https" && url.host == "localhost" && url.port == -1 && url.userInfo == null) {
            return false
        }
        if (url.scheme == "https" || url.scheme == "http") {
            val intent = android.content.Intent(android.content.Intent.ACTION_VIEW, url)
            intent.addCategory(android.content.Intent.CATEGORY_BROWSABLE)
            runCatching { activity.startActivity(intent) }
        }
        return true
    }
}
