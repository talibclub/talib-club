package org.talibclub.app.widgets;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.widget.TextView;
import android.widget.Toast;

import org.talibclub.app.R;

/**
 * Standalone Native Qibla Compass screen opened directly from the Prayer Home Screen Widgets.
 * Uses Android hardware rotation/magnetic sensors at 60fps with zero dependency on the web app UI.
 */
public class QiblaCompassActivity extends Activity implements SensorEventListener {

    private SensorManager sensorManager;
    private Sensor rotationSensor;
    private Sensor accelSensor;
    private Sensor magnetSensor;

    private final float[] rotMatrix = new float[9];
    private final float[] orientation = new float[3];
    private final float[] lastAccel = new float[3];
    private final float[] lastMagnet = new float[3];
    private boolean hasAccel = false;
    private boolean hasMagnet = false;

    private float currentAzimuth = 0f;
    private int qiblaBearing = 287;
    private boolean wasAligned = false;

    private QiblaCompassView compassView;
    private TextView statusView;
    private TextView subtitleView;
    private TextView qiblaDegView;
    private TextView headingDegView;
    private TextView nextPrayerView;
    private TextView prayerRowView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_qibla_compass);

        compassView = findViewById(R.id.qc_compass);
        statusView = findViewById(R.id.qc_status);
        subtitleView = findViewById(R.id.qc_subtitle);
        qiblaDegView = findViewById(R.id.qc_qibla_deg);
        headingDegView = findViewById(R.id.qc_heading_deg);
        nextPrayerView = findViewById(R.id.qc_next_prayer);
        prayerRowView = findViewById(R.id.qc_prayer_row);

        findViewById(R.id.qc_close_btn).setOnClickListener(v -> finish());
        findViewById(R.id.qc_settings_btn).setOnClickListener(v -> {
            startActivity(new Intent(this, WidgetConfigActivity.class));
        });
        findViewById(R.id.qc_gps_btn).setOnClickListener(v -> {
            WidgetPrefs.refreshFromLastKnownLocation(this);
            AdhanScheduler.scheduleNextPrayer(this);
            PrayerWidgetWideProvider.updateAll(this);
            PrayerWidgetCompactProvider.updateAll(this);
            refreshLocationAndTimes();
            Toast.makeText(this, "อัปเดตตำแหน่ง GPS และทิศกิบลัตแล้ว", Toast.LENGTH_SHORT).show();
        });

        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            rotationSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
            accelSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            magnetSensor = sensorManager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD);
        }

        WidgetPrefs.refreshFromLastKnownLocation(this);
        refreshLocationAndTimes();
    }

    private void refreshLocationAndTimes() {
        double lat = WidgetPrefs.getLat(this);
        double lng = WidgetPrefs.getLng(this);
        String city = WidgetPrefs.getCity(this);
        String hijri = PrayerTimeCalculator.formatHijriDateTh(WidgetPrefs.getHijriOffset(this), lat, lng);
        qiblaBearing = PrayerTimeCalculator.calculateQiblaBearing(lat, lng);
        PrayerTimeCalculator.DayTimes dt = PrayerTimeCalculator.calculateForToday(lat, lng);

        subtitleView.setText(city + " · " + hijri);
        qiblaDegView.setText(qiblaBearing + "°");
        nextPrayerView.setText("เวลาละหมาดถัดไป: " + PrayerTimeCalculator.PRAYER_NAMES_TH[dt.nextIndex]
            + " (" + PrayerTimeCalculator.formatMinutes(dt.minutes[dt.nextIndex]) + ")");
        prayerRowView.setText(
            "ฟัจญ์ริ " + PrayerTimeCalculator.formatMinutes(dt.minutes[0])
            + "  ·  ซุฮ์ริ " + PrayerTimeCalculator.formatMinutes(dt.minutes[1])
            + "  ·  อัศริ " + PrayerTimeCalculator.formatMinutes(dt.minutes[2]) + "\n"
            + "มัฆริบ " + PrayerTimeCalculator.formatMinutes(dt.minutes[3])
            + "  ·  อิชาอ์ " + PrayerTimeCalculator.formatMinutes(dt.minutes[4])
        );
        compassView.updateAngles(currentAzimuth, qiblaBearing, false);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (sensorManager == null) return;
        if (rotationSensor != null) {
            sensorManager.registerListener(this, rotationSensor, SensorManager.SENSOR_DELAY_UI);
        } else if (accelSensor != null && magnetSensor != null) {
            sensorManager.registerListener(this, accelSensor, SensorManager.SENSOR_DELAY_UI);
            sensorManager.registerListener(this, magnetSensor, SensorManager.SENSOR_DELAY_UI);
        } else {
            statusView.setText("อุปกรณ์นี้ไม่มีเซนเซอร์เข็มทิศ (ทิศกิบลัต " + qiblaBearing + "°)");
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (sensorManager != null) {
            sensorManager.unregisterListener(this);
        }
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        float rawAzimuth;
        if (event.sensor.getType() == Sensor.TYPE_ROTATION_VECTOR) {
            SensorManager.getRotationMatrixFromVector(rotMatrix, event.values);
            SensorManager.getOrientation(rotMatrix, orientation);
            rawAzimuth = (float) ((Math.toDegrees(orientation[0]) + 360.0) % 360.0);
        } else if (event.sensor.getType() == Sensor.TYPE_ACCELEROMETER) {
            System.arraycopy(event.values, 0, lastAccel, 0, 3);
            hasAccel = true;
            if (!hasMagnet) return;
            if (!SensorManager.getRotationMatrix(rotMatrix, null, lastAccel, lastMagnet)) return;
            SensorManager.getOrientation(rotMatrix, orientation);
            rawAzimuth = (float) ((Math.toDegrees(orientation[0]) + 360.0) % 360.0);
        } else if (event.sensor.getType() == Sensor.TYPE_MAGNETIC_FIELD) {
            System.arraycopy(event.values, 0, lastMagnet, 0, 3);
            hasMagnet = true;
            if (!hasAccel) return;
            if (!SensorManager.getRotationMatrix(rotMatrix, null, lastAccel, lastMagnet)) return;
            SensorManager.getOrientation(rotMatrix, orientation);
            rawAzimuth = (float) ((Math.toDegrees(orientation[0]) + 360.0) % 360.0);
        } else {
            return;
        }

        // Smooth circular low-pass filter
        float delta = ((rawAzimuth - currentAzimuth + 540f) % 360f) - 180f;
        currentAzimuth = (currentAzimuth + 0.18f * delta + 360f) % 360f;

        float diffToQibla = Math.abs(((qiblaBearing - currentAzimuth + 540f) % 360f) - 180f);
        boolean aligned = diffToQibla <= 4.5f;

        if (aligned && !wasAligned) {
            triggerAlignmentTick();
        }
        wasAligned = aligned;

        compassView.updateAngles(currentAzimuth, qiblaBearing, aligned);
        headingDegView.setText(Math.round(currentAzimuth) + "°");

        if (aligned) {
            statusView.setText("ตรงทิศกิบลัตแล้ว (" + qiblaBearing + "°)");
            statusView.setBackgroundResource(R.drawable.widget_btn_primary);
            statusView.setTextColor(Color.WHITE);
        } else {
            float signed = ((qiblaBearing - currentAzimuth + 540f) % 360f) - 180f;
            String dirHint = signed > 0 ? "หมุนขวาอีก " + Math.round(Math.abs(signed)) + "°" : "หมุนซ้ายอีก " + Math.round(Math.abs(signed)) + "°";
            statusView.setText(dirHint + " เพื่อตรงทิศกิบลัต");
            statusView.setBackgroundResource(R.drawable.widget_pill_light);
            statusView.setTextColor(Color.parseColor("#0F6E56"));
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    private void triggerAlignmentTick() {
        try {
            Vibrator vib = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vib == null || !vib.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vib.vibrate(VibrationEffect.createOneShot(35, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                vib.vibrate(35);
            }
        } catch (Exception ignored) {}
    }
}
