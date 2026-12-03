// The player deck: always on screen above the current view. Shows what is
// playing, the spectrum, and the seek bar.
import { Box, Text } from "ink";

import { usePlayer } from "../../hooks/usePlayer.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import { getOfflineState } from "../../services/offline/offline-mode.service.ts";
import { useFavorites } from "../../stores/favorites.store.tsx";
import { formatTime } from "../../utils/format.ts";
import { ICONS } from "../../utils/icons.ts";
import { NETWORK_STATUS_OFFLINE_LABEL } from "../../utils/network-status-label.ts";
import Visualizer from "./Visualizer.tsx";

export const APP_TITLE = "Y T · M U S I C";

type Props = {
  /** Width of the deck in columns. */
  width: number;
  /** Rows given to the visualizer; 0 hides it. */
  visualizerRows: number;
  /** Name of the view shown below the deck. */
  viewTitle: string;
};

function SeekBar({ width, fraction }: { width: number; fraction: number }) {
  const { theme } = useTheme();
  const track = Math.max(1, width - 1);
  const filled = Math.max(0, Math.min(track, Math.round(fraction * track)));

  return (
    <Box
      height={1}
      flexShrink={0}
    >
      <Text color={theme.colors.primary}>{"━".repeat(filled)}</Text>
      <Text
        bold
        color={theme.colors.text}
      >
        ●
      </Text>
      <Text color={theme.colors.dim}>{"─".repeat(track - filled)}</Text>
    </Box>
  );
}

export default function Deck({ width, visualizerRows, viewTitle }: Props) {
  const { theme } = useTheme();
  const { state: player } = usePlayer();
  const { isFavorite } = useFavorites();
  const config = getConfigService();
  const showVisualizer =
    visualizerRows > 0 && (config.get("visualizer") ?? true);

  const station =
    player.playbackMode === "stream" ? player.currentStation : null;
  const track = station ? null : player.currentTrack;

  let headline = "Nothing playing";
  let detail = "";
  if (station) {
    const song = player.streamNowPlaying;
    headline = station.name;
    detail = song
      ? song.artist && song.title
        ? `${song.artist} - ${song.title}`
        : (song.title ?? song.raw ?? "")
      : (station.region ?? "");
  } else if (track) {
    const artists = track.artists?.map(artist => artist.name).join(", ");
    headline = artists ? `${artists} - ${track.title}` : track.title;
    detail = track.album?.name ?? "";
  }

  const hasMedia = Boolean(station ?? track);
  // With nothing loaded the store still holds the last track's times.
  const duration = hasMedia ? player.duration || 0 : 0;
  const progress = Math.max(0, Math.min(player.progress, duration));
  const fraction = duration > 0 ? progress / duration : 0;

  // The stream URL is resolved before mpv reports a duration; until then a
  // "playing" track is really still loading.
  const loading =
    player.isLoading || (Boolean(track) && player.isPlaying && duration === 0);
  const status = loading
    ? "… Loading"
    : !hasMedia
      ? "■ Stopped"
      : player.isPlaying
        ? `${ICONS.PLAY} Playing`
        : `${ICONS.PAUSE} Paused`;
  const statusColor =
    hasMedia && player.isPlaying ? theme.colors.primary : theme.colors.dim;

  // A failure from an earlier track is stale once something is playing again.
  const error = player.isPlaying && progress > 0 ? null : player.error;

  const offline =
    (config.get("showNetworkStatus") ?? true) && getOfflineState().isOffline;

  return (
    <Box
      flexDirection="column"
      flexShrink={0}
      width={width}
    >
      <Box justifyContent="space-between">
        <Text
          bold
          color={theme.colors.primary}
        >
          {APP_TITLE}
        </Text>
        <Text color={theme.colors.dim}>
          {offline ? `${NETWORK_STATUS_OFFLINE_LABEL} · ` : ""}[{viewTitle}]
        </Text>
      </Box>

      <Box height={1}>
        <Text
          color={hasMedia ? theme.colors.accent : theme.colors.dim}
          wrap="truncate-end"
        >
          ♫ {headline}
          {detail ? <Text color={theme.colors.dim}> · {detail}</Text> : null}
          {track && isFavorite(track.videoId) ? (
            <Text color={theme.colors.error}> {ICONS.HEART}</Text>
          ) : null}
          {player.mediaSource === "local" ? (
            <Text color={theme.colors.dim}> · local</Text>
          ) : null}
        </Text>
      </Box>

      <Box justifyContent="space-between">
        <Text color={theme.colors.text}>
          {station
            ? "LIVE"
            : `${formatTime(progress)} / ${formatTime(duration)}`}
        </Text>
        <Text
          bold
          color={statusColor}
        >
          {status}
        </Text>
      </Box>

      {error ? (
        <Text
          color={theme.colors.error}
          wrap="truncate-end"
        >
          {error}
        </Text>
      ) : null}

      {showVisualizer ? (
        <Visualizer
          width={width}
          height={visualizerRows}
          active={hasMedia && player.isPlaying}
        />
      ) : null}

      <SeekBar
        width={width}
        fraction={fraction}
      />
    </Box>
  );
}
