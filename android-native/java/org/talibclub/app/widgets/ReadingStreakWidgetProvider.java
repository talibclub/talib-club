package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.widget.RemoteViews;

import org.talibclub.app.R;

/**
 * 2x2 iOS-inspired Reading Streak & Quick Timer Widget:
 * Shows synced reading streak + current active book + 1-tap launch into /reader.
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
        views.setInt(R.id.rs_streak_badge, "setBackgroundResource", p.pillBgRes);
        views.setInt(R.id.rs_flame_ico, "setColorFilter", p.accent);
        views.setTextColor(R.id.rs_streak_pill, p.accent);
        views.setInt(R.id.rs_book_card, "setBackgroundResource", p.innerCardRes);

        int streak = WidgetPrefs.getReadingStreak(ctx);
        String bookTitle = WidgetPrefs.getReadingBookTitle(ctx);
        int pageNum = WidgetPrefs.getReadingBookPage(ctx);

        views.setTextViewText(R.id.rs_streak_pill, streak > 0 ? (streak + " วันติด") : "ห้องอ่าน");
        views.setTextColor(R.id.rs_label, p.textSecondary);

        if (bookTitle != null && !bookTitle.isEmpty()) {
            views.setTextViewText(R.id.rs_book_title, bookTitle);
            views.setTextViewText(R.id.rs_book_sub, pageNum > 0 ? ("อ่านถึงหน้า " + pageNum) : "แตะเพื่ออ่านต่อ");
        } else {
            views.setTextViewText(R.id.rs_book_title, "เริ่มอ่านหนังสือวันนี้");
            views.setTextViewText(R.id.rs_book_sub, "สะสมสตรีคความรู้ทุกวัน");
        }
        views.setTextColor(R.id.rs_book_title, p.textPrimary);
        views.setTextColor(R.id.rs_book_sub, p.textSecondary);

        views.setOnClickPendingIntent(R.id.rs_root, WidgetThemeHelper.openAppIntent(ctx, "/reader", 7460));
        views.setOnClickPendingIntent(R.id.rs_streak_badge, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7461));
        mgr.updateAppWidget(widgetId, views);
    }
}
