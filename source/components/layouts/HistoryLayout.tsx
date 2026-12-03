// History: what was played recently, with the play queue one Tab away.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { useHistory } from "../../stores/history.store.tsx";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import TrackRow from "../shell/TrackRow.tsx";
import SectionTabs from "./SectionTabs.tsx";

const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** How long the first "clear" press waits for the confirming second one. */
const CLEAR_CONFIRM_MS = 3000;

type FocusPane = "queue" | "history";

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  return DATE_FORMATTER.format(date);
}

export default function HistoryLayout() {
  const { history } = useHistory();
  const { dispatch } = useNavigation();
  const {
    state: playerState,
    play,
    resume,
    addToQueue,
    playNext,
    removeFromQueue,
    setQueuePosition,
    clearQueue,
  } = usePlayer();

  // The queue has a screen of its own, so this one opens on the history.
  const [focus, setFocus] = useState<FocusPane>("history");
  const [clearArmed, setClearArmed] = useState(false);
  const clearTimerRef = useRef<NodeJS.Timeout | null>(null);

  const queue = playerState.queue;
  const playingIndex = playerState.currentTrack
    ? playerState.queuePosition
    : -1;

  // A track can be in the history many times; only its latest play is
  // marked as the one playing.
  const currentVideoId = playerState.currentTrack?.videoId;
  const playingHistoryIndex = currentVideoId
    ? history.findIndex(entry => entry.track.videoId === currentVideoId)
    : -1;

  // Timestamps share one width so they line up as a column.
  const timestamps = useMemo(() => {
    const labels = history.map(entry => formatTimestamp(entry.playedAt));
    const width = labels.reduce((max, label) => Math.max(max, label.length), 0);
    return labels.map(label => label.padStart(width));
  }, [history]);

  const disarmClear = useCallback(() => {
    if (clearTimerRef.current) {
      clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    setClearArmed(false);
  }, []);

  useEffect(
    () => () => {
      if (clearTimerRef.current) {
        clearTimeout(clearTimerRef.current);
      }
    },
    [],
  );

  useKeyBinding(resolveKeybinding("BACK"), () => {
    dispatch({ category: "GO_BACK" });
  });

  const historyNav = useListNavigation(history.length, {
    enabled: focus === "history",
    onSelect: index => {
      const entry = history[index];
      if (entry) {
        play(entry.track, { clearQueue: false });
      }
    },
  });

  const queueNav = useListNavigation(queue.length, {
    enabled: focus === "queue",
    initialIndex: Math.max(0, playingIndex),
    onSelect: index => {
      if (!queue[index]) return;
      setQueuePosition(index);
      // Choosing a track means "play this", even if playback was paused.
      if (!playerState.isPlaying) {
        resume();
      }
    },
  });

  const toggleFocus = useCallback(() => {
    disarmClear();
    setFocus(prev => (prev === "queue" ? "history" : "queue"));
  }, [disarmClear]);

  const selectedTrack =
    focus === "history"
      ? history[historyNav.selectedIndex]?.track
      : queue[queueNav.selectedIndex];

  const enqueueSelected = useCallback(() => {
    if (selectedTrack) addToQueue(selectedTrack);
  }, [selectedTrack, addToQueue]);

  const playNextSelected = useCallback(() => {
    if (selectedTrack) playNext(selectedTrack);
  }, [selectedTrack, playNext]);

  const removeSelected = useCallback(() => {
    if (focus !== "queue" || queue.length === 0) return;
    removeFromQueue(queueNav.selectedIndex);
  }, [focus, queue.length, queueNav.selectedIndex, removeFromQueue]);

  // Clearing drops the whole queue and stops playback, so it takes two
  // presses: the first one only asks.
  const clearSelected = useCallback(() => {
    if (focus !== "queue" || queue.length === 0) return;
    if (!clearArmed) {
      setClearArmed(true);
      clearTimerRef.current = setTimeout(disarmClear, CLEAR_CONFIRM_MS);
      return;
    }
    disarmClear();
    clearQueue();
  }, [focus, queue.length, clearArmed, disarmClear, clearQueue]);

  useKeyBinding(["tab"], toggleFocus);
  useKeyBinding(resolveKeybinding("ADD_TO_QUEUE"), enqueueSelected);
  useKeyBinding(resolveKeybinding("PLAY_NEXT"), playNextSelected);
  useKeyBinding(["d", "delete", "backspace"], removeSelected);
  useKeyBinding(["c"], clearSelected);

  const selectKey = formatKeys(resolveKeybinding("SELECT"));
  const queueKey = formatKeys(resolveKeybinding("ADD_TO_QUEUE"));
  const nextKey = formatKeys(resolveKeybinding("PLAY_NEXT"));
  const hints: readonly Hint[] =
    focus === "history"
      ? [
          [selectKey, "Play"],
          [queueKey, "Queue"],
          [nextKey, "Next up"],
          ["Tab", "Show queue"],
        ]
      : [
          [selectKey, "Play"],
          ["d", "Remove"],
          ["c", clearArmed ? "Again to clear" : "Clear"],
          ["Tab", "Show history"],
        ];

  const count = focus === "history" ? history.length : queue.length;
  const position =
    (focus === "history" ? historyNav.selectedIndex : queueNav.selectedIndex) +
    1;
  const positionWidth = String(queue.length).length;

  return (
    <Screen
      title="History"
      meta={count > 0 ? `${position}/${count}` : "empty"}
      hints={hints}
    >
      <SectionTabs
        titles={[
          `Recently played (${history.length})`,
          `Queue (${queue.length})`,
        ]}
        activeIndex={focus === "history" ? 0 : 1}
      />
      {clearArmed ? (
        <Notice kind="warning">
          Press c again to clear all {queue.length} tracks from the queue.
        </Notice>
      ) : null}
      {focus === "history" ? (
        history.length === 0 ? (
          <Notice>No listening history yet.</Notice>
        ) : (
          <ScrollList
            items={history}
            selectedIndex={historyNav.selectedIndex}
            onVisibleRowsChange={historyNav.setPageRows}
            getKey={(entry, index) =>
              `${entry.playedAt}-${entry.track.videoId}-${index}`
            }
            renderItem={(entry, index, selected) => (
              <TrackRow
                track={entry.track}
                selected={selected}
                playing={index === playingHistoryIndex}
                trailing={timestamps[index]}
              />
            )}
          />
        )
      ) : queue.length === 0 ? (
        <Notice>
          The queue is empty. Add tracks with {queueKey} or {nextKey} from any
          list.
        </Notice>
      ) : (
        <ScrollList
          items={queue}
          selectedIndex={queueNav.selectedIndex}
          onVisibleRowsChange={queueNav.setPageRows}
          getKey={(track, index) => `q-${track.videoId}-${index}`}
          renderItem={(track, index, selected) => (
            <TrackRow
              track={track}
              selected={selected}
              position={index + 1}
              positionWidth={positionWidth}
              playing={index === playingIndex}
            />
          )}
        />
      )}
    </Screen>
  );
}
