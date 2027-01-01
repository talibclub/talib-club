package org.talibclub.app.widgets;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;

/**
 * Hardware-crisp anti-aliased Canvas renderer for Talib Club flagship Android widgets:
 * - Dynamic 5-Prayer Celestial Horizon (sky gradient + stars + solar/lunar orbit + layered dunes)
 * - 33-Bead Radial Chronograph Misbaha (Tasbih)
 * - Adaptive Segmented Arc (Habit / Shawwal / 30 Juz)
 * - Circular Counter Ring (Adhkar Ring Focus)
 * - 7-Day Weekly Reading Activity Bars (Reading Streak)
 * - Subtle Illuminated Mihrab Arch Watermark (Daily Dua)
 */
public final class WidgetCanvasRenderer {

    private WidgetCanvasRenderer() {}

    /**
     * Renders the Celestial Horizon backdrop matching the active prayer phase:
     * phaseIdx: 0=Fajr, 1=Dhuhr, 2=Asr, 3=Maghrib, 4=Isha
     */
    public static Bitmap renderCelestialBackdrop(int widthPx, int heightPx, int phaseIdx, float cornerPx) {
        int w = Math.max(120, widthPx);
        int h = Math.max(120, heightPx);
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);

        Path clip = new Path();
        clip.addRoundRect(new RectF(0, 0, w, h), cornerPx, cornerPx, Path.Direction.CW);
        c.clipPath(clip);

        int c0, c1, c2, orbColor, hill1, hill2;
        float orbitT;
        boolean night;
        switch (phaseIdx) {
            case 0: // Fajr dawn twilight
                c0 = Color.parseColor("#121836");
                c1 = Color.parseColor("#2C2959");
                c2 = Color.parseColor("#7C526B");
                orbColor = Color.parseColor("#FDE68A");
                hill1 = Color.argb(108, 10, 12, 28);
                hill2 = Color.argb(158, 8, 10, 24);
                orbitT = 0.18f;
                night = true;
                break;
            case 1: // Dhuhr luminous emerald-teal
                c0 = Color.parseColor("#0A4A43");
                c1 = Color.parseColor("#127164");
                c2 = Color.parseColor("#349F8A");
                orbColor = Color.parseColor("#FEF08A");
                hill1 = Color.argb(88, 6, 44, 38);
                hill2 = Color.argb(132, 5, 32, 28);
                orbitT = 0.48f;
                night = false;
                break;
            case 2: // Asr warm desert amber
                c0 = Color.parseColor("#3D2B1F");
                c1 = Color.parseColor("#865534");
                c2 = Color.parseColor("#D49451");
                orbColor = Color.parseColor("#FDE047");
                hill1 = Color.argb(96, 38, 22, 12);
                hill2 = Color.argb(148, 26, 14, 8);
                orbitT = 0.72f;
                night = false;
                break;
            case 3: // Maghrib sunset copper-violet
                c0 = Color.parseColor("#161430");
                c1 = Color.parseColor("#4E2744");
                c2 = Color.parseColor("#B25742");
                orbColor = Color.parseColor("#FED7AA");
                hill1 = Color.argb(112, 18, 12, 26);
                hill2 = Color.argb(166, 12, 8, 20);
                orbitT = 0.86f;
                night = true;
                break;
            default: // Isha serene midnight emerald
                c0 = Color.parseColor("#061014");
                c1 = Color.parseColor("#0C2326");
                c2 = Color.parseColor("#133B37");
                orbColor = Color.parseColor("#E2E8F0");
                hill1 = Color.argb(122, 4, 12, 14);
                hill2 = Color.argb(184, 3, 8, 10);
                orbitT = 0.93f;
                night = true;
                break;
        }

