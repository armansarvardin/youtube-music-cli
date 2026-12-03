// Saved playlists: the list of them, and the tracks inside one.
import { useCallback, useMemo, useState } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useKeyboardBlocker } from "../../hooks/useKeyboardBlocker.tsx";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { usePlaylist } from "../../hooks/usePlaylist.ts";
import { getDownloadService } from "../../services/download/download.service.ts";
import { useFavorites } from "../../stores/favorites.store.tsx";
import { formatDownloadProgress } from "../../utils/download-progress.ts";
import { truncate } from "../../utils/format.ts";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import InputLine from "../shell/InputLine.tsx";
import MenuRow from "../shell/MenuRow.tsx";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import TrackRow from "../shell/TrackRow.tsx";

const PLAYLIST_ICON = "≡";
/** Longest playlist name shown in the heading while its tracks are open. */
const HEADING_NAME_WIDTH = 28;

export default function PlaylistList() {
  const {
    state: player,
    play,
    setQueue,
    startRadio,
    addToQueue,
    playNext,
  } = usePlayer();
  const { isFavorite } = useFavorites();
  const { dispatch } = useNavigation();
  const downloadService = getDownloadService();
  const { playlists, createPlaylist, renamePlaylist, deletePlaylist } =
    usePlaylist();
  const [renamingPlaylistId, setRenamingPlaylistId] = useState<string | null>(
    null,
  );
  const [renameValue, setRenameValue] = useState("");
  // One line under the list for the latest thing that happened.
  const [status, setStatus] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [viewingPlaylistId, setViewingPlaylistId] = useState<string | null>(
    null,
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const renaming = renamingPlaylistId !== null;
  useKeyboardBlocker(renaming);

  // The open playlist is looked up by id, so it closes by itself if that
  // playlist goes away.
  const viewedPlaylist = useMemo(
    () =>
      viewingPlaylistId === null
        ? null
        : (playlists.find(p => p.playlistId === viewingPlaylistId) ?? null),
    [playlists, viewingPlaylistId],
  );
  const viewingTracks = viewedPlaylist !== null;
  const viewedTracks = useMemo(
    () => viewedPlaylist?.tracks ?? [],
    [viewedPlaylist],
  );

  const startPlaylist = useCallback(
    (index: number) => {
      const playlist = playlists[index];
      if (!playlist || playlist.tracks.length === 0) return;
      setQueue([...playlist.tracks]);
      const firstTrack = playlist.tracks[0];
      if (!firstTrack) return;
      play(firstTrack);
    },
    [play, playlists, setQueue],
  );

  const playTrackAt = useCallback(
    (index: number) => {
      const track = viewedTracks[index];
      if (!track) return;
      setQueue([...viewedTracks]);
      play(track);
    },
    [play, viewedTracks, setQueue],
  );

  const {
    selectedIndex,
    setSelectedIndex,
    setPageRows: setListPageRows,
  } = useListNavigation(playlists.length, {
    enabled: !renaming && !viewingTracks,
    onSelect: startPlaylist,
  });
  const {
    selectedIndex: trackIndex,
    setSelectedIndex: setTrackIndex,
    setPageRows: setTrackPageRows,
  } = useListNavigation(viewedTracks.length, {
    enabled: viewingTracks,
    onSelect: playTrackAt,
  });

  const handleCreate = useCallback(() => {
    if (viewingTracks) return;
    const name = `Playlist ${playlists.length + 1}`;
    const playlist = createPlaylist(name);
    setStatus(`Created ${playlist.name}`);
    setSelectedIndex(playlists.length);
  }, [createPlaylist, playlists.length, setSelectedIndex, viewingTracks]);

  const enqueueSelectedTrack = useCallback(() => {
    const track = viewedTracks[trackIndex];
    if (!track || !viewingTracks) return;
    addToQueue(track);
    setStatus(`Queued "${track.title}"`);
  }, [addToQueue, viewedTracks, trackIndex, viewingTracks]);

  const playNextSelectedTrack = useCallback(() => {
    const track = viewedTracks[trackIndex];
    if (!track || !viewingTracks) return;
    playNext(track);
    setStatus(`"${track.title}" plays next`);
  }, [playNext, viewedTracks, trackIndex, viewingTracks]);

  const toggleTrackList = useCallback(() => {
    if (renaming) return;
    if (viewingTracks) {
      setViewingPlaylistId(null);
      setStatus(null);
      return;
    }
    const playlist = playlists[selectedIndex];
    if (!playlist) return;
    if (playlist.tracks.length === 0) {
      setStatus(`"${playlist.name}" has no tracks.`);
      return;
    }
    setViewingPlaylistId(playlist.playlistId);
    setTrackIndex(0);
    setStatus(null);
  }, [playlists, renaming, selectedIndex, setTrackIndex, viewingTracks]);

  // Endless radio-like playback seeded from the selected saved playlist:
  // shuffled playlist queue first, then autoplay extends with related tracks.
  const startPlaylistRadio = useCallback(() => {
    if (renaming || viewingTracks) return;
    const playlist = playlists[selectedIndex];
    if (!playlist) return;
    if (playlist.tracks.length === 0) {
      setStatus(`"${playlist.name}" has no tracks to radio from.`);
      return;
    }
    setStatus(`Starting radio from "${playlist.name}"...`);
    void startRadio({
      type: "local-playlist",
      id: playlist.playlistId,
      name: playlist.name,
    }).then(success => {
      setStatus(
        success
          ? `Playing radio from "${playlist.name}".`
          : `Could not start radio from "${playlist.name}".`,
      );
    });
  }, [playlists, selectedIndex, renaming, startRadio, viewingTracks]);

  const handleRename = useCallback(() => {
    if (viewingTracks) return;
    const playlist = playlists[selectedIndex];
    if (!playlist) return;
    setRenamingPlaylistId(playlist.playlistId);
    setRenameValue(playlist.name);
  }, [playlists, selectedIndex, viewingTracks]);

  const handleRenameSubmit = useCallback(
    (value: string) => {
      if (!renamingPlaylistId) return;
      const trimmedValue = value.trim() || `Playlist ${selectedIndex + 1}`;
      renamePlaylist(renamingPlaylistId, trimmedValue);
      setRenamingPlaylistId(null);
      setRenameValue("");
      setStatus(`Renamed to "${trimmedValue}"`);
    },
    [renamePlaylist, renamingPlaylistId, selectedIndex],
  );

  const handleBack = useCallback(() => {
    if (renamingPlaylistId) {
      setRenamingPlaylistId(null);
      setRenameValue("");
      return;
    }
    if (viewingTracks) {
      setViewingPlaylistId(null);
      setStatus(null);
      return;
    }
    dispatch({ category: "GO_BACK" });
  }, [dispatch, renamingPlaylistId, viewingTracks]);

  // Deleting takes two presses: one keypress must not lose a playlist.
  const handleDelete = useCallback(() => {
    if (renaming || viewingTracks) return;
    const playlist = playlists[selectedIndex];
    if (!playlist) return;
    if (confirmDeleteId !== playlist.playlistId) {
      setConfirmDeleteId(playlist.playlistId);
      setStatus(`Press the key again to delete "${playlist.name}".`);
      return;
    }
    deletePlaylist(playlist.playlistId);
    setConfirmDeleteId(null);
    setStatus(`Deleted "${playlist.name}"`);
    setSelectedIndex(prev => Math.max(0, prev - 1));
  }, [
    confirmDeleteId,
    deletePlaylist,
    playlists,
    renaming,
    selectedIndex,
    setSelectedIndex,
    viewingTracks,
  ]);

  const handleDownload = useCallback(async () => {
    if (renaming || viewingTracks) return;
    if (isDownloading || downloadService.isDownloading()) {
      downloadService.cancel();
      setStatus("Cancelling download...");
      return;
    }
    const playlist = playlists[selectedIndex];
    if (!playlist) return;

    const config = downloadService.getConfig();
    if (!config.enabled) {
      setStatus("Downloads are disabled. Enable Download Feature in Settings.");
      return;
    }

    const target = downloadService.resolvePlaylistTarget(playlist);
    if (target.tracks.length === 0) {
      setStatus(`No tracks to download in "${playlist.name}".`);
      return;
    }

    setStatus(
      `Downloading ${target.tracks.length} track(s) from "${playlist.name}"... (Shift+D to cancel)`,
    );
    try {
      setIsDownloading(true);
      const summary = await downloadService.downloadTracks(target.tracks, {
        onProgress: info => {
          setStatus(formatDownloadProgress(info));
        },
      });
      setStatus(
        summary.cancelled > 0
          ? `Cancelled. Downloaded ${summary.downloaded}, skipped ${summary.skipped}, failed ${summary.failed}, cancelled ${summary.cancelled}.`
          : `Downloaded ${summary.downloaded}, skipped ${summary.skipped}, failed ${summary.failed}.`,
      );
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Failed to download playlist.",
      );
    } finally {
      setIsDownloading(false);
    }
  }, [
    downloadService,
    isDownloading,
    playlists,
    renaming,
    selectedIndex,
    viewingTracks,
  ]);

  useKeyBinding(["t"], toggleTrackList);
  useKeyBinding(resolveKeybinding("ADD_TO_QUEUE"), enqueueSelectedTrack);
  useKeyBinding(resolveKeybinding("PLAY_NEXT"), playNextSelectedTrack);
  useKeyBinding(["r"], handleRename);
  useKeyBinding(resolveKeybinding("CREATE_MIX"), startPlaylistRadio);
  useKeyBinding(resolveKeybinding("CREATE_PLAYLIST"), handleCreate);
  useKeyBinding(resolveKeybinding("DELETE_PLAYLIST"), handleDelete);
  useKeyBinding(resolveKeybinding("BACK"), handleBack, { bypassBlock: true });
  useKeyBinding(resolveKeybinding("DOWNLOAD"), () => {
    void handleDownload();
  });

  if (viewedPlaylist) {
    const hints: Hint[] = [
      ["Enter", "Play"],
      [formatKeys(resolveKeybinding("ADD_TO_QUEUE")), "Queue"],
      [formatKeys(resolveKeybinding("PLAY_NEXT")), "Next"],
      ["t", "Playlists"],
    ];
    const positionWidth = String(viewedTracks.length).length;

    return (
      <Screen
        title="Playlists"
        meta={`${truncate(viewedPlaylist.name, HEADING_NAME_WIDTH)} · ${
          viewedTracks.length > 0
            ? `${trackIndex + 1}/${viewedTracks.length}`
            : "empty"
        }`}
        hints={hints}
      >
        <ScrollList
          items={viewedTracks}
          selectedIndex={trackIndex}
          onVisibleRowsChange={setTrackPageRows}
          getKey={(track, index) => `${track.videoId}-${index}`}
          emptyText="  This playlist is empty."
          renderItem={(track, index, selected) => (
            <TrackRow
              track={track}
              selected={selected}
              position={index + 1}
              positionWidth={positionWidth}
              playing={player.currentTrack?.videoId === track.videoId}
              favorite={isFavorite(track.videoId)}
            />
          )}
        />
        {status ? <Notice>{status}</Notice> : null}
      </Screen>
    );
  }

  const hints: Hint[] = renaming
    ? [
        ["Enter", "Save"],
        ["Esc", "Cancel"],
      ]
    : [
        ["Enter", "Play"],
        ["t", "Tracks"],
        [formatKeys(resolveKeybinding("CREATE_PLAYLIST")), "New"],
        ["r", "Rename"],
        ["Del", "Delete"],
      ];

  return (
    <Screen
      title="Playlists"
      meta={
        playlists.length > 0
          ? `${selectedIndex + 1}/${playlists.length}`
          : "none"
      }
      hints={hints}
    >
      <ScrollList
        items={playlists}
        selectedIndex={selectedIndex}
        onVisibleRowsChange={setListPageRows}
        getKey={playlist => playlist.playlistId}
        emptyText={`  No playlists yet. Press ${formatKeys(
          resolveKeybinding("CREATE_PLAYLIST"),
        )} to create one.`}
        renderItem={(playlist, _index, selected) =>
          selected && renamingPlaylistId === playlist.playlistId ? (
            <InputLine
              label="Name"
              value={renameValue}
              onChange={setRenameValue}
              onSubmit={handleRenameSubmit}
              placeholder="Playlist name"
            />
          ) : (
            <MenuRow
              selected={selected}
              icon={PLAYLIST_ICON}
              label={playlist.name}
              detail={
                playlist.tracks.length === 1
                  ? "1 track"
                  : `${playlist.tracks.length} tracks`
              }
            />
          )
        }
      />
      {status ? <Notice>{status}</Notice> : null}
    </Screen>
  );
}
