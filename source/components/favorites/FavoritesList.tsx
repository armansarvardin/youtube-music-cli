// Favorites: every track marked with the heart, ready to play or queue.
import { useCallback } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { getDownloadService } from "../../services/download/download.service.ts";
import { useFavorites } from "../../stores/favorites.store.tsx";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import TrackRow from "../shell/TrackRow.tsx";

export default function FavoritesList() {
  const { dispatch } = useNavigation();
  const { favorites, removeFavorite } = useFavorites();
  const {
    play,
    dispatch: playerDispatch,
    addToQueue,
    playNext,
    state: playerState,
  } = usePlayer();
  const downloadService = getDownloadService();

  // Key bindings. A later registration wins, so the order below is kept as
  // it was: Back, then moving and Enter, then the actions.
  useKeyBinding(resolveKeybinding("BACK"), () => {
    dispatch({ category: "GO_BACK" });
  });

  const { selectedIndex, setPageRows } = useListNavigation(favorites.length, {
    onSelect: index => {
      const track = favorites[index];
      if (track) {
        play(track);
      }
    },
  });

  const enqueueSelected = useCallback(() => {
    const track = favorites[selectedIndex];
    if (track) addToQueue(track);
  }, [favorites, selectedIndex, addToQueue]);

  const playNextSelected = useCallback(() => {
    const track = favorites[selectedIndex];
    if (track) playNext(track);
  }, [favorites, selectedIndex, playNext]);

  const playAll = useCallback(() => {
    if (favorites.length === 0) return;
    playerDispatch({ category: "SET_QUEUE", queue: favorites });
    playerDispatch({ category: "PLAY", track: favorites[0]! });
  }, [favorites, playerDispatch]);

  const shufflePlayAll = useCallback(() => {
    if (favorites.length === 0) return;
    // Create a shuffled copy
    const shuffled = [...favorites].sort(() => Math.random() - 0.5);
    playerDispatch({ category: "SET_QUEUE", queue: shuffled });
    playerDispatch({ category: "PLAY", track: shuffled[0]! });
  }, [favorites, playerDispatch]);

  const handleDownloadAll = useCallback(async () => {
    if (favorites.length === 0) return;
    if (downloadService.isDownloading()) {
      downloadService.cancel();
      return;
    }

    try {
      const config = downloadService.getConfig();
      if (!config.enabled || !config.directory) {
        return;
      }
      await downloadService.downloadTracks(favorites);
    } catch {
      // Silently fail - download will be shown in logs or errors
    }
  }, [favorites, downloadService]);

  const handleDownload = useCallback(async () => {
    if (favorites.length === 0) return;
    if (downloadService.isDownloading()) {
      downloadService.cancel();
      return;
    }
    const track = favorites[selectedIndex];
    if (!track) return;

    try {
      const config = downloadService.getConfig();
      if (!config.enabled || !config.directory) {
        return;
      }
      await downloadService.downloadTracks([track]);
    } catch {
      // Silently fail - download will be shown in logs or errors
    }
  }, [favorites, selectedIndex, downloadService]);

  // The list keeps the selection in range by itself when a row goes away.
  const handleRemove = useCallback(() => {
    const track = favorites[selectedIndex];
    if (track) {
      removeFavorite(track.videoId);
    }
  }, [favorites, selectedIndex, removeFavorite]);

  const hasFavorites = favorites.length > 0;

  useKeyBinding(resolveKeybinding("ADD_TO_QUEUE"), enqueueSelected);
  useKeyBinding(resolveKeybinding("PLAY_NEXT"), playNextSelected);
  useKeyBinding(["delete", "d", "backspace"], handleRemove);
  // In this list the favorite key removes the selected track. With nothing
  // listed it is left alone, so it still adds the track that is playing.
  useKeyBinding(hasFavorites ? ["f"] : [], handleRemove);
  useKeyBinding(["shift+p"], playAll);
  useKeyBinding(["p"], playAll);
  useKeyBinding(["s"], shufflePlayAll);
  useKeyBinding(resolveKeybinding("DOWNLOAD"), handleDownload);
  useKeyBinding(["shift+d"], handleDownloadAll); // Download all favorites

  const hints: readonly Hint[] = hasFavorites
    ? [
        [formatKeys(resolveKeybinding("SELECT")), "Play"],
        ["p", "Play all"],
        ["s", "Shuffle"],
        [formatKeys(resolveKeybinding("ADD_TO_QUEUE")), "Queue"],
        ["f", "Remove"],
      ]
    : [];

  return (
    <Screen
      title="Favorites"
      meta={hasFavorites ? `${selectedIndex + 1}/${favorites.length}` : "empty"}
      hints={hints}
    >
      {hasFavorites ? (
        <ScrollList
          items={favorites}
          selectedIndex={selectedIndex}
          onVisibleRowsChange={setPageRows}
          getKey={track => track.videoId}
          renderItem={(track, _index, selected) => {
            const playing = playerState.currentTrack?.videoId === track.videoId;
            return (
              <TrackRow
                track={track}
                selected={selected}
                playing={playing}
                trailing={
                  playing && playerState.mediaSource === "local"
                    ? "LOCAL"
                    : undefined
                }
              />
            );
          }}
        />
      ) : (
        <Notice>
          No favorites yet. Press{" "}
          {formatKeys(resolveKeybinding("TOGGLE_FAVORITE"))} while a track is
          playing to add it.
        </Notice>
      )}
    </Screen>
  );
}
