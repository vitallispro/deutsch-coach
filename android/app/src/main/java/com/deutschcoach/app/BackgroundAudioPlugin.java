package com.deutschcoach.app;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.speech.tts.TextToSpeech;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.Locale;

@CapacitorPlugin(
    name = "BackgroundAudio",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class BackgroundAudioPlugin extends Plugin {
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private String pendingText = null;
    private String pendingLang = "de-DE";
    private float pendingRate = 0.92f;

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "").trim();
        String lang = call.getString("lang", "de-DE");
        Double rateVal = call.getDouble("rate", 0.92);
        float rate = rateVal != null ? rateVal.floatValue() : 0.92f;

        if (text.isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("spoken", false);
            call.resolve(ret);
            return;
        }

        if (tts != null && ttsReady) {
            speakInternal(text, lang, rate);
            JSObject ret = new JSObject();
            ret.put("spoken", true);
            call.resolve(ret);
            return;
        }

        pendingText = text;
        pendingLang = lang;
        pendingRate = rate;

        if (tts == null) {
            tts = new TextToSpeech(getContext().getApplicationContext(), status -> {
                if (status == TextToSpeech.SUCCESS) {
                    ttsReady = true;
                    if (pendingText != null) {
                        String toSpeak = pendingText;
                        String toLang = pendingLang;
                        float toRate = pendingRate;
                        pendingText = null;
                        speakInternal(toSpeak, toLang, toRate);
                    }
                }
            });
        }

        JSObject ret = new JSObject();
        ret.put("spoken", true);
        call.resolve(ret);
    }

    private void speakInternal(String text, String lang, float rate) {
        if (tts == null) return;
        Locale locale = Locale.GERMANY;
        if (lang != null && !lang.isEmpty()) {
            locale = Locale.forLanguageTag(lang);
        }
        int langResult = tts.setLanguage(locale);
        if (langResult == TextToSpeech.LANG_MISSING_DATA || langResult == TextToSpeech.LANG_NOT_SUPPORTED) {
            tts.setLanguage(Locale.GERMAN);
        }
        tts.setSpeechRate(Math.max(0.5f, Math.min(1.5f, rate)));
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "dc_tts_" + System.currentTimeMillis());
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
            ttsReady = false;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void ensureMicPermission(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("microphone", call, "micPermissionCallback");
    }

    @PermissionCallback
    private void micPermissionCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", getPermissionState("microphone") == PermissionState.GRANTED);
        call.resolve(ret);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "startAfterPermission");
            return;
        }
        launchService(call);
    }

    @PermissionCallback
    private void startAfterPermission(PluginCall call) {
        launchService(call);
    }

    private void launchService(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notifyCallback");
            return;
        }
        startForegroundInternal(call);
    }

    @PermissionCallback
    private void notifyCallback(PluginCall call) {
        startForegroundInternal(call);
    }

    private void startForegroundInternal(PluginCall call) {
        try {
            String title = call.getString("title", "Deutsch Coach — Live");
            String text = call.getString("text", "Голосовий звʼязок активний. Екран можна вимкнути.");
            Intent intent = new Intent(getContext(), VoiceSessionService.class);
            intent.putExtra(VoiceSessionService.EXTRA_TITLE, title);
            intent.putExtra(VoiceSessionService.EXTRA_TEXT, text);
            ContextCompat.startForegroundService(getContext(), intent);
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Не вдалося запустити фоновий сервіс: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            Intent intent = new Intent(getContext(), VoiceSessionService.class);
            getContext().stopService(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Не вдалося зупинити фоновий сервіс: " + e.getMessage(), e);
        }
    }
}
