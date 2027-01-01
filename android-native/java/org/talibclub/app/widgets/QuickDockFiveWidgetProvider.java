package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.widget.RemoteViews;

import org.talibclub.app.R;

/**
 * 4x1 Symmetrical 5-Tile Specular Glass Quick Dock (Quran, Adhkar, Articles, Library, Reader).
 */
public class QuickDockFiveWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateWidget(context, appWidgetManager, id);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, QuickDockFiveWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_quick_dock_5);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);
        WidgetThemeHelper.applyRootBackground(views, R.id.qd5_root, p);
        views.setOnClickPendingIntent(R.id.qd5_root, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7499));

        int tileBg = p.isDark ? R.drawable.widget_dock_tile_dark : R.drawable.widget_dock_tile_light;
        int[] tileIds = { R.id.qd5_quran, R.id.qd5_duas, R.id.qd5_articles, R.id.qd5_library, R.id.qd5_reader };
        int[] iconIds = { R.id.qd5_ico_quran, R.id.qd5_ico_duas, R.id.qd5_ico_articles, R.id.qd5_ico_library, R.id.qd5_ico_reader };
        int[] labelIds = { R.id.qd5_lbl_quran, R.id.qd5_lbl_duas, R.id.qd5_lbl_articles, R.id.qd5_lbl_library, R.id.qd5_lbl_reader };
        String[] paths = { "/quran", "/duas", "/articles", "/library", "/reader" };

        for (int i = 0; i < 5; i++) {
            views.setInt(tileIds[i], "setBackgroundResource", tileBg);
            views.setInt(iconIds[i], "setColorFilter", i == 0 ? p.accent : p.textPrimary);
            views.setTextColor(labelIds[i], p.textPrimary);
            views.setOnClickPendingIntent(tileIds[i], WidgetThemeHelper.openAppIntent(ctx, paths[i], 7490 + i));
        }

        mgr.updateAppWidget(widgetId, views);
    }
}
