package br.app.prumo

import android.content.Context
import android.os.CancellationSignal
import androidx.core.content.ContextCompat
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.FirebaseTooManyRequestsException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import org.json.JSONObject

internal fun projectAuth(context: Context): FirebaseAuth? =
    FirebaseApp.getApps(context).firstOrNull { it.name == FirebaseApp.DEFAULT_APP_NAME }?.let(FirebaseAuth::getInstance)

@CapacitorPlugin(name = "PrumoAuth")
class AuthPlugin : Plugin() {
    private var googleRequest: CancellationSignal? = null
    private val auth get() = projectAuth(context)
    private val sessionListener = FirebaseAuth.AuthStateListener { firebase ->
        notifyListeners("sessionChanged", state(firebase))
    }

    override fun load() {
        super.load()
        auth?.addAuthStateListener(sessionListener)
    }
    private val googleClientId: String?
        get() {
            val id = context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
            return if (id != 0) context.getString(id).takeIf { it.isNotBlank() } else null
        }

    private fun state(firebase: FirebaseAuth?): JSObject {
        val user = firebase?.currentUser
        return JSObject()
            .put("configured", firebase != null)
            .put("googleAvailable", firebase != null && googleClientId != null)
            .put("user", user?.let(::profile) ?: JSONObject.NULL)
    }

    private fun profile(user: FirebaseUser): JSObject = JSObject()
        .put("email", user.email.orEmpty())
        .put("name", user.displayName.orEmpty())
        .put("provider", if (user.providerData.any { it.providerId == GoogleAuthProvider.PROVIDER_ID }) "google" else "password")

    private fun requireAuth(call: PluginCall): FirebaseAuth? = auth?.apply { setLanguageCode("pt-BR") }
        ?: run {
            call.reject("O login com Firebase não está configurado nesta versão.", "AUTH_UNCONFIGURED")
            null
        }

    private fun rejectAuth(call: PluginCall, error: Exception?, forLogin: Boolean = false) {
        val code = (error as? FirebaseAuthException)?.errorCode ?: "AUTH_ERROR"
        val message = when {
            error is FirebaseNetworkException -> "Confira a internet e tente novamente."
            error is FirebaseTooManyRequestsException -> "Muitas tentativas. Aguarde e tente novamente."
            code == "ERROR_INVALID_EMAIL" -> "Confira o endereço de e-mail."
            code == "ERROR_WEAK_PASSWORD" || code == "ERROR_PASSWORD_DOES_NOT_MEET_REQUIREMENTS" ->
                "A senha não atende aos requisitos da conta. Use uma senha mais forte."
            code == "ERROR_OPERATION_NOT_ALLOWED" -> "Este método de login está desativado no Firebase."
            code == "ERROR_ACCOUNT_EXISTS_WITH_DIFFERENT_CREDENTIAL" ->
                "Já existe uma conta com outro método. Entre usando o método original."
            forLogin -> "Não foi possível entrar. Confira o e-mail e a senha."
            code == "ERROR_EMAIL_ALREADY_IN_USE" -> "Tente entrar com este e-mail ou redefinir a senha."
            else -> "Não foi possível concluir. Tente novamente."
        }
        call.reject(message, code)
    }

    @PluginMethod fun status(call: PluginCall) = call.resolve(state(auth))

    @PluginMethod fun signInEmail(call: PluginCall) = emailAuth(call, create = false)

    @PluginMethod fun createAccount(call: PluginCall) = emailAuth(call, create = true)

    private fun emailAuth(call: PluginCall, create: Boolean) {
        val firebase = requireAuth(call) ?: return
        val email = call.getString("email")?.trim().orEmpty()
        val password = call.getString("password").orEmpty()
        if (!android.util.Patterns.EMAIL_ADDRESS.matcher(email).matches() || email.length > 254 ||
            password.isEmpty() || password.length > 4096 || (create && password.length < 6)) {
            call.reject("Confira o endereço de e-mail e a senha.", "AUTH_INVALID_INPUT")
            return
        }
        val result = if (create) firebase.createUserWithEmailAndPassword(email, password)
            else firebase.signInWithEmailAndPassword(email, password)
        result.addOnCompleteListener { task ->
            if (task.isSuccessful) call.resolve(state(firebase))
            else rejectAuth(call, task.exception, forLogin = !create)
        }
    }

