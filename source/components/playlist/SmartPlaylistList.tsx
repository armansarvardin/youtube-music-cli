// Smart playlists: lists generated from the listening history.
import { useCallback, useEffect, useState } from "react";

import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import {
  findMaterializedPlaylist,
  listDefinitions,
  refreshAll,
  refreshOne,
} from "../../services/smart-playlist/smart-playlist.service.ts";
import type { SmartPlaylistDefinition } from "../../types/smart-playlist.types.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import MenuRow from "../shell/MenuRow.tsx";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";

const SMART_ICON = "≡";

export default function SmartPlaylistList() {
  const { play, setQueue } = usePlayer();
  const { dispatch } = useNavigation();
  const [definitions, setDefinitions] = useState<SmartPlaylistDefinition[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const reload = useCallback(async () => {
    const defs = await listDefinitions();
    setDefinitions(defs);
  }, []);

  useEffect(() => {
    let cancelled = false;
    listDefinitions()
      .then(defs => {
        if (!cancelled) {
          setDefinitions(defs);
        }
      })
      .catch(() => {
        // Keep empty list; user can retry with refresh
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const playAt = useCallback(
    (index: number) => {
      const definition = definitions[index];
      if (!definition) return;
      const playlist = findMaterializedPlaylist(definition.id);
      if (!playlist || playlist.tracks.length === 0) {
        setStatus("No tracks yet — press r to refresh from history.");
        return;
      }
      setQueue([...playlist.tracks]);
      const first = playlist.tracks[0];
      if (!first) return;
      play(first);
      setStatus(
        `Playing "${playlist.name}" (${playlist.tracks.length} tracks)`,
      );
    },
    [definitions, play, setQueue],
  );

  const { selectedIndex, setPageRows } = useListNavigation(definitions.length, {
    onSelect: playAt,
  });

  const refreshSelected = useCallback(() => {
    const definition = definitions[selectedIndex];
    if (!definition || isRefreshing) return;
    setIsRefreshing(true);
    setStatus(`Refreshing "${definition.name}"...`);
    void refreshOne(definition.id)
      .then(result => {
        setStatus(
          `Updated "${result.definition.name}" (${result.trackCount} tracks)`,
        );
        return reload();
      })
      .catch((error: unknown) => {
        setStatus(error instanceof Error ? error.message : "Refresh failed");
      })
      .finally(() => {
        setIsRefreshing(false);
      });
  }, [definitions, isRefreshing, reload, selectedIndex]);

  const refreshEverything = useCallback(() => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setStatus("Refreshing all smart playlists...");
    void refreshAll()
      .then(results => {
        setStatus(`Refreshed ${results.length} smart playlists`);
        return reload();
      })
      .catch((error: unknown) => {
        setStatus(error instanceof Error ? error.message : "Refresh failed");
      })
      .finally(() => {
        setIsRefreshing(false);
      });
  }, [isRefreshing, reload]);

  useKeyBinding(["r"], refreshSelected);
  useKeyBinding(["R", "shift+r"], refreshEverything);
  // Esc leaves the way it came, so q does not bounce back in afterwards.
  useKeyBinding(resolveKeybinding("BACK"), () => {
    dispatch({ category: "GO_BACK" });
  });

  const meta = !isLoaded
    ? "loading"
    : isRefreshing
      ? "refreshing"
      : definitions.length > 0
        ? `${selectedIndex + 1}/${definitions.length}`
        : "none";

  return (
    <Screen
      title="Smart Playlists"
      meta={meta}
      hints={[
        ["Enter", "Play"],
        ["r", "Refresh"],
        ["Shift+R", "Refresh all"],
      ]}
    >
      <ScrollList
        items={definitions}
        selectedIndex={selectedIndex}
        onVisibleRowsChange={setPageRows}
        getKey={definition => definition.id}
        emptyText={
          isLoaded
            ? "  No smart playlists. Press Shift+R to build them."
            : "  Loading smart playlists..."
        }
        renderItem={(definition, _index, selected) => {
          const trackCount =
            findMaterializedPlaylist(definition.id)?.tracks.length ?? 0;
          return (
            <MenuRow
              selected={selected}
              icon={SMART_ICON}
              label={definition.name}
              detail={trackCount === 1 ? "1 track" : `${trackCount} tracks`}
              trailing={definition.lastGeneratedAt?.slice(0, 10)}
              disabled={trackCount === 0}
            />
          );
        }}
      />
      {status ? <Notice>{status}</Notice> : null}
    </Screen>
  );
}
