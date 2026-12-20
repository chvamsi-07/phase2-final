package com.campussync.app.plugins

import android.speech.tts.TextToSpeech
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.util.Locale

/**
 * Native Android TextToSpeech plugin supporting English (en-IN), Telugu (te-IN), and Hindi (hi-IN).
 * Never silently falls back to English when a Telugu or Hindi voice pack is missing.
 */
@CapacitorPlugin(name = "CampusSyncTTS")
class CampusSyncTTSPlugin : Plugin(), TextToSpeech.OnInitListener {

    private var tts: TextToSpeech? = null
    private var ready = false

    override fun load() {
        tts = TextToSpeech(context, this)
    }

    override fun onInit(status: Int) {
        ready = status == TextToSpeech.SUCCESS
    }

    @PluginMethod
    fun isLanguageAvailable(call: PluginCall) {
        val langTag = call.getString("language") ?: "en-IN"
        val locale = Locale.forLanguageTag(langTag)
        val availability = tts?.isLanguageAvailable(locale) ?: TextToSpeech.LANG_MISSING_DATA
        val available = availability >= TextToSpeech.LANG_AVAILABLE
        call.resolve(
            JSObject()
                .put("available", available)
                .put("language", langTag)
                .put("code", availability)
        )
    }

    @PluginMethod
    fun speak(call: PluginCall) {
        if (!ready || tts == null) {
            call.reject("TTS_ENGINE_NOT_READY")
            return
        }
        val text = call.getString("text")?.trim().orEmpty()
        if (text.isBlank()) {
            call.resolve(JSObject().put("spoken", false))
            return
        }
        val langTag = call.getString("language") ?: "en-IN"
        val locale = Locale.forLanguageTag(langTag)
        val availability = tts!!.isLanguageAvailable(locale)
        if (availability < TextToSpeech.LANG_AVAILABLE) {
            call.resolve(
                JSObject()
                    .put("spoken", false)
                    .put("reason", "MISSING_VOICE_DATA")
                    .put("language", langTag)
            )
            return
        }
        tts!!.language = locale
        tts!!.setSpeechRate(call.getFloat("rate", 1.0f) ?: 1.0f)
        tts!!.speak(text, TextToSpeech.QUEUE_FLUSH, null, "campus_sync_${System.currentTimeMillis()}")
        call.resolve(JSObject().put("spoken", true).put("language", langTag))
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        tts?.stop()
        call.resolve(JSObject().put("stopped", true))
    }

    override fun handleOnDestroy() {
        tts?.stop()
        tts?.shutdown()
        tts = null
        super.handleOnDestroy()
    }
}
