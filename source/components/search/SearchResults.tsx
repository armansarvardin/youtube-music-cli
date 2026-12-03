// Search results: a scrolling list of songs, albums, artists and playlists.
import React, { useCallback, useEffect, useRef, useState } from "react";

import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { usePlaylist } from "../../hooks/usePlaylist.ts";
import { getDownloadService } from "../../services/download/download.service.ts";
import { logger } from "../../services/logger/logger.service.ts";
import { getMusicService } from "../../services/youtube-music/api.ts";
import { useFavorites } from "../../stores/favorites.store.tsx";
import type { SearchResult, Track } from "../../types/youtube-music.types.ts";
import { formatDownloadProgress } from "../../utils/download-progress.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import ScrollList from "../shell/ScrollList.tsx";
import ResultRow from "./ResultRow.tsx";

// Generate unique component instance ID
let instanceCounter = 0;

type Props = {
  results: SearchResult[];
  selectedIndex: number;
  isActive?: boolean;
  onMixCreated?: (message: string) => void;
  onDownloadStatus?: (message: string) => void;
};

function SearchResults({
  results,
  selectedIndex,
  isActive = true,
  onMixCreated,
  onDownloadStatus,
}: Props) {
  const { dispatch } = useNavigation();
  const {
    state: playerState,
    play,
    dispatch: playerDispatch,
    addToQueue,
    playNext,
    startRadio,
  } = usePlayer();
  const { isFavorite, toggleFavorite } = useFavorites();
  const pageRowsRef = useRef(10);
  const musicService = getMusicService();
  const downloadService = getDownloadService();
  const { createPlaylist } = usePlaylist();
  const [isDownloading, setIsDownloading] = useState(false);
  const mixCreatedRef = useRef<Props["onMixCreated"]>(onMixCreated);
  useEffect(() => {
    mixCreatedRef.current = onMixCreated;
  }, [onMixCreated]);
  const downloadStatusRef = useRef<Props["onDownloadStatus"]>(onDownloadStatus);
  useEffect(() => {
    downloadStatusRef.current = onDownloadStatus;
  }, [onDownloadStatus]);

  // Track component instance and last action time for debouncing
  const instanceIdRef = useRef(++instanceCounter);
  const lastSelectTime = useRef<number>(0);
  const SELECT_DEBOUNCE_MS = 300; // Prevent duplicate triggers within 300ms

  useEffect(() => {
    const instanceId = instanceIdRef.current;
    logger.debug("SearchResults", "Component mounted", { instanceId });
    return () => {
      logger.debug("SearchResults", "Component unmounted", { instanceId });
    };
  }, []);

  // Move the selection; it lives in the navigation store so the search
  // screen can show "3/20" and reset it for a new search.
  const moveTo = useCallback(
    (index: number) => {
      if (!isActive || results.length === 0) return;
      const next = Math.max(0, Math.min(results.length - 1, index));
      if (next !== selectedIndex) {
        dispatch({ category: "SET_SELECTED_RESULT", index: next });
      }
    },
    [selectedIndex, results.length, dispatch, isActive],
  );

  const setPageRows = useCallback((rows: number) => {
    pageRowsRef.current = Math.max(1, rows);
  }, []);

  // Play selected result
  const playSelected = useCallback(async () => {
    logger.debug("SearchResults", "playSelected called", {
      isActive,
      selectedIndex,
      resultsLength: results.length,
    });
    if (!isActive) return;
    const selected = results[selectedIndex];
    logger.info("SearchResults", "Playing selected track", {
      type: selected?.type,
      title: selected?.type === "song" ? (selected.data as Track).title : "N/A",
    });
    if (selected && selected.type === "song") {
      // Clear queue when playing from search results to ensure indices match
      play(selected.data as Track, { clearQueue: true });
    } else if (selected && selected.type === "artist") {
      const artistName =
        "name" in selected.data ? (selected.data as { name: string }).name : "";
      if (!artistName) {
        logger.warn(
          "SearchResults",
          "Artist name missing, cannot search songs",
        );
        return;
      }

      try {
        const response = await musicService.search(artistName, {
          type: "songs",
          limit: 20,
        });
        const tracks = response.results
          .filter(result => result.type === "song")
          .map(result => result.data as Track);

        if (tracks.length === 0) {
          logger.warn("SearchResults", "No songs found for artist", {
            artistName,
          });
          return;
        }

        // Replace queue with artist songs and start playback
        playerDispatch({ category: "CLEAR_QUEUE" });
        playerDispatch({ category: "SET_QUEUE", queue: tracks });
        playerDispatch({ category: "PLAY", track: tracks[0]! });
      } catch (error) {
        logger.error("SearchResults", "Failed to play artist songs", {
          error,
        });
      }
    } else {
      logger.warn("SearchResults", "Selected item is not playable", {
        type: selected?.type,
      });
    }
  }, [selectedIndex, results, play, isActive, musicService, playerDispatch]);

  // Play selected result handler (memoized to prevent duplicate registrations)
  const handleSelect = useCallback(() => {
    const now = Date.now();
    const timeSinceLastSelect = now - lastSelectTime.current;
    const instanceId = instanceIdRef.current;

    if (!isActive) {
      logger.debug("SearchResults", "SELECT ignored, not active", {
        instanceId,
      });
      return;
    }

    // Debounce to prevent double-triggers
    if (timeSinceLastSelect < SELECT_DEBOUNCE_MS) {
      logger.warn("SearchResults", "SELECT debounced (duplicate trigger)", {
        instanceId,
        timeSinceLastSelect,
        debounceMs: SELECT_DEBOUNCE_MS,
      });
      return;
    }

    lastSelectTime.current = now;
    logger.debug("SearchResults", "SELECT key pressed", {
      isActive,
      instanceId,
    });
    playSelected();
  }, [isActive, playSelected]);

  const createMixPlaylist = useCallback(async () => {
    if (!isActive) return;
    const selected = results[selectedIndex];
    if (!selected) {
      logger.warn("SearchResults", "No result selected for mix");
      return;
    }

    if (selected.type === "artist" || selected.type === "album") {
      const { radioSeedFromSearchResult } =
        await import("../../immersive/actions/playback-actions.ts");
      const seed = radioSeedFromSearchResult(selected);
      if (!seed) {
        mixCreatedRef.current?.(
          selected.type === "artist"
            ? "Artist information is missing, cannot start radio."
            : "Album ID is missing, cannot start radio.",
        );
        return;
      }
      const success = await startRadio(seed);
      mixCreatedRef.current?.(
        success
          ? `Started ${seed.name} radio`
          : `No tracks found for ${seed.name}`,
      );
      return;
    }

    let playlistName = "Dynamic mix";
    const collectedTracks: Track[] = [];

    if (selected.type === "song") {
      const selectedTrack = selected.data as Track;
      const title = selectedTrack.title || "selected track";
      playlistName = `Mix for ${title}`;
      collectedTracks.push(selectedTrack);

      try {
        const suggestions = await musicService.getSuggestions(
          selectedTrack.videoId,
        );
        collectedTracks.push(...suggestions);
      } catch (error) {
        logger.error("SearchResults", "Failed to fetch song suggestions", {
          error,
        });
      }
    } else {
      logger.warn("SearchResults", "Mix creation unsupported result type", {
        type: selected.type,
      });
      mixCreatedRef.current?.(
        "Mix creation is only supported for songs, artists, and albums.",
      );
      return;
    }

    const uniqueTracks: Track[] = [];
    const seenVideoIds = new Set<string>();
    for (const track of collectedTracks) {
      if (!track?.videoId || seenVideoIds.has(track.videoId)) continue;
      seenVideoIds.add(track.videoId);
      uniqueTracks.push(track);
    }

    if (uniqueTracks.length === 0) {
      mixCreatedRef.current?.("No similar tracks were found to create a mix.");
      return;
    }

    const playlist = createPlaylist(playlistName, uniqueTracks);
    logger.info("SearchResults", "Mix playlist created", {
      name: playlist.name,
      trackCount: uniqueTracks.length,
    });

    // Queue the mix tracks and start playing the first one
    playerDispatch({ category: "SET_QUEUE", queue: uniqueTracks });
    const firstTrack = uniqueTracks[0];
    if (firstTrack) {
      playerDispatch({ category: "PLAY", track: firstTrack });
    }

    // The message is cut at the view's width, so the long name comes last.
    mixCreatedRef.current?.(
      `Playing a mix of ${uniqueTracks.length} tracks, saved as "${playlist.name}"`,
    );
  }, [
    createPlaylist,
    isActive,
    musicService,
    playerDispatch,
    results,
    selectedIndex,
    startRadio,
  ]);

  const downloadSelected = useCallback(async () => {
    if (!isActive) return;
    if (isDownloading || downloadService.isDownloading()) {
      downloadService.cancel();
      downloadStatusRef.current?.("Cancelling download...");
      return;
    }
    const selected = results[selectedIndex];
    if (!selected) return;

    const config = downloadService.getConfig();
    if (!config.enabled) {
      downloadStatusRef.current?.(
        "Downloads are disabled. Enable Download Feature in Settings.",
      );
      return;
    }

    try {
      setIsDownloading(true);
      const target = await downloadService.resolveSearchTarget(selected);
      if (target.tracks.length === 0) {
        downloadStatusRef.current?.(`No tracks found for "${target.name}".`);
        return;
      }

      downloadStatusRef.current?.(
        `Downloading ${target.tracks.length} track(s) from "${target.name}"... (Shift+D to cancel)`,
      );
      const summary = await downloadService.downloadTracks(target.tracks, {
        onProgress: info => {
          downloadStatusRef.current?.(formatDownloadProgress(info));
        },
      });
      downloadStatusRef.current?.(
        summary.cancelled > 0
          ? `Cancelled. Downloaded ${summary.downloaded}, skipped ${summary.skipped}, failed ${summary.failed}, cancelled ${summary.cancelled}.`
          : `Downloaded ${summary.downloaded}, skipped ${summary.skipped}, failed ${summary.failed}.`,
      );
    } catch (error) {
      downloadStatusRef.current?.(
        error instanceof Error ? error.message : "Download failed.",
      );
    } finally {
      setIsDownloading(false);
    }
  }, [downloadService, isActive, isDownloading, results, selectedIndex]);

  const enqueueSelected = useCallback(() => {
    if (!isActive) return;
    const selected = results[selectedIndex];
    if (selected?.type === "song") {
      addToQueue(selected.data as Track);
    }
  }, [isActive, results, selectedIndex, addToQueue]);

  const playNextSelected = useCallback(() => {
    if (!isActive) return;
    const selected = results[selectedIndex];
    if (selected?.type === "song") {
      playNext(selected.data as Track);
    }
  }, [isActive, results, selectedIndex, playNext]);

  useKeyBinding(resolveKeybinding("UP"), () => moveTo(selectedIndex - 1));
  useKeyBinding(resolveKeybinding("DOWN"), () => moveTo(selectedIndex + 1));
  useKeyBinding(["pageup"], () => moveTo(selectedIndex - pageRowsRef.current));
  useKeyBinding(["pagedown"], () =>
    moveTo(selectedIndex + pageRowsRef.current),
  );
  useKeyBinding(["home"], () => moveTo(0));
  useKeyBinding(["end"], () => moveTo(results.length - 1));
  useKeyBinding(resolveKeybinding("SELECT"), handleSelect);
  useKeyBinding(resolveKeybinding("ADD_TO_QUEUE"), enqueueSelected);
  useKeyBinding(resolveKeybinding("PLAY_NEXT"), playNextSelected);
  useKeyBinding(resolveKeybinding("CREATE_MIX"), () => {
    void createMixPlaylist();
  });
  useKeyBinding(resolveKeybinding("DOWNLOAD"), () => {
    void downloadSelected();
  });
  useKeyBinding(resolveKeybinding("TOGGLE_FAVORITE"), () => {
    if (!isActive) return;
    const selected = results[selectedIndex];
    if (selected && selected.type === "song") {
      toggleFavorite(selected.data as Track);
    }
  });

  if (results.length === 0) {
    return null;
  }

  const playingId = playerState.currentTrack?.videoId;

  return (
    <ScrollList
      items={results}
      selectedIndex={selectedIndex}
      onVisibleRowsChange={setPageRows}
      renderItem={(result, _index, selected) => {
        const videoId =
          result.type === "song" ? (result.data as Track).videoId : undefined;
        return (
          <ResultRow
            result={result}
            selected={selected}
            playing={Boolean(videoId) && videoId === playingId}
            favorite={videoId ? isFavorite(videoId) : false}
          />
        );
      }}
    />
  );
}

export default React.memo(SearchResults);
