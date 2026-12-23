package br.app.prumo

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.URI
import java.security.MessageDigest
import java.util.concurrent.TimeUnit
import javax.net.ssl.HttpsURLConnection

internal data class GitHubUpdate(val version: String, val code: Long, val url: String) {
    fun json() = JSONObject().put("versionName", version).put("versionCode", code).put("url", url)
}

internal object GitHubUpdates {
    private val repository = BuildConfig.RELEASE_REPOSITORY
    private const val notificationChannel = "prumo_updates"
    private const val notificationID = 4021
    private val cooldown = TimeUnit.MINUTES.toMillis(20)
    private val cacheDuration = TimeUnit.DAYS.toMillis(1)
    private val releaseTag = Regex("v[0-9]+\\.[0-9]+\\.[0-9]+")
    private val hexDigest = Regex("[a-fA-F0-9]{64}")
    private val githubHosts = setOf("api.github.com", "github.com", "release-assets.githubusercontent.com",
        "objects.githubusercontent.com", "github-releases.githubusercontent.com")

    fun configured() = repository.isNotEmpty()
    private fun prefs(context: Context) = context.getSharedPreferences("prumo_updates", Context.MODE_PRIVATE)
    fun enabled(context: Context) = prefs(context).getBoolean("notifications", false)
    fun enable(context: Context, value: Boolean) {
        prefs(context).edit().putBoolean("notifications", value).apply()
        if (!value) notificationManager(context).cancel(notificationID)
    }

    fun update(context: Context): GitHubUpdate? {
        val prefs = prefs(context)
        if (System.currentTimeMillis() - prefs.getLong("checked", 0) !in 0..cacheDuration) return null
        val raw = prefs.getString("update", null) ?: return null
        val cached = JSONObject(raw)
        val code = cached.getLong("versionCode")
        if (code <= installedPackage(context).versionCodeLong()) return null
        return GitHubUpdate(cached.getString("versionName"), code, cached.getString("url"))
    }

    @Synchronized fun refresh(context: Context, force: Boolean = false) {
        if (!configured()) return
        val prefs = prefs(context)
        val now = System.currentTimeMillis()
        if (!force && now - prefs.getLong("attempted", 0) in 0 until cooldown) {
            notify(context, update(context))
            return
        }
        prefs.edit().putLong("attempted", now).apply()
        val newest = latest(context)
        prefs.edit().putLong("checked", now).putString("update", newest?.json()?.toString()).apply()
        if (newest == null) notificationManager(context).cancel(notificationID)
        else notify(context, newest)
    }

    private fun latest(context: Context): GitHubUpdate? {
        val release = fetch(URI("https://api.github.com/repos/$repository/releases/latest"), 256 * 1024) ?: return null
        val tag = release.optString("tag_name")
        if (!releaseTag.matches(tag) || release.optBoolean("draft") || release.optBoolean("prerelease")) return null
        val version = tag.drop(1)
        val assetBase = "https://github.com/$repository/releases/download/$tag/"
        val assets = release.optJSONArray("assets") ?: return null
        val apkName = "prumo-$version.apk"
        var apk: JSONObject? = null
        var manifestUrl: String? = null
        for (index in 0 until assets.length()) {
            val asset = assets.optJSONObject(index) ?: continue
            val name = asset.optString("name")
            val url = asset.optString("browser_download_url")
            if (asset.optString("state") != "uploaded" || asset.optLong("size") < 1 || !url.equals(assetBase + name, true)) continue
            when (name) {
                apkName -> apk = asset
                "prumo-release.json" -> manifestUrl = assetBase + name
            }
        }
        val apkAsset = apk ?: return null
        val manifest = fetch(URI(manifestUrl ?: return null), 4096) ?: return null
        val digest = if (apkAsset.isNull("digest")) "" else apkAsset.optString("digest")
        return compatibleUpdate(context.packageName, installedPackage(context).versionCodeLong(),
            signer(context), version, manifest, digest, assetBase + apkName)
    }

