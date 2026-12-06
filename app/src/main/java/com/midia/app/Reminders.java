package com.midia.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Programa los avisos que calcula la interfaz.
 * Las alarmas usan AlarmManager.setAlarmClock: suenan aunque el teléfono esté en silencio
 * y abren AlarmActivity a pantalla completa.
 */
final class Reminders {
    static final String EXTRA_TITLE = "title";
    static final String EXTRA_TEXT = "text";
    static final int TEST_SLOT = 998;
    static final int SNOOZE_SLOT = 999;
    private static final String PREFS = "reminders";
    private static final String TONE = "tono";

    static synchronized void replace(Context c, String json) {
        SharedPreferences prefs = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        int previous = prefs.getInt("count", 0);
        for (int i = 0; i < previous; i++) cancel(c, i);
        int count = 0;
        try {
            JSONArray list = new JSONArray(json);
            long now = System.currentTimeMillis();
            for (int i = 0; i < list.length(); i++) {
                JSONObject r = list.getJSONObject(i);
                long when = r.getLong("when");
                if (when <= now) continue;
                arm(c, count++, when, r.getString("title"), r.getString("text"), r.optBoolean("alarm", false));
            }
        } catch (JSONException e) {
            android.util.Log.e("MiDia", "Avisos no válidos", e);
        }
        prefs.edit().putString("json", json).putInt("count", count).apply();
    }

    static void arm(Context c, int slot, long when, String title, String text, boolean alarm) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (alarm) {
            Intent screen = new Intent(c, AlarmActivity.class);
            screen.putExtra(EXTRA_TITLE, title);
            screen.putExtra(EXTRA_TEXT, text);
            PendingIntent ring = PendingIntent.getActivity(c, slot, screen, flags());
            PendingIntent open = PendingIntent.getActivity(c, 5, new Intent(c, MainActivity.class), flags());
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(when, open), ring);
            return;
        }
        Intent note = new Intent(c, AlarmReceiver.class);
        note.putExtra(EXTRA_TITLE, title);
        note.putExtra(EXTRA_TEXT, text);
        PendingIntent pi = PendingIntent.getBroadcast(c, slot, note, flags());
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi);
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi);
        }
    }

    static void cancel(Context c, int slot) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        am.cancel(PendingIntent.getActivity(c, slot, new Intent(c, AlarmActivity.class), flags()));
        am.cancel(PendingIntent.getBroadcast(c, slot, new Intent(c, AlarmReceiver.class), flags()));
    }

    static void restore(Context c) {
        replace(c, c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("json", "[]"));
    }

    static Uri tone(Context c) {
        String s = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(TONE, null);
        return s == null ? null : Uri.parse(s);
    }

    static void saveTone(Context c, Uri u) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString(TONE, u == null ? null : u.toString()).apply();
    }

    static String toneName(Context c) {
        Uri u = tone(c);
        if (u == null) return "Predeterminado";
        try {
            return RingtoneManager.getRingtone(c, u).getTitle(c);
        } catch (Exception e) {
            return "Personalizado";
        }
    }

    private static int flags() {
        return PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
    }
}
