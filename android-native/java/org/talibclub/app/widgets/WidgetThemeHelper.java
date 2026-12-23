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
 * Shared theme palette helper for all 4 Talib Club Android Home Screen Widgets.
 */
public final class WidgetThemeHelper {

    public static final class Palette {
        public final int bgRes;
        public final int textPrimary;
        public final int textSecondary;
        public final int accent;
        public final int pillBgRes;

        public Palette(int bgRes, int textPrimary, int textSecondary, int accent, int pillBgRes) {
            this.bgRes = bgRes;
            this.textPrimary = textPrimary;
            this.textSecondary = textSecondary;
            this.accent = accent;
            this.pillBgRes = pillBgRes;
        }
    }

    private WidgetThemeHelper() {}

    public static Palette resolve(Context ctx) {
        String theme = WidgetPrefs.getTheme(ctx);
        if (WidgetPrefs.THEME_EMERALD.equals(theme)) {
            return new Palette(
                R.drawable.widget_bg_emerald,
                Color.parseColor("#FFFFFF"),
                Color.parseColor("#D1FAE5"),
                Color.parseColor("#FDE68A"),
                R.drawable.widget_pill_dark
            );
        }
        if (WidgetPrefs.THEME_DARK.equals(theme)) {
            return new Palette(
                R.drawable.widget_bg_dark,
                Color.parseColor("#F8FAFC"),
                Color.parseColor("#94A3B8"),
                Color.parseColor("#2DD4BF"),
                R.drawable.widget_pill_dark
            );
        }
        if (WidgetPrefs.THEME_GLASS.equals(theme)) {
            return new Palette(
                R.drawable.widget_bg_glass,
                Color.parseColor("#FFFFFF"),
                Color.parseColor("#E2E8F0"),
                Color.parseColor("#5EEAD4"),
                R.drawable.widget_pill_dark
            );
        }
        // Default: Alabaster Academic Sanctuary
        return new Palette(
            R.drawable.widget_bg_alabaster,
            Color.parseColor("#18211E"),
            Color.parseColor("#5B6B65"),
            Color.parseColor("#0F6E56"),
            R.drawable.widget_pill_light
        );
    }

    public static void applyRootBackground(RemoteViews views, int rootId, Palette p) {
        views.setInt(rootId, "setBackgroundResource", p.bgRes);
    }

    public static PendingIntent openAppIntent(Context ctx, String path, int requestCode) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://talibclub.org" + path));
        intent.setPackage(ctx.getPackageName());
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
        Intent intent = new Intent(ctx, WidgetConfigActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(ctx, requestCode, intent, flags);
    }
}