    internal fun compatibleUpdate(packageName: String, installedCode: Long, certificate: String, version: String,
                                  manifest: JSONObject, digest: String, url: String): GitHubUpdate? {
        val nextCode = manifest.optLong("versionCode")
        val apkDigest = manifest.optString("apkSha256")
        if (manifest.optString("packageName") != packageName || manifest.optString("versionName") != version ||
            manifest.optString("apk") != "prumo-$version.apk" || nextCode <= installedCode || nextCode > 2100000000 ||
            certificate.isEmpty() || !certificate.equals(manifest.optString("certificateSha256"), true) ||
            !hexDigest.matches(apkDigest) || (digest.isNotEmpty() && !digest.equals("sha256:$apkDigest", true))) return null
        return GitHubUpdate(version, nextCode, url)
    }

    @Suppress("DEPRECATION") private fun signer(context: Context): String {
        val signatures = if (Build.VERSION.SDK_INT >= 28)
            installedPackage(context, PackageManager.GET_SIGNING_CERTIFICATES).signingInfo?.apkContentsSigners
        else installedPackage(context, PackageManager.GET_SIGNATURES).signatures
        val signature = signatures?.singleOrNull() ?: return ""
        return MessageDigest.getInstance("SHA-256").digest(signature.toByteArray())
            .joinToString("") { "%02x".format(it) }
    }

    private fun fetch(target: URI, limit: Int): JSONObject? {
        var uri = target
        repeat(4) {
            if (uri.scheme != "https" || uri.host !in githubHosts || uri.userInfo != null || uri.port != -1) {
                throw IOException("Endereço de atualização inválido.")
            }
            val connection = uri.toURL().openConnection() as HttpsURLConnection
            try {
                connection.instanceFollowRedirects = false
                connection.connectTimeout = 8000
                connection.readTimeout = 8000
                connection.setRequestProperty("User-Agent", "Prumo-Android")
                if (uri.host == "api.github.com") connection.setRequestProperty("Accept", "application/vnd.github+json")
                when (val status = connection.responseCode) {
                    301, 302, 303, 307, 308 -> {
                        val redirect = connection.getHeaderField("Location") ?: throw IOException("Redirecionamento vazio.")
                        uri = uri.resolve(redirect)
                    }
                    404 -> return null
                    200 -> return connection.inputStream.use { input ->
                        val buffer = ByteArray(4096)
                        val output = ByteArrayOutputStream()
                        while (true) {
                            val read = input.read(buffer)
                            if (read < 0) break
                            if (output.size() + read > limit) throw IOException("Resposta de atualização muito grande.")
                            output.write(buffer, 0, read)
                        }
                        JSONObject(String(output.toByteArray(), Charsets.UTF_8))
                    }
                    else -> throw IOException("GitHub retornou HTTP $status.")
                }
            } finally { connection.disconnect() }
        }
        throw IOException("Muitos redirecionamentos ao consultar a atualização.")
    }

    private fun notificationManager(context: Context) = context.getSystemService(NotificationManager::class.java)
    fun permissionGranted(context: Context) =
        (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED) && NotificationManagerCompat.from(context).areNotificationsEnabled()

    private fun notify(context: Context, update: GitHubUpdate?) {
        if (update == null || !enabled(context) || !permissionGranted(context) || Thread.currentThread().isInterrupted) return
        val prefs = prefs(context)
        if (prefs.getLong("notified", 0) >= update.code) return
        val manager = notificationManager(context)
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(NotificationChannel(notificationChannel, "Atualizações do Prumo", NotificationManager.IMPORTANCE_DEFAULT))
            if (manager.getNotificationChannel(notificationChannel)?.importance == NotificationManager.IMPORTANCE_NONE) return
        }
        val launch = Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val action = PendingIntent.getActivity(context, 0, launch, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val notification = NotificationCompat.Builder(context, notificationChannel)
            .setSmallIcon(R.drawable.prumo_monochrome).setContentTitle("Prumo ${update.version} disponível")
            .setContentText("Abra o Prumo para baixar a atualização.").setContentIntent(action).setAutoCancel(true).build()
        manager.notify(notificationID, notification)
        prefs.edit().putLong("notified", update.code).apply()
    }
}
