// Live streams: the built-in catalog of 24/7 YouTube streams.
import { useCallback, useMemo } from "react";

import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import {
  getLiveStreams,
  toRadioStation,
} from "../../services/live-streams/live-streams.service.ts";
import { ICONS } from "../../utils/icons.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import MenuRow from "../shell/MenuRow.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";

export default function LiveStreamsList() {
  const { playStream, state: playerState } = usePlayer();
  const { dispatch } = useNavigation();
  const streams = useMemo(() => getLiveStreams(), []);

  const playAt = useCallback(
    (index: number) => {
      const entry = streams[index];
      if (!entry) {
        return;
      }
      playStream(toRadioStation(entry));
    },
    [streams, playStream],
  );

  const { selectedIndex, setPageRows } = useListNavigation(streams.length, {
    onSelect: playAt,
  });

  const goBack = useCallback(() => {
    dispatch({ category: "GO_BACK" });
  }, [dispatch]);

  useKeyBinding(resolveKeybinding("BACK"), goBack);

  const playingId =
    playerState.playbackMode === "stream"
      ? (playerState.currentStation?.id ?? null)
      : null;

  return (
    <Screen
      title="Live"
      meta={
        streams.length > 0 ? `${selectedIndex + 1}/${streams.length}` : "none"
      }
      hints={[["Enter", "Play"]]}
    >
      <ScrollList
        items={streams}
        selectedIndex={selectedIndex}
        onVisibleRowsChange={setPageRows}
        getKey={entry => entry.id}
        emptyText="  No live streams in the catalog."
        renderItem={(entry, _index, selected) => (
          <MenuRow
            selected={selected}
            icon={entry.id === playingId ? ICONS.PLAY : ICONS.LIVE_STREAM}
            label={entry.name}
            detail={entry.tags.join(", ")}
            active={entry.id === playingId}
            trailing={entry.id === playingId ? "LIVE" : undefined}
          />
        )}
      />
    </Screen>
  );
}
