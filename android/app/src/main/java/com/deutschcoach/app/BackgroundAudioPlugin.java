package com.deutschcoach.app;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "BackgroundAudio",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class BackgroundAudioPlugin extends Plugin {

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
