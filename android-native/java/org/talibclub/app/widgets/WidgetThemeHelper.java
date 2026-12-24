package org.talibclub.app.widgets;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.widget.RemoteViews;

import org.talibclub.app.R;

/**
 * Shared aesthetic theme palette helper for all 4 Talib Club Android Home Screen Widgets.
 */
public final class WidgetThemeHelper {

    public static final class Palette {
        public final int bgRes;
        public final int innerCardRes;
        public final int textPrimary;
        public final int textSecondary;
        public final int accent;
        public final int pillBgRes;
        public final boolean isDark;

        public Palette(int bgRes, int innerCardRes, int textPrimary, int textSecondary, int accent, int pillBgRes, boolean isDark) {
            this.bgRes = bgRes;
            this.innerCardRes = innerCardRes;
            this.textPrimary = textPrimary;
            this.textSecondary = textSecondary;
            this.accent = accent;
            this.pillBgRes = pillBgRes;
            this.isDark = isDark;
        }
    }

    private WidgetThemeHelper() {}

    public static Palette resolve(Context ctx) {
        return resolveForTheme(WidgetPrefs.getTheme(ctx));
    }

    public static Palette resolve(Context ctx, int widgetId) {
        return resolveForTheme(WidgetPrefs.getThemeForWidget(ctx, widgetId));
    }

    public static Palette resolveForTheme(String theme) {
        if (WidgetPrefs.THEME_EMERALD.equals(theme)) {
            // Soft Mint Botanical
            return new Palette(
                R.drawable.widget_bg_emerald,
                R.drawable.widget_inner_light,
                Color.parseColor("#11332A"),
                Color.parseColor("#3D6B5E"),
                Color.parseColor("#0B6B53"),
                R.drawable.widget_pill_light,
                false
            );
        }
        if (WidgetPrefs.THEME_SAND.equals(theme)) {
            // Warm Peach & Sand
            return new Palette(
                R.drawable.widget_bg_sand,
                R.drawable.widget_inner_light,
                Color.parseColor("#382317"),
                Color.parseColor("#7D5A47"),
                Color.parseColor("#B85D2F"),
                R.drawable.widget_pill_light,
                false
            );
        }
        if (WidgetPrefs.THEME_DARK.equals(theme)) {
            // Midnight Emerald
            return new Palette(
                R.drawable.widget_bg_dark,
                R.drawable.widget_inner_dark,
                Color.parseColor("#F4FAF8"),
                Color.parseColor("#9BC0B5"),
                Color.parseColor("#F5D07B"),
                R.drawable.widget_pill_dark,
                true
            );
        }
        if (WidgetPrefs.THEME_GLASS.equals(theme)) {
            // Translucent Glass
            return new Palette(
                R.drawable.widget_bg_glass,
                R.drawable.widget_inner_dark,
                Color.parseColor("#FFFFFF"),
                Color.parseColor("#D8EBE5"),
                Color.parseColor("#7CF0D2"),
                R.drawable.widget_pill_dark,
                true
            );
        }
        // Default: Warm Cream Alabaster
        return new Palette(
            R.drawable.widget_bg_alabaster,
            R.drawable.widget_inner_light,
            Color.parseColor("#1B2622"),
            Color.parseColor("#63746D"),
            Color.parseColor("#0F6E56"),
            R.drawable.widget_pill_light,
            false
        );
    }

    public static void applyRootBackground(RemoteViews views, int rootId, Palette p) {
        views.setInt(rootId, "setBackgroundResource", p.bgRes);
    }

    public static PendingIntent openAppIntent(Context ctx, String path, int requestCode) {
        Intent intent = new Intent(ctx, org.talibclub.app.MainActivity.class);
        intent.putExtra("talib_target_path", path);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(ctx, requestCode, intent, flags);
    }

    public static PendingIntent openQiblaIntent(Context ctx, int requestCode) {
        Intent intent = new Intent(ctx, QiblaCompassActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(ctx, requestCode, intent, flags);
    }

    public static PendingIntent broadcastIntent(Context ctx, Class<?> receiverClass, String action, int requestCode) {
        Intent intent = new Intent(ctx, receiverClass);
        intent.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(ctx, requestCode, intent, flags);
    }

    public static PendingIntent openConfigIntent(Context ctx, int requestCode) {
        return openConfigIntent(ctx, android.appwidget.AppWidgetManager.INVALID_APPWIDGET_ID, requestCode);
    }

    public static PendingIntent openConfigIntent(Context ctx, int widgetId, int requestCode) {
        Intent intent = new Intent(ctx, WidgetConfigActivity.class);
        if (widgetId > 0) {
            intent.putExtra(android.appwidget.AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        int uniqueCode = widgetId > 0 ? (requestCode * 31 + (widgetId & 0x3FFF)) : requestCode;
        return PendingIntent.getActivity(ctx, uniqueCode, intent, flags);
    }
}
