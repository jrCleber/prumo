package br.app.prumo

import android.content.Context
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import com.getcapacitor.JSObject

@Suppress("DEPRECATION")
internal fun installedPackage(context: Context, flags: Int = 0): PackageInfo =
    context.packageManager.getPackageInfo(context.packageName, flags)

@Suppress("DEPRECATION")
internal fun PackageInfo.versionCodeLong(): Long =
    if (Build.VERSION.SDK_INT >= 28) longVersionCode else versionCode.toLong()

internal fun versionStatus(context: Context, channel: String): JSObject {
    val installed = installedPackage(context)
    return JSObject()
        .put("versionName", installed.versionName)
        .put("versionCode", installed.versionCodeLong())
        .put("channel", channel)
}
