package br.app.prumo

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import mobile.Mobile
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

@RunWith(AndroidJUnit4::class)
class BridgeContractTest {
    @Test fun storesCentStringsAndReopensSQLite() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val file = File(context.cacheDir, "bridge-contract.sqlite")
        context.deleteDatabase(file.absolutePath)
        val bridge = Mobile.open(file.absolutePath)
        val versioned = """{"v":1,"data":{"id":"android-proof","kind":"expense","amount":"8590","account":"wallet","category":"food","due":"2026-12-23","settled":"2026-12-23"}}"""
        try {
            assertThrows(Exception::class.java) { bridge.create(versioned.replace("\"8590\"", "8590")) }
            assertThrows(Exception::class.java) { bridge.create(versioned.replace("\"v\":1", "\"v\":2")) }
            assertEquals(true, JSONObject(bridge.create(versioned)).getBoolean("data"))
            bridge.create(versioned)
        } finally {
            bridge.close()
        }
        val reopened = Mobile.open(file.absolutePath)
        try {
            val result = JSONObject(reopened.list("""{"v":1,"data":{}}"""))
            val rows = result.getJSONObject("data").getJSONArray("rows")
            assertEquals(1, result.getInt("v"))
            assertEquals(1, rows.length())
            assertEquals("8590", rows.getJSONObject(0).get("amount"))
        } finally {
            reopened.close()
            context.deleteDatabase(file.absolutePath)
        }
    }
}