    @PluginMethod fun resetPassword(call: PluginCall) {
        val firebase = requireAuth(call) ?: return
        val email = call.getString("email")?.trim().orEmpty()
        if (!android.util.Patterns.EMAIL_ADDRESS.matcher(email).matches() || email.length > 254) {
            call.reject("Informe um endereço de e-mail válido.", "AUTH_INVALID_INPUT")
            return
        }
        firebase.sendPasswordResetEmail(email).addOnCompleteListener { task ->
            val missing = (task.exception as? FirebaseAuthException)?.errorCode == "ERROR_USER_NOT_FOUND"
            if (task.isSuccessful || missing) call.resolve()
            else rejectAuth(call, task.exception)
        }
    }

    @PluginMethod fun signInGoogle(call: PluginCall) {
        val firebase = requireAuth(call) ?: return
        val clientId = googleClientId ?: return call.reject("O login com Google ainda não está configurado.", "GOOGLE_UNCONFIGURED")
        activity.runOnUiThread {
            if (googleRequest != null) {
                call.reject("Já há uma seleção de conta em andamento.", "AUTH_BUSY")
                return@runOnUiThread
            }
            val manager = CredentialManager.create(context)
            val cancellation = CancellationSignal()
            googleRequest = cancellation
            val request = GetCredentialRequest.Builder()
                .addCredentialOption(GetSignInWithGoogleOption.Builder(clientId).build())
                .build()
            manager.getCredentialAsync(activity, request, cancellation, ContextCompat.getMainExecutor(context),
                object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
                    override fun onResult(result: GetCredentialResponse) {
                        googleRequest = null
                        val credential = result.credential as? CustomCredential
                        if (credential?.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                            call.reject("A conta Google retornou uma credencial inválida.", "GOOGLE_CREDENTIAL")
                            return
                        }
                        val idToken = try {
                            GoogleIdTokenCredential.createFrom(credential.data).idToken
                        } catch (_: GoogleIdTokenParsingException) {
                            call.reject("Não foi possível ler a credencial Google.", "GOOGLE_CREDENTIAL")
                            return
                        }
                        firebase.signInWithCredential(GoogleAuthProvider.getCredential(idToken, null))
                            .addOnCompleteListener { task ->
                                if (task.isSuccessful) call.resolve(state(firebase))
                                else rejectAuth(call, task.exception)
                            }
                    }

                    override fun onError(error: GetCredentialException) {
                        googleRequest = null
                        when (error) {
                            is GetCredentialCancellationException -> call.reject("Seleção de conta cancelada.", "GOOGLE_CANCELLED")
                            is NoCredentialException -> call.reject("Adicione uma conta Google ao aparelho ou entre por e-mail.", "GOOGLE_NO_ACCOUNT")
                            else -> call.reject("O login com Google está indisponível. Confira o Google Play Services e tente novamente.", "GOOGLE_UNAVAILABLE")
                        }
                    }
                })
        }
    }

    @PluginMethod fun signOut(call: PluginCall) {
        val firebase = requireAuth(call) ?: return
        firebase.signOut()
        CredentialManager.create(context).clearCredentialStateAsync(
            ClearCredentialStateRequest(), null, ContextCompat.getMainExecutor(context),
            object : CredentialManagerCallback<Void?, ClearCredentialException> {
                override fun onResult(result: Void?) = call.resolve(state(firebase))
                override fun onError(error: ClearCredentialException) = call.resolve(state(firebase))
            }
        )
    }

    override fun handleOnDestroy() {
        auth?.removeAuthStateListener(sessionListener)
        googleRequest?.cancel()
        googleRequest = null
        super.handleOnDestroy()
    }
}
