package br.app.prumo

import android.app.Activity
import android.app.KeyguardManager
import android.content.Intent
import android.net.Uri
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.activity.result.ActivityResult
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.URL
import java.security.KeyStore
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.net.ssl.HttpsURLConnection

@CapacitorPlugin(name = "PrumoDevice")
class DevicePlugin : Plugin() {
    private val worker = Executors.newSingleThreadExecutor()
    private val prefs get() = context.getSharedPreferences("prumo_device", 0)
    private val vaultAlias = "prumo-ai-session-v1"

    @PluginMethod fun appearance(call: PluginCall) {
        val dark = call.getBoolean("dark", false) == true
        activity.runOnUiThread {
            val window = activity.window
            val background = android.graphics.Color.parseColor(if (dark) "#0C1617" else "#F6F8F5")
            window.decorView.setBackgroundColor(background)
            (window.decorView.findViewById<android.view.View>(android.R.id.content))?.setBackgroundColor(background)
            val controller = androidx.core.view.WindowCompat.getInsetsController(window, window.decorView)
            controller.isAppearanceLightStatusBars = !dark
            controller.isAppearanceLightNavigationBars = !dark
            @Suppress("DEPRECATION")
            if (android.os.Build.VERSION.SDK_INT < 35) {
                window.statusBarColor = background
                window.navigationBarColor = background
            }
            if (android.os.Build.VERSION.SDK_INT >= 29) {
                window.isStatusBarContrastEnforced = false
                window.isNavigationBarContrastEnforced = false
            }
            call.resolve()
        }
    }

    @PluginMethod fun exportFile(call: PluginCall) {
        val name = call.getString("name") ?: return call.reject("Nome inválido.")
        val mime = call.getString("mime") ?: return call.reject("Formato inválido.")
        val text = call.getString("text") ?: return call.reject("Arquivo vazio.")
        if (mime !in listOf("application/json", "text/csv") || text.toByteArray().size > 8 * 1024 * 1024) {
            return call.reject("Arquivo inválido ou maior que 8 MB.")
        }
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType(mime).putExtra(Intent.EXTRA_TITLE, name)
        startActivityForResult(call, intent, "exported")
    }

