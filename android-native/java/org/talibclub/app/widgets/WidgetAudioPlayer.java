package org.talibclub.app.widgets;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Fast, cached audio controller for Home Screen Widgets (Adhkar & Duas).
 * - Downloads small Hisn al-Muslim MP3 files to local cache on a background thread
 *   (starts in <1s on first play, instant <0.05s on replay & offline).
 * - Supports continuous Adhkar playlist playback: recites each dhikr according to its
 *   required count (up to 10x; 1x for 100x tasbih), auto-increments the widget counter,
 *   prefetches the next MP3 in background, and auto-advances until the end of the edition.
 */
public final class WidgetAudioPlayer {

    private static final ExecutorService IO_EXECUTOR = Executors.newSingleThreadExecutor();
    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());
    private static final String ADHKAR_KEY_PREFIX = "adhkar_playlist:";

    private static MediaPlayer mediaPlayer;
    private static TextToSpeech tts;
    private static String currentKey = null;
    private static long sessionToken = 0L;
    private static Runnable pendingStep = null;

    private WidgetAudioPlayer() {}

    public static synchronized boolean isPlayingKey(String key) {
        return key != null && key.equals(currentKey);
    }

    public static synchronized boolean isAdhkarPlaying() {
        return currentKey != null && currentKey.startsWith(ADHKAR_KEY_PREFIX);
    }

    public static synchronized void stop(Context context) {
        sessionToken++;
        currentKey = null;
        if (pendingStep != null) {
            MAIN_HANDLER.removeCallbacks(pendingStep);
            pendingStep = null;
        }
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
            } catch (Exception ignored) {}
            try {
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }
        if (tts != null) {
            try {
                tts.stop();
            } catch (Exception ignored) {}
        }
        refreshWidgets(context);
    }

    /** Single-item toggle (used by Daily Dua widget). */
    public static synchronized void toggle(Context context, String key, String audioUrl, String arabicFallback) {
        Context appCtx = context.getApplicationContext();
        if (key != null && key.equals(currentKey)) {
            stop(appCtx);
            return;
        }
        stop(appCtx);
        final long token = ++sessionToken;
        currentKey = key;
        refreshWidgets(appCtx);

        playSingleItem(appCtx, token, key, audioUrl, arabicFallback, () -> stopIfToken(appCtx, token));
    }

    /** Continuous playlist toggle for Morning/Evening Adhkar widgets (plays through all remaining adhkar). */
    public static synchronized void toggleAdhkarPlaylist(Context context, boolean morning, String edition, int startIdx) {
        Context appCtx = context.getApplicationContext();
        if (isAdhkarPlaying()) {
            stop(appCtx);
            return;
        }
        stop(appCtx);
        List<AdhkarDataStore.AdhkarItem> list = AdhkarDataStore.getAdhkarList(appCtx, morning, edition);
        if (list == null || list.isEmpty()) return;

        int safeIdx = Math.floorMod(startIdx, list.size());
        final long token = ++sessionToken;
        currentKey = ADHKAR_KEY_PREFIX + (morning ? "m:" : "e:") + edition;
        refreshWidgets(appCtx);

        playAdhkarStep(appCtx, token, list, safeIdx, 1);
    }

    private static void playAdhkarStep(
        final Context appCtx,
        final long token,
        final List<AdhkarDataStore.AdhkarItem> list,
        final int idx,
        final int roundNum
    ) {
        synchronized (WidgetAudioPlayer.class) {
            if (token != sessionToken || idx < 0 || idx >= list.size()) {
                stopIfToken(appCtx, token);
                return;
            }
        }

        final AdhkarDataStore.AdhkarItem item = list.get(idx);
        final int target = Math.max(1, item.count);
        // Repeat exact count for <=10x adhkar (e.g. 3x, 4x, 7x), and 1x for 100x tasbih so playlist flows smoothly
        final int totalRounds = target <= 10 ? target : 1;

        // Prefetch next dhikr MP3 in background while current one plays
        if (idx + 1 < list.size()) {
            final String nextAudio = list.get(idx + 1).audio;
            if (nextAudio != null && !nextAudio.trim().isEmpty()) {
                IO_EXECUTOR.execute(() -> {
                    File nextFile = resolveCachedFile(appCtx, nextAudio.trim());
                    if (nextFile != null && (!nextFile.exists() || nextFile.length() <= 1024)) {
                        downloadToCache(nextAudio.trim(), nextFile);
                    }
                });
            }
        }

        final String stepKey = ADHKAR_KEY_PREFIX + idx + ":" + roundNum;
        playSingleItem(appCtx, token, stepKey, item.audio, item.ar, () -> {
            synchronized (WidgetAudioPlayer.class) {
                if (token != sessionToken) return;
            }
            if (roundNum < totalRounds) {
                int curCount = WidgetPrefs.getAdhkarCount(appCtx);
                if (curCount < target) {
                    WidgetPrefs.setAdhkarCount(appCtx, curCount + 1);
                    refreshWidgets(appCtx);
                }
                scheduleStep(token, 550L, () -> playAdhkarStep(appCtx, token, list, idx, roundNum + 1));
            } else if (idx + 1 < list.size()) {
                WidgetPrefs.setAdhkarIndex(appCtx, idx + 1);
                refreshWidgets(appCtx);
                scheduleStep(token, 850L, () -> playAdhkarStep(appCtx, token, list, idx + 1, 1));
            } else {
                // Reached end of all adhkar
                WidgetPrefs.setAdhkarCount(appCtx, target);
                stopIfToken(appCtx, token);
            }
        });
    }

    private static synchronized void scheduleStep(final long token, long delayMs, final Runnable action) {
        if (token != sessionToken) return;
        if (pendingStep != null) MAIN_HANDLER.removeCallbacks(pendingStep);
        pendingStep = () -> {
            synchronized (WidgetAudioPlayer.class) {
                pendingStep = null;
                if (token != sessionToken) return;
            }
            action.run();
        };
        MAIN_HANDLER.postDelayed(pendingStep, delayMs);
    }

    private static synchronized void stopIfToken(Context appCtx, long token) {
        if (token == sessionToken) {
            stop(appCtx);
        }
    }

    private static synchronized boolean isTokenActive(long token) {
        return token == sessionToken && currentKey != null;
    }

    private static void playSingleItem(
        final Context appCtx,
        final long token,
        final String utteranceId,
        final String audioUrl,
        final String arabicFallback,
        final Runnable onFinished
    ) {
        if (audioUrl != null && !audioUrl.trim().isEmpty()) {
            final String cleanUrl = audioUrl.trim();
            IO_EXECUTOR.execute(() -> {
                if (!isTokenActive(token)) return;
                File cachedFile = resolveCachedFile(appCtx, cleanUrl);
                if (cachedFile != null && cachedFile.exists() && cachedFile.length() > 1024) {
                    playLocalFile(appCtx, token, utteranceId, cachedFile, arabicFallback, onFinished);
                    return;
                }
                File downloaded = downloadToCache(cleanUrl, cachedFile);
                if (!isTokenActive(token)) return;
                if (downloaded != null && downloaded.exists() && downloaded.length() > 1024) {
                    playLocalFile(appCtx, token, utteranceId, downloaded, arabicFallback, onFinished);
                } else {
                    speakFallback(appCtx, token, utteranceId, arabicFallback, onFinished);
                }
            });
        } else {
            speakFallback(appCtx, token, utteranceId, arabicFallback, onFinished);
        }
    }

    private static File resolveCachedFile(Context appCtx, String urlStr) {
        try {
            File dir = new File(appCtx.getCacheDir(), "widget_audio");
            if (!dir.exists()) dir.mkdirs();
            MessageDigest md = MessageDigest.getInstance("MD5");
            byte[] digest = md.digest(urlStr.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) sb.append(String.format(Locale.US, "%02x", b));
            return new File(dir, sb.toString() + ".mp3");
        } catch (Exception e) {
            return null;
        }
    }

    private static File downloadToCache(String urlStr, File target) {
        if (target == null) return null;
        File tmp = new File(target.getParentFile(), target.getName() + ".tmp");
        HttpURLConnection conn = null;
        try {
            String currentUrl = urlStr;
            for (int redirects = 0; redirects < 4; redirects++) {
                conn = (HttpURLConnection) new URL(currentUrl).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(7000);
                conn.setRequestProperty("User-Agent", "TalibClub-Android/1.6");
                int code = conn.getResponseCode();
                if (code == HttpURLConnection.HTTP_MOVED_PERM || code == HttpURLConnection.HTTP_MOVED_TEMP || code == 307 || code == 308) {
                    String loc = conn.getHeaderField("Location");
                    conn.disconnect();
                    if (loc == null || loc.isEmpty()) return null;
                    currentUrl = loc;
                    continue;
                }
                if (code != HttpURLConnection.HTTP_OK) {
                    conn.disconnect();
                    return null;
                }
                try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(tmp)) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                    out.flush();
                }
                conn.disconnect();
                if (tmp.length() > 1024 && tmp.renameTo(target)) {
                    return target;
                }
                if (tmp.exists()) tmp.delete();
                return null;
            }
        } catch (Exception ignored) {
            if (tmp.exists()) tmp.delete();
        } finally {
            if (conn != null) {
                try { conn.disconnect(); } catch (Exception ignored) {}
            }
        }
        return null;
    }

    private static void playLocalFile(
        final Context appCtx,
        final long token,
        final String utteranceId,
        final File file,
        final String arabicFallback,
        final Runnable onFinished
    ) {
        synchronized (WidgetAudioPlayer.class) {
            if (!isTokenActive(token)) return;
            if (mediaPlayer != null) {
                try { mediaPlayer.release(); } catch (Exception ignored) {}
                mediaPlayer = null;
            }
            try {
                MediaPlayer mp = new MediaPlayer();
                mp.setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                );
                mp.setDataSource(file.getAbsolutePath());
                mp.setOnCompletionListener(player -> {
                    synchronized (WidgetAudioPlayer.class) {
                        if (mediaPlayer == player) {
                            try { player.release(); } catch (Exception ignored) {}
                            mediaPlayer = null;
                        }
                    }
                    if (isTokenActive(token) && onFinished != null) {
                        onFinished.run();
                    }
                });
                mp.setOnErrorListener((player, what, extra) -> {
                    synchronized (WidgetAudioPlayer.class) {
                        if (mediaPlayer == player) {
                            try { player.release(); } catch (Exception ignored) {}
                            mediaPlayer = null;
                        }
                    }
                    if (file.exists()) file.delete();
                    if (isTokenActive(token)) {
                        speakFallback(appCtx, token, utteranceId, arabicFallback, onFinished);
                    }
                    return true;
                });
                mp.prepare();
                mediaPlayer = mp;
                mp.start();
            } catch (Exception e) {
                if (file.exists()) file.delete();
                speakFallback(appCtx, token, utteranceId, arabicFallback, onFinished);
            }
        }
    }

    private static void speakFallback(
        final Context appCtx,
        final long token,
        final String utteranceId,
        final String arabicText,
        final Runnable onFinished
    ) {
        if (!isTokenActive(token)) return;
        if (arabicText == null || arabicText.trim().isEmpty()) {
            if (onFinished != null) onFinished.run();
            return;
        }
        final UtteranceProgressListener listener = new UtteranceProgressListener() {
            @Override public void onStart(String id) {}
            @Override public void onDone(String id) {
                if (isTokenActive(token) && onFinished != null) onFinished.run();
            }
            @Override public void onError(String id) {
                if (isTokenActive(token) && onFinished != null) onFinished.run();
            }
        };

        synchronized (WidgetAudioPlayer.class) {
            if (tts != null) {
                try {
                    tts.setLanguage(new Locale("ar"));
                    tts.setSpeechRate(0.9f);
                    tts.setOnUtteranceProgressListener(listener);
                    tts.speak(arabicText, TextToSpeech.QUEUE_FLUSH, null, utteranceId);
                    return;
                } catch (Exception ignored) {}
            }
        }
        tts = new TextToSpeech(appCtx, status -> {
            synchronized (WidgetAudioPlayer.class) {
                if (status != TextToSpeech.SUCCESS || !isTokenActive(token)) {
                    stopIfToken(appCtx, token);
                    return;
                }
                try {
                    tts.setLanguage(new Locale("ar"));
                    tts.setSpeechRate(0.9f);
                    tts.setOnUtteranceProgressListener(listener);
                    tts.speak(arabicText, TextToSpeech.QUEUE_FLUSH, null, utteranceId);
                } catch (Exception ignored) {
                    stopIfToken(appCtx, token);
                }
            }
        });
    }

    private static void refreshWidgets(Context ctx) {
        try { AdhkarWidgetProvider.updateAllStyles(ctx); } catch (Exception ignored) {}
        try { DuaWidgetProvider.updateAll(ctx); } catch (Exception ignored) {}
    }
}
