package org.talibclub.app.widgets;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import java.util.Calendar;

/**
 * Schedules daily prayer notifications using AlarmManager so alerts fire even when
 * the app is closed or offline.
 */
public final class AdhanScheduler {

    private static final int REQUEST_CODE_BASE = 7100;

    private AdhanScheduler() {}

    public static void scheduleNextPrayer(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        double lat = WidgetPrefs.getLat(ctx);
        double lng = WidgetPrefs.getLng(ctx);
        PrayerTimeCalculator.DayTimes dt = PrayerTimeCalculator.calculateForToday(lat, lng);

        Calendar trigger = Calendar.getInstance();
        if (dt.nextIsTomorrow) {
            trigger.add(Calendar.DAY_OF_YEAR, 1);
        }
        int targetMin = dt.minutes[dt.nextIndex];
        trigger.set(Calendar.HOUR_OF_DAY, targetMin / 60);
        trigger.set(Calendar.MINUTE, targetMin % 60);
        trigger.set(Calendar.SECOND, 0);
        trigger.set(Calendar.MILLISECOND, 0);

        Intent intent = new Intent(ctx, AdhanAlarmReceiver.class);
        intent.setAction(AdhanAlarmReceiver.ACTION_PRAYER_ALERT);
        intent.putExtra("prayer_index", dt.nextIndex);
        intent.putExtra("prayer_time", PrayerTimeCalculator.formatMinutes(targetMin));

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getBroadcast(ctx, REQUEST_CODE_BASE, intent, flags);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger.getTimeInMillis(), pi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger.getTimeInMillis(), pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, trigger.getTimeInMillis(), pi);
            }
        } catch (SecurityException ignored) {
            am.set(AlarmManager.RTC_WAKEUP, trigger.getTimeInMillis(), pi);
        }
    }
}
