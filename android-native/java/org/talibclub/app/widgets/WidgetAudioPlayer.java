package org.talibclub.app.widgets;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.util.Locale;

/**
 * Lightweight audio controller for Home Screen Widgets (Adhkar & Duas).
 * Plays authentic Hisn al-Muslim MP3 recitations via MediaPlayer without opening the app,
 * and gracefully falls back to Android Arabic TextToSpeech when a dua has no MP3 or is offline.
 */
public final class WidgetAudioPlayer {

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
            playStream(appCtx, key, audioUrl.trim(), arabicFallback);
        } else {
            speakFallback(appCtx, key, arabicFallback);
        }
    }

    private static void playStream(final Context appCtx, final String key, final String url, final String arabicFallback) {
        try {
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build()
            );
            mp.setDataSource(url);
            mp.setOnPreparedListener(player -> {
                synchronized (WidgetAudioPlayer.class) {
                    if (mediaPlayer == player && key.equals(currentKey)) {
                        player.start();
                    } else {
                        try { player.release(); } catch (Exception ignored) {}
                    }
                }
            });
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
                        if (key.equals(currentKey)) {
                            speakFallback(appCtx, key, arabicFallback);
                        }
                    }
                }
                return true;
            });
            mediaPlayer = mp;
            mp.prepareAsync();
        } catch (Exception e) {
            speakFallback(appCtx, key, arabicFallback);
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
