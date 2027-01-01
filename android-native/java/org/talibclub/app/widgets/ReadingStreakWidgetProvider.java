package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Color;
import android.widget.RemoteViews;

import org.talibclub.app.R;

/**
 * 2x2 Reading Streak & Weekly Activity Bars Widget:
 * Shows sculptural streak number, 7-day vertical activity bar chart, and 1-tap resume into /reader.
 */
public class ReadingStreakWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateWidget(context, appWidgetManager, id);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, ReadingStreakWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_reading_streak);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);
        WidgetThemeHelper.applyRootBackground(views, R.id.rs_root, p);

        views.setInt(R.id.rs_streak_badge, "setBackgroundResource", p.isDark ? R.drawable.widget_circle_dark : R.drawable.widget_circle_light);
        views.setInt(R.id.rs_flame_ico, "setColorFilter", Color.parseColor("#D97706"));

        int streak = WidgetPrefs.getReadingStreak(ctx);
        String bookTitle = WidgetPrefs.getReadingBookTitle(ctx);
        int pageNum = WidgetPrefs.getReadingBookPage(ctx);

        views.setTextViewText(R.id.rs_label, pageNum > 0 ? ("อ่านถึงหน้า " + pageNum) : "สตรีคต่อเนื่อง");
        views.setTextColor(R.id.rs_label, p.textSecondary);
        views.setTextViewText(R.id.rs_streak_num, String.valueOf(streak));
        views.setTextColor(R.id.rs_streak_num, p.textPrimary);
        views.setTextColor(R.id.rs_streak_unit, Color.parseColor("#D97706"));

        int offBarColor = p.isDark ? Color.argb(38, 255, 255, 255) : Color.argb(28, 24, 23, 20);
        views.setImageViewBitmap(
            R.id.rs_bars_img,
            WidgetCanvasRenderer.renderWeeklyStreakBars(360, 100, streak, p.accent, Color.parseColor("#D97706"), offBarColor)
        );

        int[] dayIds = { R.id.rs_d0, R.id.rs_d1, R.id.rs_d2, R.id.rs_d3, R.id.rs_d4, R.id.rs_d5, R.id.rs_d6 };
        for (int i = 0; i < dayIds.length; i++) {
            views.setTextColor(dayIds[i], i == 5 ? p.textPrimary : p.textSecondary);
        }

        if (bookTitle != null && !bookTitle.isEmpty()) {
            views.setTextViewText(R.id.rs_book_title, bookTitle);
        } else {
            views.setTextViewText(R.id.rs_book_title, "เริ่มอ่านหนังสือวันนี้");
        }
        views.setTextColor(R.id.rs_book_title, p.textPrimary);
        views.setTextViewText(R.id.rs_book_sub, "จับเวลา →");
        views.setTextColor(R.id.rs_book_sub, p.accent);

        views.setOnClickPendingIntent(R.id.rs_root, WidgetThemeHelper.openAppIntent(ctx, "/reader", 7460));
        views.setOnClickPendingIntent(R.id.rs_streak_badge, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7461));
        mgr.updateAppWidget(widgetId, views);
    }
}
