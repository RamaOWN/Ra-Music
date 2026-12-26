package __PACKAGE__;

import android.content.Intent;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Jembatan JS <-> notifikasi media Android (WebView tidak punya Media Session API). */
@CapacitorPlugin(name = "MediaControls")
public class MediaControlsPlugin extends Plugin {

    private static MediaControlsPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    @PluginMethod
    public void update(PluginCall call) {
        MediaPlaybackService.State state = new MediaPlaybackService.State();
        state.title = call.getString("title", "");
        state.artist = call.getString("artist", "");
        state.album = call.getString("album", "");
        state.artwork = call.getString("artwork", "");
        state.playing = Boolean.TRUE.equals(call.getBoolean("playing", false));
        state.positionMs = (long) (call.getData().optDouble("position", 0) * 1000);
        state.durationMs = (long) (call.getData().optDouble("duration", 0) * 1000);
        MediaPlaybackService.pending = state;

        try {
            if (MediaPlaybackService.instance != null) {
                MediaPlaybackService.instance.apply(state);
            } else if (state.playing) {
                // Foreground service hanya dimulai saat lagu benar-benar diputar
                Intent intent = new Intent(getContext(), MediaPlaybackService.class);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    getContext().startForegroundService(intent);
                } else {
                    getContext().startService(intent);
                }
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Gagal memperbarui notifikasi: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), MediaPlaybackService.class));
        call.resolve();
    }

    static void emit(String action, double positionSeconds) {
        if (instance == null) return;
        JSObject data = new JSObject();
        data.put("action", action);
        data.put("position", positionSeconds);
        instance.notifyListeners("action", data);
    }
}
