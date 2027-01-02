package org.talibclub.app.widgets;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationManager;

import androidx.core.content.ContextCompat;

import java.util.List;
import java.util.Locale;

/**
 * Shared preferences for Talib Club Native Android Widgets:
 * - Theme style (alabaster | emerald | dark | glass)
 * - Adhan alert sound toggle
 * - Hijri day offset (-1 | 0 | +1)
 * - Auto-GPS coordinates & city name
 * - Adhkar & Dua widget state
 */
public final class WidgetPrefs {

    private static final String PREF_NAME = "talib_club_widgets";
    public static final String THEME_ALABASTER = "alabaster";
    public static final String THEME_EMERALD = "emerald";
    public static final String THEME_DARK = "dark";
    public static final String THEME_SAND = "sand";
    public static final String THEME_GLASS = "glass";

    // Default fallback: Bangkok
    private static final float DEFAULT_LAT = 13.7563f;
    private static final float DEFAULT_LNG = 100.5018f;
    private static final String DEFAULT_CITY = "กรุงเทพมหานคร";

    private WidgetPrefs() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
    }

    public static String getTheme(Context ctx) {
        return prefs(ctx).getString("widget_theme", THEME_ALABASTER);
    }

    public static void setTheme(Context ctx, String theme) {
        prefs(ctx).edit().putString("widget_theme", theme).apply();
    }

    public static String getThemeForWidget(Context ctx, int appWidgetId) {
        if (appWidgetId > 0) {
            String per = prefs(ctx).getString("widget_theme_" + appWidgetId, null);
            if (per != null && !per.isEmpty()) return per;
        }
        return getTheme(ctx);
    }

    public static void setThemeForWidget(Context ctx, int appWidgetId, String theme) {
        if (appWidgetId > 0) {
            prefs(ctx).edit().putString("widget_theme_" + appWidgetId, theme).apply();
        } else {
            setTheme(ctx, theme);
        }
    }

    public static void setThemeForAllWidgets(Context ctx, String theme) {
        SharedPreferences sp = prefs(ctx);
        SharedPreferences.Editor ed = sp.edit();
        for (String key : sp.getAll().keySet()) {
            if (key != null && key.startsWith("widget_theme_")) {
                ed.remove(key);
            }
        }
        ed.putString("widget_theme", theme).apply();
    }

    public static final String SOUND_ADHAN_SOFT = "adhan_soft";
    public static final String SOUND_ADHAN_MISHARY = "adhan_mishary";
    public static final String SOUND_NOTIFICATION = "notification";
    public static final String SOUND_VIBRATE = "vibrate";
    public static final String SOUND_SILENT = "silent";

    public static String getAlertSoundMode(Context ctx) {
        if (!isAdhanEnabled(ctx)) return SOUND_SILENT;
        return prefs(ctx).getString("alert_sound_mode", SOUND_ADHAN_SOFT);
    }

    public static void setAlertSoundMode(Context ctx, String mode) {
        String clean = (mode != null && !mode.isEmpty()) ? mode : SOUND_ADHAN_SOFT;
        SharedPreferences.Editor ed = prefs(ctx).edit();
        if (SOUND_SILENT.equals(clean)) {
            ed.putBoolean("adhan_enabled", false);
        } else {
            ed.putBoolean("adhan_enabled", true);
            ed.putString("alert_sound_mode", clean);
        }
        ed.apply();
    }

    public static boolean isAdhanEnabled(Context ctx) {
        return prefs(ctx).getBoolean("adhan_enabled", true);
    }

    public static void setAdhanEnabled(Context ctx, boolean enabled) {
        prefs(ctx).edit().putBoolean("adhan_enabled", enabled).apply();
    }

    public static int getPreAlertMinutes(Context ctx) {
        return prefs(ctx).getInt("pre_alert_minutes", 10);
    }

    public static void setPreAlertMinutes(Context ctx, int minutes) {
        prefs(ctx).edit().putInt("pre_alert_minutes", Math.max(0, Math.min(60, minutes))).apply();
    }

    public static int getHijriOffset(Context ctx) {
        return prefs(ctx).getInt("hijri_offset", 0);
    }

    public static void setHijriOffset(Context ctx, int offset) {
        int clamped = Math.max(-2, Math.min(2, offset));
        prefs(ctx).edit().putInt("hijri_offset", clamped).apply();
    }

    public static double getLat(Context ctx) {
        return prefs(ctx).getFloat("loc_lat", DEFAULT_LAT);
    }

    public static double getLng(Context ctx) {
        return prefs(ctx).getFloat("loc_lng", DEFAULT_LNG);
    }

    public static String getCity(Context ctx) {
        return prefs(ctx).getString("loc_city", DEFAULT_CITY);
    }

    public static void setLocation(Context ctx, double lat, double lng, String city) {
        prefs(ctx).edit()
            .putFloat("loc_lat", (float) lat)
            .putFloat("loc_lng", (float) lng)
            .putString("loc_city", city != null && !city.isEmpty() ? city : DEFAULT_CITY)
            .apply();
    }

    /**
     * Best-effort refresh using Android's last known GPS/Network location when permission is granted.
     */
    public static boolean refreshFromLastKnownLocation(Context ctx) {
        boolean fine = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean coarse = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!fine && !coarse) return false;

        try {
            LocationManager lm = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
            if (lm == null) return false;

            Location best = null;
            for (String provider : lm.getProviders(true)) {
                Location loc = lm.getLastKnownLocation(provider);
                if (loc != null && (best == null || loc.getAccuracy() < best.getAccuracy())) {
                    best = loc;
                }
            }
            if (best == null) return false;

            String city = getCity(ctx);
            try {
                Geocoder geocoder = new Geocoder(ctx, new Locale("th", "TH"));
                List<Address> list = geocoder.getFromLocation(best.getLatitude(), best.getLongitude(), 1);
                if (list != null && !list.isEmpty()) {
                    Address a = list.get(0);
                    String label = a.getAdminArea() != null ? a.getAdminArea() : a.getLocality();
                    if (label != null && !label.trim().isEmpty()) {
                        city = label.trim();
                    }
                }
            } catch (Exception ignored) {
                // Reverse geocoding can fail offline; coordinates still update accurately
            }
            setLocation(ctx, best.getLatitude(), best.getLongitude(), city);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    public static int getAdhkarIndex(Context ctx) {
        return prefs(ctx).getInt("adhkar_index", 0);
    }

    public static void setAdhkarIndex(Context ctx, int idx) {
        prefs(ctx).edit().putInt("adhkar_index", idx).putInt("adhkar_count", 0).commit();
    }

    public static String getAdhkarEdition(Context ctx) {
        return prefs(ctx).getString("adhkar_edition", "hisn");
    }

    public static void setAdhkarEdition(Context ctx, String editionId) {
        prefs(ctx).edit()
            .putString("adhkar_edition", editionId)
            .putInt("adhkar_index", 0)
            .putInt("adhkar_count", 0)
            .commit();
    }

    public static int getAdhkarCount(Context ctx) {
        return prefs(ctx).getInt("adhkar_count", 0);
    }

    public static void setAdhkarCount(Context ctx, int count) {
        prefs(ctx).edit().putInt("adhkar_count", count).commit();
    }

    public static boolean isAdhkarShowThai(Context ctx) {
        return prefs(ctx).getBoolean("adhkar_show_thai", true);
    }

    public static void setAdhkarShowThai(Context ctx, boolean show) {
        prefs(ctx).edit().putBoolean("adhkar_show_thai", show).commit();
    }

    public static int getDuaIndex(Context ctx) {
        return prefs(ctx).getInt("dua_index", 0);
    }

    public static void setDuaIndex(Context ctx, int idx) {
        prefs(ctx).edit().putInt("dua_index", idx).apply();
    }

    // --- Reading Streak Widget sync ---
    public static void setReadingStats(Context ctx, int streakCount, String bookTitle, int pageNum) {
        prefs(ctx).edit()
            .putInt("reading_streak", Math.max(0, streakCount))
            .putString("reading_book_title", bookTitle != null ? bookTitle : "")
            .putInt("reading_book_page", Math.max(0, pageNum))
            .apply();
    }

    public static int getReadingStreak(Context ctx) {
        return prefs(ctx).getInt("reading_streak", 0);
    }

    public static String getReadingBookTitle(Context ctx) {
        return prefs(ctx).getString("reading_book_title", "");
    }

    public static int getReadingBookPage(Context ctx) {
        return prefs(ctx).getInt("reading_book_page", 0);
    }

    // --- Live Feed Widget cache ---
    public static void setFeedCache(Context ctx, String json) {
        prefs(ctx).edit().putString("feed_cache_json", json != null ? json : "").apply();
    }

    public static String getFeedCache(Context ctx) {
        return prefs(ctx).getString("feed_cache_json", "");
    }

    // --- Tasbih (Dhikr Counter) Widget ---
    public static int getTasbihPhraseIndex(Context ctx) {
        return prefs(ctx).getInt("tasbih_phrase_idx", 0);
    }

    public static void setTasbihPhraseIndex(Context ctx, int idx) {
        prefs(ctx).edit().putInt("tasbih_phrase_idx", idx).putInt("tasbih_count", 0).apply();
    }

    public static int getTasbihCount(Context ctx) {
        return prefs(ctx).getInt("tasbih_count", 0);
    }

    public static void setTasbihCount(Context ctx, int count) {
        prefs(ctx).edit().putInt("tasbih_count", Math.max(0, count)).apply();
    }

    public static int getTasbihRounds(Context ctx) {
        return prefs(ctx).getInt("tasbih_rounds", 0);
    }

    public static void setTasbihRounds(Context ctx, int rounds) {
        prefs(ctx).edit().putInt("tasbih_rounds", Math.max(0, rounds)).apply();
    }

    /** 0 = use phrase default (33 or 100); > 0 = user-configured custom target count. */
    public static int getTasbihCustomTarget(Context ctx) {
        return prefs(ctx).getInt("tasbih_custom_target", 0);
    }

    public static void setTasbihCustomTarget(Context ctx, int target) {
        int clamped = Math.max(0, Math.min(9999, target));
        prefs(ctx).edit().putInt("tasbih_custom_target", clamped).apply();
    }

    // --- Custom Worship / Qada Fasting Habit Counter Widget ---
    public static String getHabitTitle(Context ctx) {
        return prefs(ctx).getString("habit_title", "ถือศีลอดชด");
    }

    public static int getHabitCount(Context ctx) {
        return prefs(ctx).getInt("habit_count", 0);
    }

    public static int getHabitTarget(Context ctx) {
        return prefs(ctx).getInt("habit_target", 6);
    }

    public static void setHabitConfig(Context ctx, String title, int target) {
        String clean = (title != null && !title.trim().isEmpty()) ? title.trim() : "ถือศีลอดชด";
        prefs(ctx).edit()
            .putString("habit_title", clean)
            .putInt("habit_target", Math.max(0, target))
            .apply();
    }

    public static void setHabitCount(Context ctx, int count) {
        prefs(ctx).edit().putInt("habit_count", Math.max(0, count)).apply();
    }
}
