package org.talibclub.app.widgets;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.util.AttributeSet;
import android.view.View;

/**
 * Smooth 60fps native Qibla compass dial rendered with Canvas.
 * Rotates the compass rose by -azimuth and points the Kaaba needle toward (qiblaBearing - azimuth).
 */
public class QiblaCompassView extends View {

    private float azimuthDeg = 0f;
    private float qiblaDeg = 287f;
    private boolean aligned = false;

    private final Paint ringFillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint ringStrokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint tickPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint cardinalPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint northPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint needlePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint kaabaBoxPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint kaabaBandPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint topPointerPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint centerDotPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path needlePath = new Path();
    private final Path topTriPath = new Path();
    private final RectF kaabaRect = new RectF();

    public QiblaCompassView(Context context) {
        super(context);
        init();
    }

    public QiblaCompassView(Context context, AttributeSet attrs) {
        super(context, attrs);
        init();
    }

    private void init() {
        float dp = getResources().getDisplayMetrics().density;

        ringFillPaint.setStyle(Paint.Style.FILL);
        ringFillPaint.setColor(Color.parseColor("#FFFFFF"));

        ringStrokePaint.setStyle(Paint.Style.STROKE);
        ringStrokePaint.setStrokeWidth(3f * dp);
        ringStrokePaint.setColor(Color.parseColor("#DDE6E1"));

        tickPaint.setStyle(Paint.Style.STROKE);
        tickPaint.setStrokeCap(Paint.Cap.ROUND);
        tickPaint.setColor(Color.parseColor("#9EB0A8"));

        cardinalPaint.setColor(Color.parseColor("#546860"));
        cardinalPaint.setTextSize(14f * dp);
        cardinalPaint.setTextAlign(Paint.Align.CENTER);
        cardinalPaint.setFakeBoldText(true);

        northPaint.setColor(Color.parseColor("#D1493F"));
        northPaint.setTextSize(15f * dp);
        northPaint.setTextAlign(Paint.Align.CENTER);
        northPaint.setFakeBoldText(true);

        needlePaint.setStyle(Paint.Style.FILL);
        needlePaint.setColor(Color.parseColor("#0F6E56"));

        kaabaBoxPaint.setStyle(Paint.Style.FILL);
        kaabaBoxPaint.setColor(Color.parseColor("#18201D"));

        kaabaBandPaint.setStyle(Paint.Style.FILL);
        kaabaBandPaint.setColor(Color.parseColor("#E6B84C"));

        topPointerPaint.setStyle(Paint.Style.FILL);
        topPointerPaint.setColor(Color.parseColor("#0F6E56"));

        centerDotPaint.setStyle(Paint.Style.FILL);
        centerDotPaint.setColor(Color.parseColor("#0F6E56"));
    }

