package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.widget.RemoteViews;

import org.talibclub.app.R;

/**
 * 4x1 Symmetrical Specular Glass Quick Dock (4 tiles: Quran, Articles, Library, Reader).
 */
public class QuickDockWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateWidget(context, appWidgetManager, id);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, QuickDockWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_quick_dock);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);
        WidgetThemeHelper.applyRootBackground(views, R.id.qd_root, p);
        views.setOnClickPendingIntent(R.id.qd_root, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7449));

        int tileBg = p.isDark ? R.drawable.widget_dock_tile_dark : R.drawable.widget_dock_tile_light;
        int[] tileIds = { R.id.qd_quran, R.id.qd_articles, R.id.qd_library, R.id.qd_reader };
        int[] iconIds = { R.id.qd_ico_quran, R.id.qd_ico_articles, R.id.qd_ico_library, R.id.qd_ico_reader };
        int[] labelIds = { R.id.qd_lbl_quran, R.id.qd_lbl_articles, R.id.qd_lbl_library, R.id.qd_lbl_reader };
        String[] paths = { "/quran", "/articles", "/library", "/reader" };

        for (int i = 0; i < 4; i++) {
            views.setInt(tileIds[i], "setBackgroundResource", tileBg);
            views.setInt(iconIds[i], "setColorFilter", i == 0 ? p.accent : p.textPrimary);
            views.setTextColor(labelIds[i], p.textPrimary);
            views.setOnClickPendingIntent(tileIds[i], WidgetThemeHelper.openAppIntent(ctx, paths[i], 7440 + i));
        }

        mgr.updateAppWidget(widgetId, views);
    }
}
