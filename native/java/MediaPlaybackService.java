package __PACKAGE__;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Foreground service: notifikasi media, lock screen, dan tombol headset Bluetooth. */
public class MediaPlaybackService extends Service {

    static class State {
        String title = "", artist = "", album = "", artwork = "";
        boolean playing;
        long positionMs, durationMs;
    }

    static volatile MediaPlaybackService instance;
    static volatile State pending;

    private static final String CHANNEL_ID = "playback";
    private static final int NOTIFICATION_ID = 1;
    private static final String ACTION_PREFIX = "media.";

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private MediaSession session;
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private State state = new State();
    private Bitmap art;
    private String artUrl = "";

    // Headset dicabut / Bluetooth putus -> pause
    private final BroadcastReceiver noisyReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            MediaControlsPlugin.emit("pause", 0);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, "Pemutaran musik", NotificationManager.IMPORTANCE_LOW);
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }

        session = new MediaSession(this, "Musikku");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { MediaControlsPlugin.emit("play", 0); }
            @Override public void onPause() { MediaControlsPlugin.emit("pause", 0); }
            @Override public void onStop() { MediaControlsPlugin.emit("pause", 0); }
            @Override public void onSkipToNext() { MediaControlsPlugin.emit("next", 0); }
            @Override public void onSkipToPrevious() { MediaControlsPlugin.emit("previous", 0); }
            @Override public void onSeekTo(long pos) { MediaControlsPlugin.emit("seek", pos / 1000.0); }
        });
        session.setActive(true);

        PowerManager power = (PowerManager) getSystemService(Context.POWER_SERVICE);
        wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "musikku:playback");
        wakeLock.setReferenceCounted(false);
        WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        wifiLock = wifi.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "musikku:stream");
        wifiLock.setReferenceCounted(false);

        IntentFilter noisy = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        registerReceiver(noisyReceiver, noisy);
        instance = this;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (action != null && action.startsWith(ACTION_PREFIX)) {
            MediaControlsPlugin.emit(action.substring(ACTION_PREFIX.length()), 0);
        } else if (pending != null) {
            apply(pending);
        }
        return START_NOT_STICKY;
    }

    void apply(final State next) {
        main.post(() -> {
            if (instance != this) return;
            state = next;
            if (!next.artwork.equals(artUrl)) loadArtwork(next.artwork);
            if (next.playing) {
                wakeLock.acquire(60 * 60 * 1000L); // diperbarui tiap update
                wifiLock.acquire();
            } else {
                releaseLocks();
            }
            render();
        });
    }

    private void render() {
        MediaMetadata.Builder metadata = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, state.title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, state.artist)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, state.album)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, state.durationMs);
        if (art != null) metadata.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
        session.setMetadata(metadata.build());

        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE
                        | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP
                        | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                        | PlaybackState.ACTION_SEEK_TO)
                .setState(state.playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                        state.positionMs, state.playing ? 1f : 0f)
                .build());

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);

        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        builder.setSmallIcon(R.drawable.ic_stat_music)
                .setContentTitle(state.title)
                .setContentText(state.artist)
                .setLargeIcon(art)
                .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE))
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setOngoing(state.playing)
                .addAction(button(android.R.drawable.ic_media_previous, "Sebelumnya", "previous", 1))
                .addAction(state.playing
                        ? button(android.R.drawable.ic_media_pause, "Jeda", "pause", 2)
                        : button(android.R.drawable.ic_media_play, "Putar", "play", 3))
                .addAction(button(android.R.drawable.ic_media_next, "Berikutnya", "next", 4))
                .setStyle(new Notification.MediaStyle()
                        .setMediaSession(session.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, builder.build(),
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, builder.build());
        }
    }

    private Notification.Action button(int icon, String label, String action, int code) {
        Intent intent = new Intent(this, MediaPlaybackService.class).setAction(ACTION_PREFIX + action);
        PendingIntent pi = PendingIntent.getService(this, code, intent, PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(icon, label, pi).build();
    }

    private void loadArtwork(final String url) {
        artUrl = url;
        art = null;
        if (url.isEmpty()) return;
        io.execute(() -> {
            try {
                HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setConnectTimeout(8000);
                connection.setReadTimeout(8000);
                try (InputStream in = connection.getInputStream()) {
                    Bitmap bitmap = BitmapFactory.decodeStream(in);
                    main.post(() -> {
                        if (instance == this && url.equals(artUrl) && bitmap != null) {
                            art = bitmap;
                            render();
                        }
                    });
                } finally {
                    connection.disconnect();
                }
            } catch (Exception ignored) {
                // Tanpa artwork pun notifikasi tetap tampil
            }
        });
    }

    private void releaseLocks() {
        if (wakeLock.isHeld()) wakeLock.release();
        if (wifiLock.isHeld()) wifiLock.release();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        instance = null;
        unregisterReceiver(noisyReceiver);
        releaseLocks();
        session.setActive(false);
        session.release();
        io.shutdownNow();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
