// The signed-in YouTube Music library: liked songs and account playlists.
import { Box, Text } from "ink";
import { useCallback, useEffect, useState } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import { getAuthService } from "../../services/auth/auth.service.ts";
import {
  AccountLibraryAuthError,
  type AccountLibraryPlaylist,
  SIGNED_OUT_LIBRARY_MESSAGE,
} from "../../services/youtube-music/account-library.ts";
import { getMusicService } from "../../services/youtube-music/api.ts";
import type { Track } from "../../types/youtube-music.types.ts";
import { VIEW } from "../../utils/constants.ts";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import MenuRow from "../shell/MenuRow.tsx";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import TrackRow from "../shell/TrackRow.tsx";

type LibraryPane = "liked" | "playlists";

function PaneTab({ active, label }: { active: boolean; label: string }) {
  const { theme } = useTheme();

  return (
    <Text
      bold={active}
      color={active ? theme.colors.accent : theme.colors.dim}
    >
      {active ? `[${label}]` : ` ${label} `}
    </Text>
  );
}

export default function AccountLibraryLayout() {
  const { theme } = useTheme();
  const { dispatch } = useNavigation();
  const {
    state: playerState,
    play,
    setQueue,
    addToQueue,
    playNext,
  } = usePlayer();
  const [pane, setPane] = useState<LibraryPane>("liked");
  const [likedSongs, setLikedSongs] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<AccountLibraryPlaylist[]>([]);
  const [signedOut, setSignedOut] = useState(
    () => !getAuthService().getStatus().loggedIn,
  );
  const [isLoading, setIsLoading] = useState(() => !signedOut);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [expandedTracks, setExpandedTracks] = useState<Track[]>([]);
  const [expandedName, setExpandedName] = useState("");
  const [viewingTracks, setViewingTracks] = useState(false);
  const [loadingTracks, setLoadingTracks] = useState(false);

  useEffect(() => {
    if (signedOut) {
      return;
    }

    let cancelled = false;
    getMusicService()
      .getAccountLibrary()
      .then(library => {
        if (cancelled) {
          return;
        }

        setLikedSongs(library.likedSongs);
        setPlaylists(library.playlists);
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) {
          return;
        }

        if (err instanceof AccountLibraryAuthError) {
          setSignedOut(true);
          setError(null);
        } else {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load account library",
          );
        }
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [signedOut]);

  const itemCount = pane === "liked" ? likedSongs.length : playlists.length;

  const playTrackAt = useCallback(
    (index: number) => {
      const track = likedSongs[index];
      if (!track) {
        return;
      }

      play(track);
      setStatus(`Playing ${track.title}`);
    },
    [likedSongs, play],
  );

  const playPlaylistAt = useCallback(
    (index: number) => {
      const playlist = playlists[index];
      if (!playlist) {
        return;
      }

      setStatus(`Loading "${playlist.name}"...`);
      void getMusicService()
        .getPlaylist(playlist.playlistId)
        .then(loaded => {
          if (loaded.tracks.length === 0) {
            setStatus(`No tracks in "${playlist.name}"`);
            return;
          }

          setQueue([...loaded.tracks]);
          play(loaded.tracks[0]!);
          setStatus(`Playing "${loaded.name}"`);
        })
        .catch((err: unknown) => {
          setStatus(
            err instanceof Error
              ? err.message
              : `Failed to load "${playlist.name}"`,
          );
        });
    },
    [play, playlists, setQueue],
  );

  const playExpandedTrackAt = useCallback(
    (index: number) => {
      const track = expandedTracks[index];
      if (!track) {
        return;
      }
      setQueue([...expandedTracks]);
      play(track);
      setStatus(`Playing ${track.title}`);
    },
    [expandedTracks, play, setQueue],
  );

  // Two lists share the screen, one at a time: the pane (liked songs or
  // playlists) and, on request, the tracks of one playlist.
  const paneList = useListNavigation(itemCount, {
    enabled: !signedOut && !viewingTracks,
    onSelect: pane === "liked" ? playTrackAt : playPlaylistAt,
  });
  const trackList = useListNavigation(expandedTracks.length, {
    enabled: !signedOut && viewingTracks,
    onSelect: playExpandedTrackAt,
  });
  const selectedIndex = paneList.selectedIndex;
  const trackIndex = trackList.selectedIndex;
  const setSelectedIndex = paneList.setSelectedIndex;
  const setTrackIndex = trackList.setSelectedIndex;

  const switchPane = useCallback(
    (next: LibraryPane) => {
      setPane(next);
      setSelectedIndex(0);
      setViewingTracks(false);
      setTrackIndex(0);
      setStatus(null);
    },
    [setSelectedIndex, setTrackIndex],
  );

  const enqueueSelectedTrack = useCallback(() => {
    const track = likedSongs[selectedIndex];
    if (!track) {
      return;
    }

    addToQueue(track);
    setStatus(`Queued ${track.title}`);
  }, [addToQueue, likedSongs, selectedIndex]);

  const playNextSelectedTrack = useCallback(() => {
    const track = likedSongs[selectedIndex];
    if (!track) {
      return;
    }

    playNext(track);
    setStatus(`Play next: ${track.title}`);
  }, [likedSongs, playNext, selectedIndex]);

  const playAllLiked = useCallback(() => {
    if (likedSongs.length === 0) {
      return;
    }

    setQueue([...likedSongs]);
    play(likedSongs[0]!);
    setStatus(`Playing ${likedSongs.length} liked songs`);
  }, [likedSongs, play, setQueue]);

  const enqueueExpandedTrack = useCallback(() => {
    const track = expandedTracks[trackIndex];
    if (!track) {
      return;
    }
    addToQueue(track);
    setStatus(`Queued ${track.title}`);
  }, [addToQueue, expandedTracks, trackIndex]);

  const playNextExpandedTrack = useCallback(() => {
    const track = expandedTracks[trackIndex];
    if (!track) {
      return;
    }
    playNext(track);
    setStatus(`Play next: ${track.title}`);
  }, [expandedTracks, playNext, trackIndex]);

  const togglePlaylistTracks = useCallback(() => {
    if (signedOut || pane !== "playlists") {
      return;
    }
    if (viewingTracks) {
      setViewingTracks(false);
      setTrackIndex(0);
      return;
    }
    const playlist = playlists[selectedIndex];
    if (!playlist) {
      return;
    }
    setLoadingTracks(true);
    setStatus(`Loading "${playlist.name}"...`);
    void getMusicService()
      .getPlaylist(playlist.playlistId)
      .then(loaded => {
        setExpandedTracks(loaded.tracks);
        setExpandedName(loaded.name || playlist.name);
        setTrackIndex(0);
        setViewingTracks(true);
        setStatus(
          loaded.tracks.length === 0 ? `No tracks in "${playlist.name}"` : null,
        );
      })
      .catch((err: unknown) => {
        setStatus(
          err instanceof Error
            ? err.message
            : `Failed to load "${playlist.name}"`,
        );
      })
      .finally(() => {
        setLoadingTracks(false);
      });
  }, [pane, playlists, selectedIndex, setTrackIndex, signedOut, viewingTracks]);

  const goToLogin = useCallback(() => {
    dispatch({ category: "NAVIGATE", view: VIEW.LOGIN });
  }, [dispatch]);

  const goBack = useCallback(() => {
    if (viewingTracks) {
      setViewingTracks(false);
      setTrackIndex(0);
      return;
    }
    dispatch({ category: "GO_BACK" });
  }, [dispatch, setTrackIndex, viewingTracks]);

  useKeyBinding(resolveKeybinding("BACK"), goBack);
  useKeyBinding(["left", "h", "tab"], () => {
    switchPane(pane === "liked" ? "playlists" : "liked");
  });
  useKeyBinding(["right", "l"], () => {
    switchPane(pane === "playlists" ? "liked" : "playlists");
  });
  // Signed out, Enter opens the sign-in screen (the lists are disabled).
  useKeyBinding(signedOut ? resolveKeybinding("SELECT") : [], goToLogin);
  useKeyBinding(["t"], togglePlaylistTracks);
  useKeyBinding(resolveKeybinding("ADD_TO_QUEUE"), () => {
    if (viewingTracks) {
      enqueueExpandedTrack();
      return;
    }
    if (pane === "liked") {
      enqueueSelectedTrack();
    }
  });
  useKeyBinding(resolveKeybinding("PLAY_NEXT"), () => {
    if (viewingTracks) {
      playNextExpandedTrack();
      return;
    }
    if (pane === "liked") {
      playNextSelectedTrack();
    }
  });
  useKeyBinding(["p"], () => {
    if (pane === "liked") {
      playAllLiked();
    }
  });

  const queueKey = formatKeys(resolveKeybinding("ADD_TO_QUEUE"));
  const nextKey = formatKeys(resolveKeybinding("PLAY_NEXT"));
  const playingId = playerState.currentTrack?.videoId;
  const statusLine = status ? <Notice>{status}</Notice> : null;

  if (viewingTracks) {
    const count = expandedTracks.length;
    const hints: readonly Hint[] = [
      ["Enter", "Play"],
      [queueKey, "Queue"],
      [nextKey, "Next"],
      ["t", "Close"],
    ];

    return (
      <Screen
        title="Library"
        meta={
          loadingTracks
            ? "loading"
            : count > 0
              ? `${trackIndex + 1}/${count}`
              : "empty"
        }
        hints={hints}
      >
        <Box
          flexShrink={0}
          height={1}
          overflow="hidden"
        >
          <Text
            color={theme.colors.dim}
            wrap="truncate-end"
          >
            {"  "}Playlist{" "}
            <Text
              bold
              color={theme.colors.accent}
            >
              {expandedName}
            </Text>
          </Text>
        </Box>
        {loadingTracks ? (
          <Notice>Loading tracks…</Notice>
        ) : (
          <ScrollList
            items={expandedTracks}
            selectedIndex={trackIndex}
            onVisibleRowsChange={trackList.setPageRows}
            getKey={(track, index) => `${track.videoId}-${index}`}
            emptyText="  This playlist is empty."
            renderItem={(track, index, selected) => (
              <TrackRow
                track={track}
                selected={selected}
                position={index + 1}
                positionWidth={String(count).length}
                playing={track.videoId === playingId}
              />
            )}
          />
        )}
        {statusLine}
      </Screen>
    );
  }

  const ready = !isLoading && !signedOut && !error;
  const hints: readonly Hint[] = signedOut
    ? [["Enter", "Sign in"]]
    : !ready
      ? []
      : pane === "liked"
        ? [
            ["Enter", "Play"],
            [queueKey, "Queue"],
            [nextKey, "Next"],
            ["p", "Play all"],
            ["Tab", "Playlists"],
          ]
        : [
            ["Enter", "Play"],
            ["t", "Tracks"],
            ["Tab", "Liked"],
          ];

  return (
    <Screen
      title="Library"
      meta={
        isLoading
          ? "loading"
          : signedOut
            ? "signed out"
            : ready && itemCount > 0
              ? `${selectedIndex + 1}/${itemCount}`
              : undefined
      }
      hints={hints}
    >
      {ready ? (
        <Box
          flexShrink={0}
          height={1}
          overflow="hidden"
        >
          <Text wrap="truncate-end">
            <Text color={theme.colors.dim}>{"  "}Show </Text>
            <PaneTab
              active={pane === "liked"}
              label={`Liked Songs ${likedSongs.length}`}
            />
            <PaneTab
              active={pane === "playlists"}
              label={`Playlists ${playlists.length}`}
            />
            <Text color={theme.colors.dim}> Tab</Text>
          </Text>
        </Box>
      ) : null}

      {isLoading ? (
        <Notice>Loading your library…</Notice>
      ) : signedOut ? (
        <>
          <Notice kind="warning">{SIGNED_OUT_LIBRARY_MESSAGE}</Notice>
          <Notice>Press Enter to sign in, or run ymc login.</Notice>
        </>
      ) : error ? (
        <Notice kind="error">{error}</Notice>
      ) : pane === "liked" ? (
        <ScrollList
          items={likedSongs}
          selectedIndex={selectedIndex}
          onVisibleRowsChange={paneList.setPageRows}
          getKey={(track, index) => `${track.videoId}-${index}`}
          emptyText="  No liked songs on this account yet."
          renderItem={(track, _index, selected) => (
            <TrackRow
              track={track}
              selected={selected}
              playing={track.videoId === playingId}
            />
          )}
        />
      ) : (
        <ScrollList
          items={playlists}
          selectedIndex={selectedIndex}
          onVisibleRowsChange={paneList.setPageRows}
          getKey={(playlist, index) => `${playlist.playlistId}-${index}`}
          emptyText="  No account playlists found."
          renderItem={(playlist, _index, selected) => (
            <MenuRow
              selected={selected}
              label={playlist.name}
              trailing={
                typeof playlist.trackCount === "number"
                  ? `${playlist.trackCount} tracks`
                  : undefined
              }
            />
          )}
        />
      )}
      {statusLine}
    </Screen>
  );
}