    @ActivityCallback private fun exported(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            call.resolve(JSObject().put("saved", false))
            return
        }
        worker.execute {
            try {
                val text = call.getString("text") ?: error("Arquivo inválido")
                val output = context.contentResolver.openOutputStream(uri, "wt") ?: error("Arquivo indisponível")
                output.use { it.write(text.toByteArray(Charsets.UTF_8)) }
                call.resolve(JSObject().put("saved", true))
            } catch (_: Exception) { call.reject("Não foi possível salvar no destino escolhido.") }
        }
    }

    @PluginMethod fun importFile(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
        startActivityForResult(call, intent, "imported")
    }

    @ActivityCallback private fun imported(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            call.resolve(JSObject())
            return
        }
        worker.execute {
            try {
                val input = context.contentResolver.openInputStream(uri) ?: error("Arquivo indisponível")
                val text = input.use {
                    val output = ByteArrayOutputStream()
                    val buffer = ByteArray(8192)
                    while (true) {
                        val read = it.read(buffer)
                        if (read == -1) break
                        if (output.size() + read > 8 * 1024 * 1024) error("Arquivo excede 8 MB")
                        output.write(buffer, 0, read)
                    }
                    output.toString(Charsets.UTF_8.name())
                }
                call.resolve(JSObject().put("text", text))
            } catch (_: Exception) { call.reject("Não foi possível ler um backup de até 8 MB.") }
        }
    }

    @PluginMethod fun authenticate(call: PluginCall) {
        val manager = context.getSystemService(KeyguardManager::class.java)
        if (!manager.isDeviceSecure) return call.reject("Configure uma credencial de bloqueio no Android.")
        activity.runOnUiThread {
            val credential = BiometricManager.Authenticators.DEVICE_CREDENTIAL
            val biometric = BiometricManager.Authenticators.BIOMETRIC_STRONG
            if (android.os.Build.VERSION.SDK_INT < 30) {
                @Suppress("DEPRECATION")
                val intent = manager.createConfirmDeviceCredentialIntent("Desbloquear Prumo", "Confirme a credencial do dispositivo.")
                    ?: return@runOnUiThread call.reject("Credencial indisponível.")
                startActivityForResult(call, intent, "authenticated")
            } else {
                val prompt = BiometricPrompt(activity, ContextCompat.getMainExecutor(context), object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                        call.resolve(JSObject().put("verified", true))
                    }
                    override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                        call.reject("A autenticação foi interrompida.")
                    }
                })
                val info = BiometricPrompt.PromptInfo.Builder().setTitle("Desbloquear Prumo")
                    .setAllowedAuthenticators(credential or biometric).build()
                prompt.authenticate(info)
            }
        }
    }

    @ActivityCallback private fun authenticated(call: PluginCall?, result: ActivityResult) {
        if (result.resultCode == Activity.RESULT_OK) call?.resolve(JSObject().put("verified", true))
        else call?.reject("A autenticação foi interrompida.")
    }

    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(vaultAlias, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(KeyGenParameterSpec.Builder(vaultAlias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        return generator.generateKey()
    }

    private fun storeSession(origin: String, token: String) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val ciphertext = cipher.doFinal(token.toByteArray(Charsets.UTF_8))
        val encoded = Base64.encodeToString(cipher.iv + ciphertext, Base64.NO_WRAP)
        if (!prefs.edit().putString("origin", origin).putString("session", encoded).commit()) {
            error("Armazenamento local indisponível")
        }
    }

    private fun session(): Pair<String, String>? {
        val origin = prefs.getString("origin", null) ?: return null
        val encoded = prefs.getString("session", null) ?: return null
        val blob = Base64.decode(encoded, Base64.NO_WRAP)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, blob.copyOfRange(0, 12)))
        return origin to String(cipher.doFinal(blob.copyOfRange(12, blob.size)), Charsets.UTF_8)
    }

    private fun validateOrigin(value: String): String {
        val url = URL(value)
        require(url.protocol == "https" && url.host.isNotBlank() && url.userInfo == null &&
            url.query == null && url.ref == null && (url.path.isEmpty() || url.path == "/"))
        return url.toString().removeSuffix("/")
    }

    private fun request(origin: String, path: String, token: String?, body: JSONObject?): JSONObject {
        val connection = URL(validateOrigin(origin) + "/v1/" + path).openConnection() as HttpsURLConnection
        try {
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 10000
            connection.readTimeout = 30000
            connection.setRequestProperty("Accept", "application/json")
            if (token != null) connection.setRequestProperty("Authorization", "Bearer $token")
            if (body != null) {
                connection.requestMethod = "POST"
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val status = connection.responseCode
            val result = when (status) {
                401 -> "A sessão expirou ou é inválida. Faça o pareamento novamente."
                403 -> "O servidor recusou o acesso."
                429 -> "Limite de uso atingido. Tente mais tarde."
                424 -> "Falta uma credencial válida para o provedor selecionado."
                502, 503 -> "O provedor selecionado está indisponível."
                422 -> "A resposta da IA está fora do formato esperado. Nada foi salvo."
                in 200..299 -> null
                else -> "O serviço de IA não concluiu a operação."
            }
            if (result != null) throw ServiceFailure(result, status)
            return connection.inputStream.use {
                val bytes = it.readBounded(128 * 1024)
                JSONObject(String(bytes, Charsets.UTF_8))
            }
        } finally { connection.disconnect() }
    }

    private fun java.io.InputStream.readBounded(limit: Int): ByteArray {
        val output = ByteArrayOutputStream()
        val buffer = ByteArray(4096)
        while (true) {
            val length = read(buffer)
            if (length < 0) break
            require(output.size() + length <= limit)
            output.write(buffer, 0, length)
        }
        return output.toByteArray()
    }

    private class ServiceFailure(message: String, val status: Int) : Exception(message)
    @PluginMethod fun aiStatus(call: PluginCall) {
        call.resolve(JSObject().put("paired", prefs.contains("session")).put("origin", prefs.getString("origin", "")))
    }

    @PluginMethod fun aiPair(call: PluginCall) {
        worker.execute {
            try {
                val origin = validateOrigin(call.getString("origin")?.trim().orEmpty())
                val code = call.getString("code")?.trim().orEmpty()
                if (!Regex("^[A-Za-z0-9_-]{20,128}$").matches(code)) return@execute call.reject("Confira o código de pareamento.")
                if (prefs.contains("session")) return@execute call.reject("Revogue o acesso atual antes de parear outro serviço.")
                val result = request(origin, "pair", null, JSONObject().put("code", code))
                val token = result.getString("token")
                require(Regex("^[A-Za-z0-9_-]{32,128}$").matches(token))
                storeSession(origin, token)
                call.resolve(JSObject().put("paired", true).put("origin", origin))
            } catch (error: ServiceFailure) { call.reject(error.message) }
            catch (_: java.net.MalformedURLException) { call.reject("Informe o endereço HTTPS do serviço.") }
            catch (_: IllegalArgumentException) { call.reject("Informe um endereço HTTPS válido.") }
            catch (_: Exception) { call.reject("Falha de rede ou armazenamento durante o pareamento.") }
        }
    }
    @PluginMethod fun aiRequest(call: PluginCall) {
        val action = call.getString("action")
        if (action !in listOf("models", "intent", "test", "revoke")) return call.reject("Operação de IA inválida.")
        worker.execute {
            try {
                val (origin, token) = session() ?: return@execute call.reject("Faça o pareamento antes de usar a IA.")
                val body = if (action == "models") null else JSONObject(call.getString("body") ?: "{}")
                val answer = request(origin, action!!, token, body)
                if (action == "revoke") prefs.edit().remove("origin").remove("session").apply()
                call.resolve(JSObject().put("json", answer.toString()))
            } catch (error: ServiceFailure) {
                if (action == "revoke" && error.status == 401) {
                    prefs.edit().remove("origin").remove("session").apply()
                    call.resolve(JSObject().put("json", "{}"))
                } else call.reject(error.message)
            } catch (_: Exception) { call.reject("Não foi possível acessar o serviço. Confira a conexão.") }
        }
    }
}
