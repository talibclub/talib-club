package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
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
 * 4x2 iOS-inspired Live Feed Widget:
 * Fetches latest Journal & Article from https://talibclub.org/api/widget-feed
 * and caches them locally for instant rendering.
 */
public class LatestFeedWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_REFRESH_FEED = "org.talibclub.app.FEED_REFRESH";
    private static final String FEED_URL = "https://talibclub.org/api/widget-feed";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            renderFromCache(context, appWidgetManager, id);
        }
        fetchAndRefreshAsync(context);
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
            renderFromCache(context, mgr, id);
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

    private static void renderFromCache(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_latest_feed);
        WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);
        WidgetThemeHelper.applyRootBackground(views, R.id.lf_root, p);
        views.setInt(R.id.lf_header_pill, "setBackgroundResource", p.pillBgRes);
        views.setTextColor(R.id.lf_header_pill, p.accent);
        views.setInt(R.id.lf_refresh_btn, "setBackgroundResource", p.pillBgRes);
        views.setTextColor(R.id.lf_refresh_btn, p.accent);

        views.setInt(R.id.lf_row1, "setBackgroundResource", p.innerCardRes);
        views.setInt(R.id.lf_row2, "setBackgroundResource", p.innerCardRes);

        String t1 = "คลังบทความวิชาการอิสลาม";
        String s1 = "ศึกษาอิสลามอย่างจริงจัง · แตะเพื่ออ่าน";
        String path1 = "/articles";
        String b1 = "ใหม่";

        String t2 = "ห้องสมุด PDF และวารสาร";
        String s2 = "รวมตำราและวารสารวิชาการ";
        String path2 = "/library";
        String b2 = "อ่าน";

        try {
            String raw = WidgetPrefs.getFeedCache(ctx);
            if (raw != null && !raw.isEmpty()) {
                JSONObject root = new JSONObject(raw);
                JSONArray items = root.optJSONArray("items");
                if (items != null && items.length() > 0) {
                    JSONObject o1 = items.optJSONObject(0);
                    if (o1 != null) {
                        t1 = o1.optString("title", t1);
                        s1 = o1.optString("subtitle", s1);
                        path1 = o1.optString("path", path1);
                        b1 = o1.optString("badge", b1);
                    }
                }
                if (items != null && items.length() > 1) {
                    JSONObject o2 = items.optJSONObject(1);
                    if (o2 != null) {
                        t2 = o2.optString("title", t2);
                        s2 = o2.optString("subtitle", s2);
                        path2 = o2.optString("path", path2);
                        b2 = o2.optString("badge", b2);
                    }
                }
            }
        } catch (Exception ignored) {}

        views.setTextViewText(R.id.lf_t1, t1);
        views.setTextColor(R.id.lf_t1, p.textPrimary);
        views.setTextViewText(R.id.lf_s1, s1);
        views.setTextColor(R.id.lf_s1, p.textSecondary);
        views.setTextViewText(R.id.lf_b1, b1);

        views.setTextViewText(R.id.lf_t2, t2);
        views.setTextColor(R.id.lf_t2, p.textPrimary);
        views.setTextViewText(R.id.lf_s2, s2);
        views.setTextColor(R.id.lf_s2, p.textSecondary);
        views.setTextViewText(R.id.lf_b2, b2);
        views.setInt(R.id.lf_b2, "setBackgroundResource", p.pillBgRes);
        views.setTextColor(R.id.lf_b2, p.accent);

        views.setOnClickPendingIntent(R.id.lf_row1, WidgetThemeHelper.openAppIntent(ctx, path1, 7450));
        views.setOnClickPendingIntent(R.id.lf_row2, WidgetThemeHelper.openAppIntent(ctx, path2, 7451));
        views.setOnClickPendingIntent(R.id.lf_refresh_btn, WidgetThemeHelper.broadcastIntent(ctx, LatestFeedWidgetProvider.class, ACTION_REFRESH_FEED, 7452));
        views.setOnClickPendingIntent(R.id.lf_header_pill, WidgetThemeHelper.openConfigIntent(ctx, widgetId, 7453));

        mgr.updateAppWidget(widgetId, views);
    }
}
