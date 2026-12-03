// The play queue: the list under the deck on the main player screen.
import { Box } from "ink";
import { useEffect, useRef } from "react";

import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { useFavorites } from "../../stores/favorites.store.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import SectionHeader from "../shell/SectionHeader.tsx";
import TrackRow from "../shell/TrackRow.tsx";

export default function QueueView() {
  const {
    state: player,
    setQueuePosition,
    resume,
    removeFromQueue,
    clearQueue,
  } = usePlayer();
  const { isFavorite } = useFavorites();
  const queue = player.queue;
  const playingIndex = player.currentTrack ? player.queuePosition : -1;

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

  useKeyBinding(["d", "delete"], () => {
    if (queue.length > 0) {
      removeFromQueue(selectedIndex);
    }
  });
  useKeyBinding(["c"], clearQueue);

  const positionWidth = String(queue.length).length;

  return (
    <Box
      flexDirection="column"
      flexGrow={1}
    >
      <SectionHeader
        title="Queue"
        meta={
          queue.length > 0 ? `${selectedIndex + 1}/${queue.length}` : "empty"
        }
      />
      <ScrollList
        items={queue}
        selectedIndex={selectedIndex}
        onVisibleRowsChange={setPageRows}
        getKey={(track, index) => `${track.videoId}-${index}`}
        emptyText="  Nothing queued. Press / to search or 2 to browse."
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
    </Box>
  );
}
