package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.util.TypedValue;
import android.widget.RemoteViews;

import org.talibclub.app.R;

import java.util.List;

/**
 * 4x2 Authentic Prophetic Duas Widget backed by the full Shamela-verified Duas library.
 */
public class DuaWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_NEXT_DUA = "org.talibclub.app.DUA_NEXT";
    public static final String ACTION_PLAY_DUA = "org.talibclub.app.DUA_PLAY_AUDIO";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateWidget(context, appWidgetManager, id);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent == null) return;
        String action = intent.getAction();
        List<AdhkarDataStore.DuaItem> items = AdhkarDataStore.getDuasList(context);
        int total = items.size();
        int idx = Math.floorMod(WidgetPrefs.getDuaIndex(context), total);

        if (ACTION_PLAY_DUA.equals(action)) {
            AdhkarDataStore.DuaItem item = items.get(idx);
            WidgetAudioPlayer.toggle(context, "dua:" + idx, item.audio, item.ar);
        } else if (ACTION_NEXT_DUA.equals(action)) {
            WidgetAudioPlayer.stop(context);
            WidgetPrefs.setDuaIndex(context, (idx + 1) % total);
            updateAll(context);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, DuaWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, mgr, id);
        }
    }

    private static void updateWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_dua);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);
        WidgetThemeHelper.applyRootBackground(views, R.id.dw_root, p);
        views.setInt(R.id.dw_body, "setBackgroundResource", p.innerCardRes);
        views.setInt(R.id.dw_cat, "setBackgroundResource", p.pillBgRes);
        views.setInt(R.id.dw_play_btn, "setBackgroundResource", p.pillBgRes);
        views.setTextColor(R.id.dw_play_btn, p.accent);

        List<AdhkarDataStore.DuaItem> items = AdhkarDataStore.getDuasList(ctx);
        int total = items.size();
        int idx = Math.floorMod(WidgetPrefs.getDuaIndex(ctx), total);
        AdhkarDataStore.DuaItem item = items.get(idx);

        views.setTextViewText(R.id.dw_cat, item.cat + " · " + item.title);
        views.setTextColor(R.id.dw_cat, p.accent);

        views.setTextViewText(R.id.dw_source, (idx + 1) + "/" + total);
        views.setTextColor(R.id.dw_source, p.textSecondary);

        views.setTextViewText(R.id.dw_ar, item.ar);
        views.setTextColor(R.id.dw_ar, p.textPrimary);
        int arLen = item.ar != null ? item.ar.length() : 0;
        float arSizeSp = arLen > 240 ? 13.5f : (arLen > 130 ? 15.5f : 18.0f);
        views.setTextViewTextSize(R.id.dw_ar, TypedValue.COMPLEX_UNIT_SP, arSizeSp);

        views.setTextViewText(R.id.dw_th, item.th);
        views.setTextColor(R.id.dw_th, p.textSecondary);

        boolean playing = WidgetAudioPlayer.isPlayingKey("dua:" + idx);
        views.setTextViewText(R.id.dw_play_btn, playing ? "■ หยุด" : "🔊 ฟังเสียง");

        views.setOnClickPendingIntent(R.id.dw_body, WidgetThemeHelper.openAppIntent(ctx, "/duas", 7430));
        views.setOnClickPendingIntent(R.id.dw_source, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7432));
        views.setOnClickPendingIntent(R.id.dw_play_btn, WidgetThemeHelper.broadcastIntent(ctx, DuaWidgetProvider.class, ACTION_PLAY_DUA, 7433));
        views.setOnClickPendingIntent(R.id.dw_next_btn, WidgetThemeHelper.broadcastIntent(ctx, DuaWidgetProvider.class, ACTION_NEXT_DUA, 7431));

        mgr.updateAppWidget(widgetId, views);
    }
}
