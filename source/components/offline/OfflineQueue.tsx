// Downloaded tracks, playable without a connection.
import { useCallback, useEffect, useState } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { logger } from "../../services/logger/logger.service.ts";
import type { Track } from "../../types/youtube-music.types.ts";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import { loadDownloadsIndex } from "../../utils/local-track.ts";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import TrackRow from "../shell/TrackRow.tsx";

type Props = {
  isActive?: boolean;
};

/** Tracks in the downloads index, named after their files. */
function loadOfflineTracks(): Track[] {
  const index = loadDownloadsIndex();
  const tracks: Track[] = [];
  for (const [videoId, entry] of Object.entries(index.tracks)) {
    if (entry.path) {
      tracks.push({
        videoId,
        title:
          entry.path
            .split("/")
            .pop()
            ?.replace(/\.[^.]+$/, "") || videoId,
        artists: [],
      });
    }
  }
  return tracks;
}

export default function OfflineQueue({ isActive = true }: Props) {
  const { dispatch } = useNavigation();
  const { play, addToQueue, playNext, state: playerState } = usePlayer();

  const [offlineTracks, setOfflineTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isActive) return;
    let mounted = true;

    queueMicrotask(() => {
      if (!mounted) return;
      let tracks: Track[] = [];
      try {
        tracks = loadOfflineTracks();
        logger.debug("OfflineQueue", `Loaded ${tracks.length} offline tracks`);
      } catch (error) {
        logger.error("OfflineQueue", "Failed to load offline tracks", {
          error,
        });
      }
      setOfflineTracks(tracks);
      setLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, [isActive]);

  const { selectedIndex, setPageRows } = useListNavigation(
    offlineTracks.length,
    {
      enabled: isActive,
      onSelect: index => {
        const track = offlineTracks[index];
        if (track) {
          play(track);
        }
      },
    },
  );

  const enqueueSelected = useCallback(() => {
    if (!isActive) return;
    const track = offlineTracks[selectedIndex];
    if (track) {
      addToQueue(track);
    }
  }, [isActive, offlineTracks, selectedIndex, addToQueue]);

  const playNextSelected = useCallback(() => {
    if (!isActive) return;
    const track = offlineTracks[selectedIndex];
    if (track) {
      playNext(track);
    }
  }, [isActive, offlineTracks, selectedIndex, playNext]);

  const goBack = useCallback(() => {
    if (!isActive) return;
    dispatch({ category: "GO_BACK" });
  }, [isActive, dispatch]);

  useKeyBinding(resolveKeybinding("BACK"), goBack);
  useKeyBinding(resolveKeybinding("ADD_TO_QUEUE"), enqueueSelected);
  useKeyBinding(resolveKeybinding("PLAY_NEXT"), playNextSelected);

  const count = offlineTracks.length;
  const hints: readonly Hint[] =
    count > 0
      ? [
          ["Enter", "Play"],
          [formatKeys(resolveKeybinding("ADD_TO_QUEUE")), "Queue"],
          [formatKeys(resolveKeybinding("PLAY_NEXT")), "Next"],
        ]
      : [];
  const playingId = playerState.currentTrack?.videoId;
  const playingLocally = playerState.mediaSource === "local";

  return (
    <Screen
      title="Offline"
      meta={
        loading
          ? "loading"
          : count > 0
            ? `${selectedIndex + 1}/${count}`
            : "empty"
      }
      hints={hints}
    >
      {loading ? (
        <Notice>Loading downloads…</Notice>
      ) : count === 0 ? (
        <>
          <Notice>No downloaded tracks yet.</Notice>
          <Notice>
            Download with {formatKeys(resolveKeybinding("DOWNLOAD"))} on a
            search result, playlist or favorite.
          </Notice>
        </>
      ) : (
        <ScrollList
          items={offlineTracks}
          selectedIndex={selectedIndex}
          onVisibleRowsChange={setPageRows}
          getKey={track => track.videoId}
          renderItem={(track, _index, selected) => {
            const playing = track.videoId === playingId;
            return (
              <TrackRow
                track={track}
                selected={selected}
                playing={playing}
                trailing={playing && playingLocally ? "LOCAL" : undefined}
              />
            );
          }}
        />
      )}
    </Screen>
  );
}
