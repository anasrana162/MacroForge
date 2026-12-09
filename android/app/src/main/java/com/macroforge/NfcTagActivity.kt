package com.macroforge

import android.app.Activity
import android.nfc.NdefMessage
import android.nfc.NfcAdapter
import android.nfc.Tag
import android.os.Build
import android.os.Bundle
import com.macroforge.engine.MacroEngine
import com.macroforge.services.MacroForegroundService

/**
 * Transparent trampoline activity triggered when an NFC tag is tapped against the phone.
 * Extracts Tag UID and NDEF text payload, logs it, and dispatches trigger.nfc_tag.
 */
class NfcTagActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val tag: Tag? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent?.getParcelableExtra(NfcAdapter.EXTRA_TAG, Tag::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent?.getParcelableExtra(NfcAdapter.EXTRA_TAG)
        }
        val tagId = tag?.id?.joinToString("") { "%02X".format(it) } ?: ""

        var nfcText = ""
        val rawMsgs = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent?.getParcelableArrayExtra(NfcAdapter.EXTRA_NDEF_MESSAGES, NdefMessage::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent?.getParcelableArrayExtra(NfcAdapter.EXTRA_NDEF_MESSAGES)
        }
        if (rawMsgs != null && rawMsgs.isNotEmpty()) {
            val msg = rawMsgs[0] as? NdefMessage
            val payload = msg?.records?.firstOrNull()?.payload
            if (payload != null && payload.size > 3) {
                val langLen = payload[0].toInt() and 0x3F
                if (payload.size > 1 + langLen) {
                    nfcText = String(payload, 1 + langLen, payload.size - 1 - langLen, Charsets.UTF_8)
                }
            }
        }

        if (!MacroForegroundService.isRunning) {
            runCatching { MacroForegroundService.start(applicationContext) }
        }

        MacroEngine.logSystem(
            applicationContext,
            "NFC tag scanned: id=$tagId${if (nfcText.isNotEmpty()) " text='$nfcText'" else ""}"
        )

        MacroEngine.dispatchTrigger(
            applicationContext,
            "trigger.nfc_tag",
            extras = mapOf("nfc_id" to tagId, "nfc_text" to nfcText)
        ) { node ->
            val filterId = node.getString("tagId", "").trim()
            val filterText = node.getString("tagText", "").trim()
            val idOk = filterId.isEmpty() || filterId.equals(tagId, ignoreCase = true)
            val txtOk = filterText.isEmpty() || nfcText.contains(filterText, ignoreCase = true)
            idOk && txtOk
        }

        finish()
    }
}