    public void updateAngles(float azimuth, float qibla, boolean isAligned) {
        this.azimuthDeg = azimuth;
        this.qiblaDeg = qibla;
        this.aligned = isAligned;
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float w = getWidth();
        float h = getHeight();
        float cx = w / 2f;
        float cy = h / 2f;
        float dp = getResources().getDisplayMetrics().density;
        float radius = Math.min(cx, cy) - 18f * dp;
        if (radius <= 0f) return;

        // Top fixed phone-heading triangle indicator
        topPointerPaint.setColor(aligned ? Color.parseColor("#0B8A68") : Color.parseColor("#9EB0A8"));
        topTriPath.reset();
        float triY = cy - radius - 14f * dp;
        topTriPath.moveTo(cx, triY + 10f * dp);
        topTriPath.lineTo(cx - 7f * dp, triY);
        topTriPath.lineTo(cx + 7f * dp, triY);
        topTriPath.close();
        canvas.drawPath(topTriPath, topPointerPaint);

        // Outer compass face
        ringFillPaint.setColor(aligned ? Color.parseColor("#EEFAF5") : Color.parseColor("#FFFFFF"));
        ringStrokePaint.setColor(aligned ? Color.parseColor("#0F6E56") : Color.parseColor("#DDE6E1"));
        ringStrokePaint.setStrokeWidth((aligned ? 4f : 2.5f) * dp);
        canvas.drawCircle(cx, cy, radius, ringFillPaint);
        canvas.drawCircle(cx, cy, radius, ringStrokePaint);

        // Rotating compass rose (-azimuth)
        canvas.save();
        canvas.rotate(-azimuthDeg, cx, cy);

        for (int deg = 0; deg < 360; deg += 15) {
            boolean major = (deg % 90 == 0);
            boolean mid = (deg % 45 == 0);
            float inner = radius - (major ? 14f : (mid ? 10f : 6f)) * dp;
            float outer = radius - 3f * dp;
            tickPaint.setStrokeWidth((major ? 2.4f : 1.2f) * dp);
            tickPaint.setColor(deg == 0 ? Color.parseColor("#D1493F") : Color.parseColor("#B5C4BD"));
            double rad = Math.toRadians(deg - 90);
            float x1 = cx + (float) Math.cos(rad) * inner;
            float y1 = cy + (float) Math.sin(rad) * inner;
            float x2 = cx + (float) Math.cos(rad) * outer;
            float y2 = cy + (float) Math.sin(rad) * outer;
            canvas.drawLine(x1, y1, x2, y2, tickPaint);
        }

        float labelR = radius - 28f * dp;
        drawCardinal(canvas, "N", cx, cy - labelR, northPaint);
        drawCardinal(canvas, "E", cx + labelR, cy, cardinalPaint);
        drawCardinal(canvas, "S", cx, cy + labelR, cardinalPaint);
        drawCardinal(canvas, "W", cx - labelR, cy, cardinalPaint);
        canvas.restore();

        // Rotating Qibla needle (qiblaDeg - azimuthDeg)
        canvas.save();
        canvas.rotate(qiblaDeg - azimuthDeg, cx, cy);

        needlePaint.setColor(aligned ? Color.parseColor("#0B8A68") : Color.parseColor("#0F6E56"));
        needlePath.reset();
        float tipY = cy - radius + 34f * dp;
        needlePath.moveTo(cx, tipY);
        needlePath.lineTo(cx - 10f * dp, cy + 12f * dp);
        needlePath.lineTo(cx, cy + 4f * dp);
        needlePath.lineTo(cx + 10f * dp, cy + 12f * dp);
        needlePath.close();
        canvas.drawPath(needlePath, needlePaint);

        // Minimal Kaaba icon near the Qibla tip
        float kSize = 18f * dp;
        float ky = cy - radius + 14f * dp;
        kaabaRect.set(cx - kSize / 2f, ky - kSize / 2f, cx + kSize / 2f, ky + kSize / 2f);
        canvas.drawRoundRect(kaabaRect, 3f * dp, 3f * dp, kaabaBoxPaint);
        canvas.drawRect(kaabaRect.left + 1.5f * dp, kaabaRect.top + 4.5f * dp, kaabaRect.right - 1.5f * dp, kaabaRect.top + 7f * dp, kaabaBandPaint);

        canvas.restore();

        // Center pivot
        centerDotPaint.setColor(Color.parseColor("#FFFFFF"));
        canvas.drawCircle(cx, cy, 8f * dp, centerDotPaint);
        centerDotPaint.setColor(aligned ? Color.parseColor("#0B8A68") : Color.parseColor("#0F6E56"));
        canvas.drawCircle(cx, cy, 5f * dp, centerDotPaint);
    }

    private void drawCardinal(Canvas canvas, String text, float x, float y, Paint p) {
        Paint.FontMetrics fm = p.getFontMetrics();
        float baseline = y - (fm.ascent + fm.descent) / 2f;
        canvas.drawText(text, x, baseline, p);
    }
}
