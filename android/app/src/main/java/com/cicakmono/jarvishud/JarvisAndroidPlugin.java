package com.cicakmono.jarvishud;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.provider.AlarmClock;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;

import java.util.ArrayList;

@CapacitorPlugin(name = "JarvisAndroid")
public class JarvisAndroidPlugin extends Plugin {

    @PluginMethod
    public void setAlarm(PluginCall call) {
        int hour = Math.max(0, Math.min(23, call.getInt("hour", 7)));
        int minutes = Math.max(0, Math.min(59, call.getInt("minutes", 0)));
        String message = call.getString("message", "Alarm J.A.R.V.I.S.");
        boolean skipUi = Boolean.TRUE.equals(call.getBoolean("skipUi", false));

        Intent intent = new Intent(AlarmClock.ACTION_SET_ALARM);
        intent.putExtra(AlarmClock.EXTRA_HOUR, hour);
        intent.putExtra(AlarmClock.EXTRA_MINUTES, minutes);
        intent.putExtra(AlarmClock.EXTRA_MESSAGE, message);
        intent.putExtra(AlarmClock.EXTRA_SKIP_UI, skipUi);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        JSArray daysArr = call.getArray("days");
        if (daysArr != null && daysArr.length() > 0) {
            ArrayList<Integer> days = new ArrayList<>();
            for (int i = 0; i < daysArr.length(); i++) {
                try {
                    days.add(daysArr.getInt(i));
                } catch (JSONException ignored) {
                }
            }
            if (!days.isEmpty()) {
                intent.putIntegerArrayListExtra(AlarmClock.EXTRA_DAYS, days);
            }
        }

        try {
            getActivity().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("hour", hour);
            ret.put("minutes", minutes);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Tidak dapat membuka aplikasi Jam/Alarm Android: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setSystemTimer(PluginCall call) {
        int seconds = Math.max(5, call.getInt("seconds", 60));
        String message = call.getString("message", "Timer J.A.R.V.I.S.");
        boolean skipUi = Boolean.TRUE.equals(call.getBoolean("skipUi", false));

        Intent intent = new Intent(AlarmClock.ACTION_SET_TIMER);
        intent.putExtra(AlarmClock.EXTRA_LENGTH, seconds);
        intent.putExtra(AlarmClock.EXTRA_MESSAGE, message);
        intent.putExtra(AlarmClock.EXTRA_SKIP_UI, skipUi);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        try {
            getActivity().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Tidak dapat membuka timer sistem Android: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openIntentUri(PluginCall call) {
        String intentUri = call.getString("intentUri", "");
        String fallbackUrl = call.getString("fallbackUrl", "");
        String packageName = call.getString("packageName", "");

        if (intentUri != null && !intentUri.isEmpty()) {
            try {
                Intent intent;
                if (intentUri.startsWith("intent://")) {
                    intent = Intent.parseUri(intentUri, Intent.URI_INTENT_SCHEME);
                } else {
                    intent = new Intent(Intent.ACTION_VIEW, Uri.parse(intentUri));
                    if (packageName != null && !packageName.isEmpty() && isPackageInstalled(packageName)) {
                        intent.setPackage(packageName);
                    }
                }
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getActivity().startActivity(intent);

                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("mode", "native_intent");
                call.resolve(ret);
                return;
            } catch (Exception ignored) {
                // Fall through to fallbackUrl below
            }
        }

        if (fallbackUrl != null && !fallbackUrl.isEmpty()) {
            try {
                Intent webIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl));
                webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getActivity().startActivity(webIntent);

                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("mode", "fallback_url");
                call.resolve(ret);
                return;
            } catch (Exception e) {
                call.reject("Gagal membuka tautan fallback: " + e.getMessage());
                return;
            }
        }

        JSObject ret = new JSObject();
        ret.put("ok", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void launchApp(PluginCall call) {
        String packageName = call.getString("packageName", "");
        String fallbackUrl = call.getString("fallbackUrl", "");

        if (packageName != null && !packageName.isEmpty()) {
            PackageManager pm = getContext().getPackageManager();
            Intent launchIntent = pm.getLaunchIntentForPackage(packageName);
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    getActivity().startActivity(launchIntent);
                    JSObject ret = new JSObject();
                    ret.put("ok", true);
                    ret.put("mode", "package_launch");
                    call.resolve(ret);
                    return;
                } catch (ActivityNotFoundException ignored) {
                }
            }
        }

        if (fallbackUrl != null && !fallbackUrl.isEmpty()) {
            try {
                Intent webIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl));
                webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getActivity().startActivity(webIntent);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("mode", "fallback_url");
                call.resolve(ret);
                return;
            } catch (Exception e) {
                call.reject("Gagal membuka fallback aplikasi: " + e.getMessage());
                return;
            }
        }

        JSObject ret = new JSObject();
        ret.put("ok", false);
        call.resolve(ret);
    }

    private boolean isPackageInstalled(String pkg) {
        try {
            getContext().getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }
}
