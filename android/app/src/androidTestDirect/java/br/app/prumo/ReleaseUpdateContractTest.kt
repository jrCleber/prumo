package br.app.prumo

import androidx.test.ext.junit.runners.AndroidJUnit4
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ReleaseUpdateContractTest {
    private val certificate = "a".repeat(64)
    private val checksum = "b".repeat(64)
    private val tagVersion = "0.3.1"
    private val url = "https://github.com/jrCleber/prumo/releases/download/v0.3.1/prumo-0.3.1.apk"

    @Test fun offersOnlyANewerCompatibleAPK() {
        val manifest = JSONObject().put("packageName", "br.app.prumo").put("versionCode", 5)
            .put("versionName", tagVersion).put("apk", "prumo-0.3.1.apk")
            .put("apkSha256", checksum).put("certificateSha256", certificate)

        assertEquals(url, GitHubUpdates.compatibleUpdate("br.app.prumo", 4, certificate,
            tagVersion, manifest, "sha256:$checksum", url)?.url)
        assertNull(GitHubUpdates.compatibleUpdate("br.app.prumo", 5, certificate,
            tagVersion, manifest, "sha256:$checksum", url))
        assertNull(GitHubUpdates.compatibleUpdate("br.app.fork", 4, certificate,
            tagVersion, manifest, "sha256:$checksum", url))
        assertNull(GitHubUpdates.compatibleUpdate("br.app.prumo", 4, "c".repeat(64),
            tagVersion, manifest, "sha256:$checksum", url))
        assertNull(GitHubUpdates.compatibleUpdate("br.app.prumo", 4, certificate,
            "0.3.2", manifest, "sha256:$checksum", url))
        assertNull(GitHubUpdates.compatibleUpdate("br.app.prumo", 4, certificate,
            tagVersion, manifest, "sha256:${"d".repeat(64)}", url))
    }
}
