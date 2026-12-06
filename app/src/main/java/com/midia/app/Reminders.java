package com.midia.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Programa con AlarmManager la lista de avisos que calcula la interfaz. */
final class Reminders {
    private static final String PREFS = "reminders";

    static synchronized void replace(Context c, String json) {
        SharedPreferences prefs = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        int previous = prefs.getInt("count", 0);
        for (int i = 0; i < previous; i++) {
            am.cancel(pending(c, i, new Intent(c, AlarmReceiver.class)));
        }
        int count = 0;
        try {
            JSONArray list = new JSONArray(json);
            long now = System.currentTimeMillis();
            for (int i = 0; i < list.length(); i++) {
                JSONObject r = list.getJSONObject(i);
                long when = r.getLong("when");
                if (when <= now) continue;
                Intent intent = new Intent(c, AlarmReceiver.class);
                intent.putExtra("title", r.getString("title"));
                intent.putExtra("text", r.getString("text"));
                PendingIntent pi = pending(c, count++, intent);
                if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi);
                }
            }
        } catch (JSONException e) {
            android.util.Log.e("MiDia", "Avisos no válidos", e);
        }
        prefs.edit().putString("json", json).putInt("count", count).apply();
    }

    static void restore(Context c) {
        replace(c, c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("json", "[]"));
    }

    private static PendingIntent pending(Context c, int id, Intent intent) {
        return PendingIntent.getBroadcast(c, id, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
