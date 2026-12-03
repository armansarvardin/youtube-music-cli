// The play queue: the list under the deck on the main player screen.
import { useEffect, useRef, useState } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useMyMusic } from "../../hooks/useMyMusic.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { useFavorites } from "../../stores/favorites.store.tsx";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import TrackRow from "../shell/TrackRow.tsx";

/** How long the "press c again" prompt waits before it gives up. */
const CLEAR_CONFIRM_MS = 3000;

const QUEUE_HINTS: readonly Hint[] = [
  ["Enter", "Play"],
  ["d", "Remove"],
  ["c", "Clear"],
];
const CONFIRM_HINTS: readonly Hint[] = [
  ["c", "Clear the queue"],
  ["Esc", "Keep it"],
];
const EMPTY_HINTS: readonly Hint[] = [["Enter", "Play my music"]];

export default function QueueView() {
  const {
    state: player,
    setQueuePosition,
    resume,
    removeFromQueue,
    clearUpcoming,
  } = usePlayer();
  const { isFavorite } = useFavorites();
  const { start: startMyMusic, status: myMusicStatus } = useMyMusic();
  const queue = player.queue;
  const playingIndex = player.currentTrack ? player.queuePosition : -1;
  const isEmpty = queue.length === 0;

  const { selectedIndex, setSelectedIndex, setPageRows } = useListNavigation(
    queue.length,
    {
      initialIndex: Math.max(0, playingIndex),
      onSelect: index => {
        setQueuePosition(index);
        // Choosing a track means "play this", even if playback was paused.
        if (!player.isPlaying) {
          resume();
        }
      },
    },
  );

  // While the cursor sits on the playing track, move with it to the next one.
  const previousPlaying = useRef(playingIndex);
  useEffect(() => {
    const previous = previousPlaying.current;
    previousPlaying.current = playingIndex;
    if (playingIndex >= 0 && playingIndex !== previous) {
      setSelectedIndex(index => (index === previous ? playingIndex : index));
    }
  }, [playingIndex, setSelectedIndex]);

  // Clearing throws away the whole list, so it takes a second press.
  const [confirmingClear, setConfirmingClear] = useState(false);
  useEffect(() => {
    if (!confirmingClear) {
      return;
    }
    const timer = setTimeout(() => setConfirmingClear(false), CLEAR_CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [confirmingClear]);

  useKeyBinding(["d", "delete"], () => {
    setConfirmingClear(false);
    if (queue.length > 0) {
      removeFromQueue(selectedIndex);
    }
  });
  useKeyBinding(["c"], () => {
    // Nothing to clear when the playing track is all there is.
    const clearable = player.currentTrack ? queue.length > 1 : !isEmpty;
    if (!clearable) {
      return;
    }
    if (!confirmingClear) {
      setConfirmingClear(true);
      return;
    }
    setConfirmingClear(false);
    clearUpcoming();
  });
  // Esc backs out of the prompt instead of leaving the screen.
  useKeyBinding(confirmingClear ? resolveKeybinding("BACK") : [], () =>
    setConfirmingClear(false),
  );
  // An empty queue is never a dead end: Enter starts the listener's music.
  useKeyBinding(isEmpty ? resolveKeybinding("SELECT") : [], () => {
    void startMyMusic();
  });

  const positionWidth = String(queue.length).length;
  const meta = confirmingClear
    ? "press c again to clear"
    : isEmpty
      ? myMusicStatus === "loading"
        ? "loading"
        : "empty"
      : `${selectedIndex + 1}/${queue.length}`;

  return (
    <Screen
      title="Queue"
      meta={meta}
      hints={
        confirmingClear ? CONFIRM_HINTS : isEmpty ? EMPTY_HINTS : QUEUE_HINTS
      }
    >
      {isEmpty ? (
        <Notice kind={myMusicStatus === "empty" ? "warning" : "info"}>
          {myMusicStatus === "loading"
            ? "Looking for your music..."
            : myMusicStatus === "empty"
              ? "Could not find anything to play. Press / to search."
              : "Nothing queued. Press Enter to play your music, / to search."}
        </Notice>
      ) : (
        <ScrollList
          items={queue}
          selectedIndex={selectedIndex}
          onVisibleRowsChange={setPageRows}
          getKey={(track, index) => `${track.videoId}-${index}`}
          renderItem={(track, index, selected) => (
            <TrackRow
              track={track}
              selected={selected}
              position={index + 1}
              positionWidth={positionWidth}
              playing={index === playingIndex}
              favorite={isFavorite(track.videoId)}
            />
          )}
        />
      )}
    </Screen>
  );
}
