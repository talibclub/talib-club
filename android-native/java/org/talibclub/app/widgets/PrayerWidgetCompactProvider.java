package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.os.SystemClock;
import android.widget.RemoteViews;

import org.talibclub.app.R;

/**
 * 2x2 Centered Celestial Prayer & Qibla Widget:
 * All typography centered symmetrically over a live 5-prayer atmospheric sky backdrop.
 */
public class PrayerWidgetCompactProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        WidgetPrefs.refreshFromLastKnownLocation(context);
        AdhanScheduler.scheduleNextPrayer(context);
        for (int id : appWidgetIds) {
            updateWidget(context, appWidgetManager, id);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, PrayerWidgetCompactProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_prayer_compact);

        double lat = WidgetPrefs.getLat(ctx);
        double lng = WidgetPrefs.getLng(ctx);
        String city = WidgetPrefs.getCity(ctx);
        String hijri = PrayerTimeCalculator.formatHijriDateTh(WidgetPrefs.getHijriOffset(ctx), lat, lng);
        PrayerTimeCalculator.DayTimes dt = PrayerTimeCalculator.calculateForToday(lat, lng);
        int phase = PrayerWidgetWideProvider.currentPhaseIndex(dt);

        views.setImageViewBitmap(
            R.id.pc_sky_bg,
            WidgetCanvasRenderer.renderCelestialBackdrop(444, 444, phase, 56f)
        );

        views.setTextViewText(R.id.pc_hijri, hijri.replace(" ฮ.ศ.", ""));
        views.setTextViewText(R.id.pc_name, "ละหมาด" + PrayerTimeCalculator.PRAYER_NAMES_TH[dt.nextIndex]);
        views.setTextViewText(R.id.pc_time, PrayerTimeCalculator.formatMinutes(dt.minutes[dt.nextIndex]));

        long millisUntilNext = PrayerWidgetWideProvider.computeMillisUntilNext(dt);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            views.setChronometerCountDown(R.id.pc_countdown, true);
        }
        views.setChronometer(R.id.pc_countdown, SystemClock.elapsedRealtime() + millisUntilNext, "อีก %s", true);

        int qiblaDeg = PrayerTimeCalculator.calculateQiblaBearing(lat, lng);
        views.setTextViewText(R.id.pc_city, city + " · กิบลัต " + qiblaDeg + "°");

        views.setOnClickPendingIntent(R.id.pc_root, WidgetThemeHelper.openQiblaIntent(ctx, 7410));
        views.setOnClickPendingIntent(R.id.pc_hijri, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7411));
        mgr.updateAppWidget(widgetId, views);
    }
}
