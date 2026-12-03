// Playback keys that work on every screen. Rendered before the current view
// so a view that binds the same key takes precedence (dispatch is LIFO).
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useMyMusic } from "../../hooks/useMyMusic.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import { useFavorites } from "../../stores/favorites.store.tsx";
import type { EqualizerPreset } from "../../types/config.types.ts";
import { VIEW } from "../../utils/constants.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";

const SEEK_SECONDS = 5;
const SEEK_LARGE_SECONDS = 30;
const CROSSFADE_PRESETS = [0, 1, 2, 3, 5];
const EQUALIZER_PRESETS: EqualizerPreset[] = [
  "flat",
  "bass_boost",
  "vocal",
  "bright",
  "warm",
];

export default function GlobalKeys() {
  const { state: navState } = useNavigation();
  const {
    state: player,
    pause,
    resume,
    next,
    previous,
    seek,
    volumeUp,
    volumeDown,
    volumeFineUp,
    volumeFineDown,
    speedUp,
    speedDown,
    toggleShuffle,
    toggleRepeat,
    toggleAutoplay,
    setABLoop,
    startRadio,
    stopRadio,
  } = usePlayer();
  const { toggleFavorite } = useFavorites();
  const { start: startMyMusic } = useMyMusic();
  const config = getConfigService();
  // The radio view uses r, f and Shift+X for its own actions.
  const radioView = navState.currentView === VIEW.RADIO;

  const seekBy = (seconds: number) => {
    if (!player.duration) {
      return;
    }
    const target = player.progress + seconds;
    seek(Math.max(0, Math.min(player.duration - 1, target)));
  };

  useKeyBinding(resolveKeybinding("PLAY_PAUSE"), () => {
    if (player.isPlaying) {
      pause();
    } else if (player.currentTrack || player.currentStation) {
      resume();
    } else {
      // Nothing loaded: Space means "play something of mine".
      void startMyMusic();
    }
  });
  useKeyBinding(resolveKeybinding("NEXT"), next);
  useKeyBinding(resolveKeybinding("PREVIOUS"), previous);

  // A plain arrow binding also matches Shift+arrow, so the large-step
  // bindings are registered after it to be tried first.
  useKeyBinding(resolveKeybinding("SEEK_FORWARD"), () => seekBy(SEEK_SECONDS));
  useKeyBinding(resolveKeybinding("SEEK_BACKWARD"), () =>
    seekBy(-SEEK_SECONDS),
  );
  useKeyBinding(resolveKeybinding("SEEK_FORWARD_LARGE"), () =>
    seekBy(SEEK_LARGE_SECONDS),
  );
  useKeyBinding(resolveKeybinding("SEEK_BACKWARD_LARGE"), () =>
    seekBy(-SEEK_LARGE_SECONDS),
  );

  useKeyBinding(resolveKeybinding("VOLUME_UP"), volumeUp);
  useKeyBinding(resolveKeybinding("VOLUME_DOWN"), volumeDown);
  useKeyBinding(resolveKeybinding("VOLUME_FINE_UP"), volumeFineUp);
  useKeyBinding(resolveKeybinding("VOLUME_FINE_DOWN"), volumeFineDown);
  useKeyBinding(resolveKeybinding("SPEED_UP"), speedUp);
  useKeyBinding(resolveKeybinding("SPEED_DOWN"), speedDown);
  useKeyBinding(resolveKeybinding("SHUFFLE"), toggleShuffle);
  useKeyBinding(radioView ? [] : resolveKeybinding("REPEAT"), toggleRepeat);
  useKeyBinding(resolveKeybinding("AUTOPLAY_TOGGLE"), toggleAutoplay);

  useKeyBinding(resolveKeybinding("GAPLESS_TOGGLE"), () => {
    config.set("gaplessPlayback", !(config.get("gaplessPlayback") ?? true));
  });
  useKeyBinding(resolveKeybinding("CROSSFADE_CYCLE"), () => {
    const current = CROSSFADE_PRESETS.indexOf(
      config.get("crossfadeDuration") ?? 0,
    );
    const nextIndex = (current + 1) % CROSSFADE_PRESETS.length;
    config.set("crossfadeDuration", CROSSFADE_PRESETS[nextIndex] ?? 0);
  });
  useKeyBinding(resolveKeybinding("EQUALIZER_CYCLE"), () => {
    const current = EQUALIZER_PRESETS.indexOf(
      config.get("equalizerPreset") ?? "flat",
    );
    const nextIndex = (current + 1) % EQUALIZER_PRESETS.length;
    config.set("equalizerPreset", EQUALIZER_PRESETS[nextIndex] ?? "flat");
  });

  useKeyBinding(resolveKeybinding("AB_LOOP_A"), () => {
    setABLoop(player.progress, player.abLoop.b);
  });
  useKeyBinding(resolveKeybinding("AB_LOOP_B"), () => {
    setABLoop(player.abLoop.a, player.progress);
  });
  useKeyBinding(resolveKeybinding("AB_LOOP_CLEAR"), () => {
    setABLoop(null, null);
  });

  useKeyBinding(radioView ? [] : resolveKeybinding("TOGGLE_FAVORITE"), () => {
    if (player.currentTrack) {
      toggleFavorite(player.currentTrack);
    }
  });
  useKeyBinding(resolveKeybinding("TOGGLE_SUBTITLES"), () => {
    config.set("subtitlesEnabled", !(config.get("subtitlesEnabled") ?? false));
  });
  useKeyBinding(radioView ? [] : resolveKeybinding("TOGGLE_RADIO"), () => {
    if (player.radioIsActive) {
      stopRadio();
    } else if (player.currentTrack) {
      void startRadio({
        type: "track",
        id: player.currentTrack.videoId,
        name: player.currentTrack.title,
      });
    }
  });

  return null;
}
