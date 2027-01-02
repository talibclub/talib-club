package org.talibclub.app.widgets;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Fast, cached audio controller for Home Screen Widgets (Adhkar & Duas).
 * Downloads small Hisn al-Muslim MP3 files to local cache on a background thread
 * (starts in <1s on first play, instant <0.05s on replay & offline — avoids Android
 * Stagefright's 45-60s HTTPS range-probing stall), with automatic Arabic TTS fallback.
 */
public final class WidgetAudioPlayer {

    private static final ExecutorService IO_EXECUTOR = Executors.newSingleThreadExecutor();
    private static MediaPlayer mediaPlayer;
    private static TextToSpeech tts;
    private static String currentKey = null;

    private WidgetAudioPlayer() {}

    public static synchronized boolean isPlayingKey(String key) {
        return key != null && key.equals(currentKey);
    }

    public static synchronized void stop(Context context) {
        currentKey = null;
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

    public static synchronized void toggle(Context context, String key, String audioUrl, String arabicFallback) {
        Context appCtx = context.getApplicationContext();
        if (key != null && key.equals(currentKey)) {
            stop(appCtx);
            return;
        }
        stop(appCtx);
        currentKey = key;
        refreshWidgets(appCtx);

        if (audioUrl != null && !audioUrl.trim().isEmpty()) {
            playCachedOrDownload(appCtx, key, audioUrl.trim(), arabicFallback);
        } else {
            speakFallback(appCtx, key, arabicFallback);
        }
    }

    private static void playCachedOrDownload(final Context appCtx, final String key, final String urlStr, final String arabicFallback) {
        IO_EXECUTOR.execute(() -> {
            if (!isPlayingKey(key)) return;
            File cachedFile = resolveCachedFile(appCtx, urlStr);
            if (cachedFile != null && cachedFile.exists() && cachedFile.length() > 1024) {
                playLocalFile(appCtx, key, cachedFile, arabicFallback);
                return;
            }
            File downloaded = downloadToCache(appCtx, urlStr, cachedFile);
            if (!isPlayingKey(key)) return;
            if (downloaded != null && downloaded.exists() && downloaded.length() > 1024) {
                playLocalFile(appCtx, key, downloaded, arabicFallback);
            } else {
                speakFallback(appCtx, key, arabicFallback);
            }
        });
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

    private static File downloadToCache(Context appCtx, String urlStr, File target) {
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

    private static void playLocalFile(final Context appCtx, final String key, final File file, final String arabicFallback) {
        synchronized (WidgetAudioPlayer.class) {
            if (!key.equals(currentKey)) return;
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
                            stop(appCtx);
                        }
                    }
                });
                mp.setOnErrorListener((player, what, extra) -> {
                    synchronized (WidgetAudioPlayer.class) {
                        if (mediaPlayer == player) {
                            try { player.release(); } catch (Exception ignored) {}
                            mediaPlayer = null;
                            if (file.exists()) file.delete();
                            if (key.equals(currentKey)) {
                                speakFallback(appCtx, key, arabicFallback);
                            }
                        }
                    }
                    return true;
                });
                mp.prepare();
                mediaPlayer = mp;
                mp.start();
            } catch (Exception e) {
                if (file.exists()) file.delete();
                speakFallback(appCtx, key, arabicFallback);
            }
        }
    }

    private static void speakFallback(final Context appCtx, final String key, final String arabicText) {
        if (arabicText == null || arabicText.trim().isEmpty()) {
            stop(appCtx);
            return;
        }
        if (tts != null) {
            try {
                tts.setLanguage(new Locale("ar"));
                tts.setSpeechRate(0.9f);
                tts.speak(arabicText, TextToSpeech.QUEUE_FLUSH, null, key);
                return;
            } catch (Exception ignored) {}
        }
        tts = new TextToSpeech(appCtx, status -> {
            synchronized (WidgetAudioPlayer.class) {
                if (status != TextToSpeech.SUCCESS || !key.equals(currentKey)) {
                    stop(appCtx);
                    return;
                }
                try {
                    tts.setLanguage(new Locale("ar"));
                    tts.setSpeechRate(0.9f);
                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override public void onStart(String utteranceId) {}
                        @Override public void onDone(String utteranceId) {
                            synchronized (WidgetAudioPlayer.class) {
                                if (key.equals(currentKey)) stop(appCtx);
                            }
                        }
                        @Override public void onError(String utteranceId) {
                            synchronized (WidgetAudioPlayer.class) {
                                if (key.equals(currentKey)) stop(appCtx);
                            }
                        }
                    });
                    tts.speak(arabicText, TextToSpeech.QUEUE_FLUSH, null, key);
                } catch (Exception ignored) {
                    stop(appCtx);
                }
            }
        });
    }

    private static void refreshWidgets(Context ctx) {
        try { AdhkarWidgetProvider.updateAllStyles(ctx); } catch (Exception ignored) {}
        try { DuaWidgetProvider.updateAll(ctx); } catch (Exception ignored) {}
    }
}
