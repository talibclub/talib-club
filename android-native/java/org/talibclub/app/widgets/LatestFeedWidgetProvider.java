package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;
import org.talibclub.app.R;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;

/**
 * Adaptive 3-Size Editorial Live Feed Widget (2x2 Compact Hero · 4x2 Hero+Ticker · 4x4 Full Digest):
 * Automatically adapts layout when the user resizes the widget on their Android Home Screen.
 */
public class LatestFeedWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_REFRESH_FEED = "org.talibclub.app.FEED_REFRESH";
    private static final String FEED_URL = "https://talibclub.org/api/widget-feed";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            renderFromCache(context, appWidgetManager, id, appWidgetManager.getAppWidgetOptions(id));
        }
        fetchAndRefreshAsync(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        renderFromCache(context, appWidgetManager, appWidgetId, newOptions);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_REFRESH_FEED.equals(intent.getAction())) {
            fetchAndRefreshAsync(context);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, LatestFeedWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        for (int id : ids) {
            renderFromCache(context, mgr, id, mgr.getAppWidgetOptions(id));
        }
    }

    private static void fetchAndRefreshAsync(Context ctx) {
        final Context appCtx = ctx.getApplicationContext();
        Executors.newSingleThreadExecutor().execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(FEED_URL);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setRequestProperty("Accept", "application/json");
                if (conn.getResponseCode() == 200) {
                    BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                    br.close();
                    WidgetPrefs.setFeedCache(appCtx, sb.toString());
                    updateAll(appCtx);
                }
            } catch (Exception ignored) {
                // Keep cached items when offline
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private static void renderFromCache(Context ctx, AppWidgetManager mgr, int widgetId, Bundle opts) {
        int minW = opts != null ? opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250) : 250;
        int minH = opts != null ? opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110) : 110;

        boolean isCompact2x2 = minW < 200;
        boolean isLarge4x4 = !isCompact2x2 && minH >= 220;

        int layoutRes = isCompact2x2
            ? R.layout.widget_latest_feed_2x2
            : (isLarge4x4 ? R.layout.widget_latest_feed_4x4 : R.layout.widget_latest_feed);

        RemoteViews views = new RemoteViews(ctx.getPackageName(), layoutRes);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);
        if (!isCompact2x2) {
            WidgetThemeHelper.applyRootBackground(views, R.id.lf_root, p);
        }

        String[] titles = {
            "คลังบทความและวารสารวิชาการ Talib Club",
            "คลังบทความวิชาการอิสลาม",
            "คลังบทความแปลอิสลามวิชาการ",
            "ห้องสมุด PDF และวารสารฟรี"
        };
        String[] subs = {
            "วารสารวิชาการ Talib Club · แตะเพื่ออ่าน",
            "บทความ · แตะเพื่อเปิดอ่าน",
            "คลังบทความแปล · Talib Club",
            "ดาวน์โหลดอ่านฟรี · ห้องสมุด Talib Club"
        };
        String[] paths = { "/library", "/articles", "/translations", "/library" };
        String[] badges = { "วารสารใหม่", "บทความ", "บทความแปล", "ห้องสมุด" };

        try {
            String raw = WidgetPrefs.getFeedCache(ctx);
            if (raw != null && !raw.isEmpty()) {
                JSONObject root = new JSONObject(raw);
                JSONArray items = root.optJSONArray("items");
                if (items != null) {
                    int n = Math.min(4, items.length());
                    for (int i = 0; i < n; i++) {
                        JSONObject o = items.optJSONObject(i);
                        if (o != null) {
                            titles[i] = o.optString("title", titles[i]);
                            subs[i] = o.optString("subtitle", subs[i]);
                            paths[i] = o.optString("path", paths[i]);
                            badges[i] = o.optString("badge", badges[i]);
                        }
                    }
                }
            }
        } catch (Exception ignored) {}

        // Hero Item (present in 2x2, 4x2, and 4x4)
        views.setTextViewText(R.id.lf_t1, titles[0]);
        views.setTextViewText(R.id.lf_s1, subs[0]);
        views.setTextViewText(R.id.lf_b1, badges[0]);
        views.setOnClickPendingIntent(R.id.lf_row1, WidgetThemeHelper.openAppIntent(ctx, paths[0], 7450));
        views.setOnClickPendingIntent(R.id.lf_refresh_btn, WidgetThemeHelper.broadcastIntent(ctx, LatestFeedWidgetProvider.class, ACTION_REFRESH_FEED, 7452));

        if (!isCompact2x2) {
            views.setTextViewText(R.id.lf_t2, titles[1]);
            views.setTextColor(R.id.lf_t2, p.textPrimary);
            views.setTextViewText(R.id.lf_s2, subs[1]);
            views.setTextColor(R.id.lf_s2, p.textSecondary);
            views.setTextViewText(R.id.lf_b2, badges[1]);
            views.setTextColor(R.id.lf_b2, p.accent);
            views.setInt(R.id.lf_chev2, "setColorFilter", p.textSecondary);
            views.setOnClickPendingIntent(R.id.lf_row2, WidgetThemeHelper.openAppIntent(ctx, paths[1], 7451));

            if (!isLarge4x4) {
                views.setInt(R.id.lf_b2, "setBackgroundResource", p.pillBgRes);
                views.setOnClickPendingIntent(R.id.lf_header_pill, WidgetThemeHelper.openAppIntent(ctx, paths[0], 7453));
            } else {
                // Large 4x4 items 3 & 4
                views.setTextViewText(R.id.lf_t3, titles[2]);
                views.setTextColor(R.id.lf_t3, p.textPrimary);
                views.setTextViewText(R.id.lf_s3, subs[2]);
                views.setTextColor(R.id.lf_s3, p.textSecondary);
                views.setTextViewText(R.id.lf_b3, badges[2]);
                views.setTextColor(R.id.lf_b3, p.accent);
                views.setInt(R.id.lf_chev3, "setColorFilter", p.textSecondary);
                views.setOnClickPendingIntent(R.id.lf_row3, WidgetThemeHelper.openAppIntent(ctx, paths[2], 7454));

                views.setTextViewText(R.id.lf_t4, titles[3]);
                views.setTextColor(R.id.lf_t4, p.textPrimary);
                views.setTextViewText(R.id.lf_s4, subs[3]);
                views.setTextColor(R.id.lf_s4, p.textSecondary);
                views.setTextViewText(R.id.lf_b4, badges[3]);
                views.setTextColor(R.id.lf_b4, p.accent);
                views.setInt(R.id.lf_chev4, "setColorFilter", p.textSecondary);
                views.setOnClickPendingIntent(R.id.lf_row4, WidgetThemeHelper.openAppIntent(ctx, paths[3], 7455));
            }
        } else {
            views.setOnClickPendingIntent(R.id.lf_header_pill, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7453));
        }

        mgr.updateAppWidget(widgetId, views);
    }
}