        // 1. Sky gradient
        Paint skyPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        skyPaint.setShader(new LinearGradient(0, 0, w * 0.45f, h,
            new int[] { c0, c1, c2 }, new float[] { 0f, 0.52f, 1f }, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, w, h, skyPaint);

        // 2. Delicate night stars
        if (night) {
            Paint starPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            starPaint.setColor(Color.WHITE);
            float[][] stars = {
                { 0.16f, 0.20f, 2.2f, 165 },
                { 0.33f, 0.13f, 1.8f, 130 },
                { 0.66f, 0.17f, 2.5f, 180 },
                { 0.82f, 0.24f, 1.9f, 145 },
                { 0.52f, 0.11f, 1.5f, 115 }
            };
            for (float[] s : stars) {
                starPaint.setAlpha((int) s[3]);
                c.drawCircle(w * s[0], h * s[1], s[2], starPaint);
            }
        }

        // 3. Dotted celestial solar/lunar orbit arc
        float p0x = w * 0.09f, p0y = h * 0.66f;
        float p1x = w * 0.50f, p1y = h * 0.09f;
        float p2x = w * 0.91f, p2y = h * 0.66f;

        Path orbit = new Path();
        orbit.moveTo(p0x, p0y);
        orbit.quadTo(p1x, p1y, p2x, p2y);
        Paint orbitPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        orbitPaint.setStyle(Paint.Style.STROKE);
        orbitPaint.setColor(Color.argb(56, 255, 255, 255));
        orbitPaint.setStrokeWidth(Math.max(2f, w * 0.003f));
        orbitPaint.setPathEffect(new DashPathEffect(new float[] { 6f, 10f }, 0f));
        c.drawPath(orbit, orbitPaint);

        // 4. Glowing sun / moon orb on exact point of the bezier arc
        float u = 1f - orbitT;
        float ox = u * u * p0x + 2f * u * orbitT * p1x + orbitT * orbitT * p2x;
        float oy = u * u * p0y + 2f * u * orbitT * p1y + orbitT * orbitT * p2y;

        float glowR = Math.min(w, h) * 0.14f;
        Paint glowPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        glowPaint.setShader(new RadialGradient(ox, oy, glowR,
            new int[] { Color.argb(175, Color.red(orbColor), Color.green(orbColor), Color.blue(orbColor)), Color.TRANSPARENT },
            new float[] { 0f, 1f }, Shader.TileMode.CLAMP));
        c.drawCircle(ox, oy, glowR, glowPaint);

        Paint orbPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        orbPaint.setColor(orbColor);
        c.drawCircle(ox, oy, Math.max(5f, Math.min(w, h) * 0.032f), orbPaint);

        // 5. Layered soft dune/mountain horizon silhouettes
        Paint hPaint1 = new Paint(Paint.ANTI_ALIAS_FLAG);
        hPaint1.setColor(hill1);
        Path m1 = new Path();
        m1.moveTo(0, h * 0.76f);
        m1.quadTo(w * 0.26f, h * 0.60f, w * 0.52f, h * 0.71f);
        m1.quadTo(w * 0.78f, h * 0.80f, w, h * 0.67f);
        m1.lineTo(w, h);
        m1.lineTo(0, h);
        m1.close();
        c.drawPath(m1, hPaint1);

        Paint hPaint2 = new Paint(Paint.ANTI_ALIAS_FLAG);
        hPaint2.setColor(hill2);
        Path m2 = new Path();
        m2.moveTo(0, h * 0.84f);
        m2.quadTo(w * 0.34f, h * 0.73f, w * 0.68f, h * 0.81f);
        m2.quadTo(w * 0.86f, h * 0.85f, w, h * 0.78f);
        m2.lineTo(w, h);
        m2.lineTo(0, h);
        m2.close();
        c.drawPath(m2, hPaint2);

        // Subtle glass specular border
        Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        borderPaint.setStyle(Paint.Style.STROKE);
        borderPaint.setColor(Color.argb(48, 255, 255, 255));
        borderPaint.setStrokeWidth(2.2f);
        c.drawRoundRect(new RectF(1.1f, 1.1f, w - 1.1f, h - 1.1f), cornerPx, cornerPx, borderPaint);

        return bmp;
    }

    /**
     * Renders the 33-Bead Radial Chronograph Misbaha (Tasbih) ring.
     */
    public static Bitmap renderTasbihBeads(int sizePx, int count, int target, int accentColor, int offColor) {
        int s = Math.max(120, sizePx);
        Bitmap bmp = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);

        int beads = (target > 0 && target <= 33) ? target : 33;
        int litCount = target > 0 ? Math.min(beads, Math.round((count / (float) target) * beads)) : 0;
        if (count > 0 && litCount == 0) litCount = 1;

