// Trending tracks view — shows YouTube trending music
import { useCallback, useEffect, useState } from "react";

import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import { getOfflineState } from "../../services/offline/offline-mode.service.ts";
import { getMusicService } from "../../services/youtube-music/api.ts";
import type { Track } from "../../types/youtube-music.types.ts";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import { formatNetworkStatusLabel } from "../../utils/network-status-label.ts";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import TrackRow from "../shell/TrackRow.tsx";

export default function TrendingLayout() {
  const { dispatch } = useNavigation();
  const { play, state: playerState } = usePlayer();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const showNetworkStatus = getConfigService().get("showNetworkStatus") ?? true;

  useEffect(() => {
    let cancelled = false;
    getMusicService()
      .getTrending()
      .then(results => {
        if (!cancelled) {
          setTracks(results);
          setIsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load trending",
          );
          setIsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const goBack = useCallback(() => {
    dispatch({ category: "GO_BACK" });
  }, [dispatch]);

  const { selectedIndex, setPageRows } = useListNavigation(tracks.length, {
    onSelect: index => {
      const track = tracks[index];
      if (track) play(track);
    },
  });
  useKeyBinding(resolveKeybinding("BACK"), goBack);

  const state = isLoading
    ? "loading"
    : tracks.length > 0
      ? `${selectedIndex + 1}/${tracks.length}`
      : "empty";
  const network = showNetworkStatus
    ? ` · ${formatNetworkStatusLabel(getOfflineState().isOffline)}`
    : "";
  const positionWidth = String(tracks.length).length;

  return (
    <Screen
      title="Trending"
      meta={`${state}${network}`}
      hints={
        tracks.length > 0
          ? [[formatKeys(resolveKeybinding("SELECT")), "Play"]]
          : []
      }
    >
      {isLoading ? (
        <Notice>Loading trending tracks…</Notice>
      ) : error ? (
        <Notice kind="error">{error}</Notice>
      ) : tracks.length === 0 ? (
        <Notice>No trending tracks found.</Notice>
      ) : (
        <ScrollList
          items={tracks}
          selectedIndex={selectedIndex}
          onVisibleRowsChange={setPageRows}
          getKey={(track, index) => `${track.videoId}-${index}`}
          renderItem={(track, index, selected) => (
            <TrackRow
              track={track}
              selected={selected}
              position={index + 1}
              positionWidth={positionWidth}
              playing={playerState.currentTrack?.videoId === track.videoId}
            />
          )}
        />
      )}
    </Screen>
  );
}
