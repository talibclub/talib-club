package org.talibclub.app.widgets;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import java.util.Calendar;

/**
 * Schedules BOTH:
 * 1) Exact prayer time alarm (plays real Adhan MP3 via AlarmManager.setAlarmClock)
 * 2) Optional pre-prayer reminder alarm (N minutes before prayer, e.g., 5 / 10 / 15 / 30 min)
 */
public final class AdhanScheduler {

    private static final int REQUEST_CODE_EXACT = 7100;
    private static final int SHOW_INTENT_CODE = 7101;
    private static final int REQUEST_CODE_PRE = 7102;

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
        String timeStr = PrayerTimeCalculator.formatMinutes(targetMin);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }

        // 1. Exact prayer time alarm (Adhan)
        Intent exactIntent = new Intent(ctx, AdhanAlarmReceiver.class);
        exactIntent.setAction(AdhanAlarmReceiver.ACTION_PRAYER_ALERT);
        exactIntent.putExtra("prayer_index", dt.nextIndex);
        exactIntent.putExtra("prayer_time", timeStr);
        PendingIntent exactPi = PendingIntent.getBroadcast(ctx, REQUEST_CODE_EXACT, exactIntent, flags);

        Intent openIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://talibclub.org/prayer"));
        openIntent.setPackage(ctx.getPackageName());
        PendingIntent showPi = PendingIntent.getActivity(ctx, SHOW_INTENT_CODE, openIntent, flags);

        scheduleExact(am, triggerAtMillis, showPi, exactPi);

        // 2. Pre-prayer reminder alarm (N minutes before prayer)
        int preMin = WidgetPrefs.getPreAlertMinutes(ctx);
        Intent preIntent = new Intent(ctx, AdhanAlarmReceiver.class);
        preIntent.setAction(AdhanAlarmReceiver.ACTION_PRE_PRAYER_ALERT);
        preIntent.putExtra("prayer_index", dt.nextIndex);
        preIntent.putExtra("prayer_time", timeStr);
        preIntent.putExtra("pre_minutes", preMin);
        PendingIntent prePi = PendingIntent.getBroadcast(ctx, REQUEST_CODE_PRE, preIntent, flags);

        long preMillis = triggerAtMillis - (preMin * 60_000L);
        if (preMin > 0 && preMillis > System.currentTimeMillis() + 5_000L) {
            scheduleExact(am, preMillis, showPi, prePi);
        } else {
            am.cancel(prePi);
        }
    }

    private static void scheduleExact(AlarmManager am, long whenMillis, PendingIntent showPi, PendingIntent pi) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(whenMillis, showPi);
                am.setAlarmClock(info, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, whenMillis, pi);
            }
        } catch (SecurityException ignored) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, whenMillis, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, whenMillis, pi);
            }
        }
    }

    /**
     * Returns a clear Thai confirmation string showing the exact armed alarm times.
     */
    public static String getScheduledStatusTh(Context ctx) {
        double lat = WidgetPrefs.getLat(ctx);
        double lng = WidgetPrefs.getLng(ctx);
        PrayerTimeCalculator.DayTimes dt = PrayerTimeCalculator.calculateForToday(lat, lng);
        String name = PrayerTimeCalculator.PRAYER_NAMES_TH[dt.nextIndex];
        int targetMin = dt.minutes[dt.nextIndex];
        String exactTime = PrayerTimeCalculator.formatMinutes(targetMin);
        int preMin = WidgetPrefs.getPreAlertMinutes(ctx);
        if (preMin > 0) {
            String preTime = PrayerTimeCalculator.formatMinutes(targetMin - preMin);
            return "ตั้งเวลาแล้ว: " + name + " " + exactTime + " · เตือนล่วงหน้า " + preTime + " (" + preMin + " น.)";
        }
        return "ตั้งเวลาแล้ว: " + name + " " + exactTime + " (แจ้งเตือนตรงเวลา)";
    }
}
