package org.talibclub.app.widgets;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import org.talibclub.app.R;

import java.util.Calendar;
import java.util.List;

/**
 * RemoteViewsService providing smooth vertical scrolling inside Adhkar (A/B/C) and Daily Dua widgets
 * so long passages such as Ayat al-Kursi and Sayyid al-Istighfar are never truncated on the Home Screen.
 */
public class WidgetTextScrollService extends RemoteViewsService {

    public static final String EXTRA_KIND = "talib_scroll_kind";
    public static final String EXTRA_CENTERED = "talib_scroll_centered";
    public static final String KIND_ADHKAR = "adhkar";
    public static final String KIND_DUA = "dua";

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new TextFactory(getApplicationContext(), intent);
    }

    private static final class TextFactory implements RemoteViewsFactory {
        private final Context ctx;
        private final int widgetId;
        private final String kind;
        private final boolean centered;

        private String arText = "";
        private String thText = "";
        private boolean showThai = true;

        TextFactory(Context ctx, Intent intent) {
            this.ctx = ctx;
            this.widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            String k = intent.getStringExtra(EXTRA_KIND);
            this.kind = k != null ? k : KIND_ADHKAR;
            this.centered = intent.getBooleanExtra(EXTRA_CENTERED, false);
        }

        @Override public void onCreate() { loadCurrent(); }
        @Override public void onDataSetChanged() { loadCurrent(); }
        @Override public void onDestroy() {}
        @Override public int getCount() { return 1; }

        private void loadCurrent() {
            if (KIND_DUA.equals(kind)) {
                List<AdhkarDataStore.DuaItem> list = AdhkarDataStore.getDuasList(ctx);
                int idx = Math.floorMod(WidgetPrefs.getDuaIndex(ctx), Math.max(1, list.size()));
                AdhkarDataStore.DuaItem item = list.get(idx);
                arText = item.ar != null ? item.ar : "";
                thText = item.th != null ? item.th : "";
                showThai = true;
            } else {
                int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
                boolean morning = hour >= 4 && hour < 15;
                String edition = WidgetPrefs.getAdhkarEdition(ctx);
                List<AdhkarDataStore.AdhkarItem> list = AdhkarDataStore.getAdhkarList(ctx, morning, edition);
                int idx = Math.floorMod(WidgetPrefs.getAdhkarIndex(ctx), Math.max(1, list.size()));
                AdhkarDataStore.AdhkarItem item = list.get(idx);
                arText = item.ar != null ? item.ar : "";
                thText = item.th != null ? item.th : "";
                showThai = WidgetPrefs.isAdhkarShowThai(ctx);
            }
        }

        @Override
        public RemoteViews getViewAt(int position) {
            RemoteViews rv = new RemoteViews(ctx.getPackageName(), R.layout.widget_scroll_text_row);
            WidgetThemeHelper.Palette p = WidgetThemeHelper.resolve(ctx, widgetId);

            int baseLen = arText.replaceAll("[\\u064B-\\u065F\\u0670]", "").length();
            float arSizeSp = baseLen > 180 ? (showThai ? 15.0f : 16.5f) : (baseLen > 100 ? 17.0f : 19.5f);

            rv.setTextViewText(R.id.wt_row_ar, arText);
            rv.setTextColor(R.id.wt_row_ar, p.textPrimary);
            rv.setTextViewTextSize(R.id.wt_row_ar, TypedValue.COMPLEX_UNIT_SP, arSizeSp);
            rv.setInt(R.id.wt_row_ar, "setGravity", (centered || !showThai) ? Gravity.CENTER_HORIZONTAL : Gravity.END);

            if (showThai && !thText.isEmpty()) {
                rv.setViewPadding(R.id.wt_row_root, 0, 8, 0, 12);
                rv.setViewVisibility(R.id.wt_row_th, View.VISIBLE);
                rv.setTextViewText(R.id.wt_row_th, thText);
                rv.setTextColor(R.id.wt_row_th, p.textSecondary);
                rv.setInt(R.id.wt_row_th, "setGravity", centered ? Gravity.CENTER_HORIZONTAL : Gravity.START);
            } else {
                rv.setViewPadding(R.id.wt_row_root, 0, 28, 0, 28);
                rv.setViewVisibility(R.id.wt_row_th, View.GONE);
            }

            Intent fillIn = new Intent();
            fillIn.putExtra("talib_target_path", "/duas");
            rv.setOnClickFillInIntent(R.id.wt_row_root, fillIn);
            return rv;
        }

        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int position) { return position; }
        @Override public boolean hasStableIds() { return true; }
    }
}