        float cx = s / 2f;
        float cy = s / 2f;
        float r = s * 0.42f;
        float baseR = Math.max(2.6f, s * 0.017f);
        float litR = Math.max(3.6f, s * 0.023f);
        float headR = Math.max(5.0f, s * 0.031f);

        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        for (int i = 0; i < beads; i++) {
            double rad = Math.toRadians((i / (double) beads) * 360.0 - 90.0);
            float x = cx + (float) (r * Math.cos(rad));
            float y = cy + (float) (r * Math.sin(rad));
            boolean lit = i < litCount;
            boolean head = (litCount > 0 && i == litCount - 1);
            paint.setColor(lit ? accentColor : offColor);
            c.drawCircle(x, y, head ? headR : (lit ? litR : baseR), paint);
        }
        return bmp;
    }

    /**
     * Renders an adaptive segmented goal arc (curved tiles for target <= 12, radial ticks for 13..36).
     */
    public static Bitmap renderHabitArc(int sizePx, int count, int target, int accentColor, int offColor) {
        int s = Math.max(120, sizePx);
        Bitmap bmp = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);

        int total = target > 0 ? target : 10;
        float cx = s / 2f;
        float cy = s / 2f;
        float stroke = Math.max(8f, s * 0.056f);
        float r = s * 0.40f;

        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.ROUND);

        if (total <= 12) {
            paint.setStrokeWidth(stroke);
            RectF oval = new RectF(cx - r, cy - r, cx + r, cy + r);
            float gapDeg = total <= 6 ? 11f : 7f;
            float segDeg = (360f / total) - gapDeg;
            for (int i = 0; i < total; i++) {
                float start = -90f + i * (360f / total) + (gapDeg / 2f);
                paint.setColor(i < count ? accentColor : offColor);
                c.drawArc(oval, start, Math.max(2f, segDeg), false, paint);
            }
        } else {
            int ticks = Math.min(36, total);
            int litTicks = Math.min(ticks, Math.round((count / (float) total) * ticks));
            paint.setStrokeWidth(Math.max(4f, s * 0.025f));
            float innerR = s * 0.36f;
            float outerR = s * 0.44f;
            for (int i = 0; i < ticks; i++) {
                double rad = Math.toRadians((i / (double) ticks) * 360.0 - 90.0);
                float x1 = cx + (float) (innerR * Math.cos(rad));
                float y1 = cy + (float) (innerR * Math.sin(rad));
                float x2 = cx + (float) (outerR * Math.cos(rad));
                float y2 = cy + (float) (outerR * Math.sin(rad));
                paint.setColor(i < litTicks ? accentColor : offColor);
                c.drawLine(x1, y1, x2, y2, paint);
            }
        }
        return bmp;
    }

    /**
     * Renders a crisp circular progress ring for Adhkar Ring Focus widget (Concept B).
     */
    public static Bitmap renderProgressRing(int sizePx, int count, int target, int accentColor, int trackColor) {
        int s = Math.max(72, sizePx);
        Bitmap bmp = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);

        float stroke = Math.max(6f, s * 0.09f);
        float pad = stroke / 2f + 2f;
        RectF oval = new RectF(pad, pad, s - pad, s - pad);

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(stroke);

        p.setColor(trackColor);
        c.drawArc(oval, 0f, 360f, false, p);

        float ratio = target > 0 ? Math.min(1f, count / (float) target) : 0f;
        if (ratio > 0f) {
            p.setColor(accentColor);
            c.drawArc(oval, -90f, ratio * 360f, false, p);
        }
        return bmp;
    }

    /**
     * Renders 7 rounded vertical weekly activity bars for the Reading Streak widget.
     */
    public static Bitmap renderWeeklyStreakBars(int widthPx, int heightPx, int streakDays, int accentColor, int highlightColor, int offColor) {
        int w = Math.max(160, widthPx);
        int h = Math.max(48, heightPx);
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);

        float colW = w / 7f;
        float barW = Math.max(8f, colW * 0.36f);
        float radius = barW / 2f;
        float[] heights = { 0.56f, 0.80f, 0.46f, 0.92f, 0.70f, 1.0f, 0.24f };
        int litDays = Math.min(6, Math.max(0, streakDays));

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        for (int i = 0; i < 7; i++) {
            float left = i * colW + (colW - barW) / 2f;
            boolean isToday = (i == 5 && litDays > 0);
            boolean isLit = (i < litDays) || isToday;
            float frac = isLit ? heights[i] : 0.22f;
            float barH = Math.max(barW, h * frac);
            float top = h - barH;

            if (isToday) {
                p.setColor(highlightColor);
            } else if (isLit) {
                p.setColor(accentColor);
                p.setAlpha(170 + (i * 14));
            } else {
                p.setColor(offColor);
            }
            c.drawRoundRect(new RectF(left, top, left + barW, h), radius, radius, p);
            p.setAlpha(255);
        }
        return bmp;
    }

    /**
     * Renders a delicate centered Mihrab Arch watermark for the Daily Dua widget.
     */
    public static Bitmap renderMihrabWatermark(int widthPx, int heightPx, int strokeColor) {
        int w = Math.max(200, widthPx);
        int h = Math.max(120, heightPx);
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setColor(strokeColor);

        float cx = w * 0.5f;
        // Outer subtle pointed arch
        p.setAlpha(34);
        p.setStrokeWidth(2.4f);
        Path outer = new Path();
        outer.moveTo(w * 0.30f, h);
        outer.lineTo(w * 0.30f, h * 0.40f);
        outer.quadTo(w * 0.30f, h * 0.16f, cx, h * 0.06f);
        outer.quadTo(w * 0.70f, h * 0.16f, w * 0.70f, h * 0.40f);
        outer.lineTo(w * 0.70f, h);
        c.drawPath(outer, p);

        // Inner finer arch
        p.setAlpha(20);
        p.setStrokeWidth(1.6f);
        Path inner = new Path();
        inner.moveTo(w * 0.35f, h);
        inner.lineTo(w * 0.35f, h * 0.44f);
        inner.quadTo(w * 0.35f, h * 0.24f, cx, h * 0.15f);
        inner.quadTo(w * 0.65f, h * 0.24f, w * 0.65f, h * 0.44f);
        inner.lineTo(w * 0.65f, h);
        c.drawPath(inner, p);

        return bmp;
    }
}
