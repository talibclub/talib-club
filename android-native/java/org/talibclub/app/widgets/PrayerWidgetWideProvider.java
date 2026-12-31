package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.SystemClock;
import android.widget.RemoteViews;

import java.util.Calendar;

import org.talibclub.app.R;

/**
 * 4x2 Full Prayer Times Widget:
 * Hijri date + GPS location + Next prayer & countdown + Qibla bearing + Adhan toggle + 5 prayer times.
 */
public class PrayerWidgetWideProvider extends AppWidgetProvider {

    public static final String ACTION_TOGGLE_ADHAN = "org.talibclub.app.WIDGET_TOGGLE_ADHAN";
    public static final String ACTION_REFRESH_LOC = "org.talibclub.app.WIDGET_REFRESH_LOC";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        WidgetPrefs.refreshFromLastKnownLocation(context);
        AdhanScheduler.scheduleNextPrayer(context);
        for (int id : appWidgetIds) {
            updateWidget(context, appWidgetManager, id);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent == null) return;
        String action = intent.getAction();
        if (ACTION_TOGGLE_ADHAN.equals(action)) {
            WidgetPrefs.setAdhanEnabled(context, !WidgetPrefs.isAdhanEnabled(context));
            AdhanScheduler.scheduleNextPrayer(context);
            updateAll(context);
            PrayerWidgetCompactProvider.updateAll(context);
        } else if (ACTION_REFRESH_LOC.equals(action)) {
            WidgetPrefs.refreshFromLastKnownLocation(context);
            AdhanScheduler.scheduleNextPrayer(context);
            updateAll(context);
            PrayerWidgetCompactProvider.updateAll(context);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, PrayerWidgetWideProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_prayer_wide);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);
        WidgetThemeHelper.applyRootBackground(views, R.id.pw_root, p);
        views.setInt(R.id.pw_hero_card, "setBackgroundResource", p.innerCardRes);
        views.setInt(R.id.pw_theme_btn, "setBackgroundResource", p.pillBgRes);
        views.setTextColor(R.id.pw_theme_btn, p.accent);

        double lat = WidgetPrefs.getLat(ctx);
        double lng = WidgetPrefs.getLng(ctx);
        String city = WidgetPrefs.getCity(ctx);
        String hijri = PrayerTimeCalculator.formatHijriDateTh(WidgetPrefs.getHijriOffset(ctx), lat, lng);
        PrayerTimeCalculator.DayTimes dt = PrayerTimeCalculator.calculateForToday(lat, lng);

        views.setTextViewText(R.id.pw_hijri, hijri);
        views.setTextColor(R.id.pw_hijri, p.accent);

        views.setTextViewText(R.id.pw_city, city);
        views.setTextColor(R.id.pw_city, p.textSecondary);

        String nextName = PrayerTimeCalculator.PRAYER_NAMES_TH[dt.nextIndex];
        String nextTime = PrayerTimeCalculator.formatMinutes(dt.minutes[dt.nextIndex]);
        views.setTextViewText(R.id.pw_next_title, nextName + " · " + nextTime);
        views.setTextColor(R.id.pw_next_title, p.textPrimary);

        long millisUntilNext = computeMillisUntilNext(dt);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            views.setChronometerCountDown(R.id.pw_countdown, true);
        }
        views.setChronometer(R.id.pw_countdown, SystemClock.elapsedRealtime() + millisUntilNext, "อีก %s", true);
        views.setTextColor(R.id.pw_countdown, p.accent);

        boolean adhanOn = WidgetPrefs.isAdhanEnabled(ctx);
        views.setTextViewText(R.id.pw_adhan_btn, adhanOn ? "เสียง: เปิด" : "เสียง: ปิด");
        views.setInt(R.id.pw_adhan_btn, "setBackgroundResource", adhanOn ? R.drawable.widget_btn_primary : p.pillBgRes);
        views.setTextColor(R.id.pw_adhan_btn, adhanOn ? android.graphics.Color.WHITE : p.textSecondary);

        int qiblaDeg = PrayerTimeCalculator.calculateQiblaBearing(lat, lng);
        views.setTextViewText(R.id.pw_qibla_btn, "กิบลัต " + qiblaDeg + "°");
        views.setInt(R.id.pw_qibla_btn, "setBackgroundResource", p.pillBgRes);
        views.setTextColor(R.id.pw_qibla_btn, p.accent);

        int[] slotIds = { R.id.pw_slot0, R.id.pw_slot1, R.id.pw_slot2, R.id.pw_slot3, R.id.pw_slot4 };
        int[] timeIds = { R.id.pw_t0, R.id.pw_t1, R.id.pw_t2, R.id.pw_t3, R.id.pw_t4 };
        int[] labelIds = { R.id.pw_l0, R.id.pw_l1, R.id.pw_l2, R.id.pw_l3, R.id.pw_l4 };
        for (int i = 0; i < 5; i++) {
            boolean isNext = (i == dt.nextIndex);
            views.setInt(slotIds[i], "setBackgroundResource", isNext ? R.drawable.widget_active_pill : p.innerCardRes);
            views.setTextViewText(labelIds[i], PrayerTimeCalculator.PRAYER_NAMES_TH[i]);
            views.setTextViewText(timeIds[i], PrayerTimeCalculator.formatMinutes(dt.minutes[i]));
            views.setTextColor(labelIds[i], isNext ? android.graphics.Color.parseColor("#E6FFFFFF") : p.textSecondary);
            views.setTextColor(timeIds[i], isNext ? android.graphics.Color.WHITE : p.textPrimary);
        }

        // Click handlers — tapping card or Qibla pill opens live native Qibla Compass!
        views.setOnClickPendingIntent(R.id.pw_root, WidgetThemeHelper.openQiblaIntent(ctx, 7401));
        views.setOnClickPendingIntent(R.id.pw_qibla_btn, WidgetThemeHelper.openQiblaIntent(ctx, 7402));
        views.setOnClickPendingIntent(R.id.pw_adhan_btn, WidgetThemeHelper.broadcastIntent(ctx, PrayerWidgetWideProvider.class, ACTION_TOGGLE_ADHAN, 7403));
        views.setOnClickPendingIntent(R.id.pw_theme_btn, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7404));

        mgr.updateAppWidget(widgetId, views);
    }

    static long computeMillisUntilNext(PrayerTimeCalculator.DayTimes dt) {
        Calendar now = Calendar.getInstance();
        Calendar target = (Calendar) now.clone();
        if (dt.nextIsTomorrow) {
            target.add(Calendar.DAY_OF_YEAR, 1);
        }
        int targetMin = dt.minutes[dt.nextIndex];
        target.set(Calendar.HOUR_OF_DAY, targetMin / 60);
        target.set(Calendar.MINUTE, targetMin % 60);
        target.set(Calendar.SECOND, 0);
        target.set(Calendar.MILLISECOND, 0);
        long diff = target.getTimeInMillis() - now.getTimeInMillis();
        return Math.max(1000L, diff);
    }
}
