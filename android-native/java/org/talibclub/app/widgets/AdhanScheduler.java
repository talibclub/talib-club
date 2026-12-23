package org.talibclub.app.widgets;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import java.util.Calendar;

/**
 * Schedules exact daily prayer alarms using AlarmManager.setAlarmClock()
 * so alerts fire ON THE EXACT SECOND without Doze/battery-saver delays.
 */
public final class AdhanScheduler {

    private static final int REQUEST_CODE_BASE = 7100;
    private static final int SHOW_INTENT_CODE = 7101;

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

        long triggerAtMillis = trigger.getTimeInMillis();

        Intent intent = new Intent(ctx, AdhanAlarmReceiver.class);
        intent.setAction(AdhanAlarmReceiver.ACTION_PRAYER_ALERT);
        intent.putExtra("prayer_index", dt.nextIndex);
        intent.putExtra("prayer_time", PrayerTimeCalculator.formatMinutes(targetMin));

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getBroadcast(ctx, REQUEST_CODE_BASE, intent, flags);

        Intent openIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://talibclub.org/prayer"));
        openIntent.setPackage(ctx.getPackageName());
        PendingIntent showPi = PendingIntent.getActivity(ctx, SHOW_INTENT_CODE, openIntent, flags);

        try {
            // setAlarmClock is immune to Android Doze mode and OEM background throttling
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(triggerAtMillis, showPi);
                am.setAlarmClock(info, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            }
        } catch (SecurityException ignored) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            }
        }
    }
}
