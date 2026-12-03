// Suggestions: tracks picked to go with the one that is playing.
import { startTransition, useCallback, useEffect, useState } from "react";

import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { getSmartRecommendations } from "../../services/youtube-music/smart-recommendations.service.ts";
import type { Track } from "../../types/youtube-music.types.ts";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import TrackRow from "../shell/TrackRow.tsx";

type Status = {
  kind: "info" | "success" | "warning";
  text: string;
};

function trackName(track: Track): string {
  const artists = track.artists?.map(artist => artist.name).join(", ");
  return artists ? `${artists} - ${track.title}` : track.title;
}

export default function Suggestions() {
  const { dispatch } = useNavigation();
  const { state: playerState, play, startRadio } = usePlayer();
  const [suggestions, setSuggestions] = useState<Track[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);

  const { selectedIndex, setSelectedIndex, setPageRows } = useListNavigation(
    suggestions.length,
    {
      onSelect: index => {
        const track = suggestions[index];
        if (track) {
          play(track);
        }
      },
    },
  );

  useEffect(() => {
    let active = true;
    if (playerState.currentTrack) {
      const currentTrack = playerState.currentTrack;
      startTransition(() => {
        setIsLoading(true);
      });
      void getSmartRecommendations(currentTrack).then(tracks => {
        if (active) {
          startTransition(() => {
            setSuggestions(tracks);
            setSelectedIndex(0);
            setIsLoading(false);
          });
        }
      });
    }
    return () => {
      active = false;
    };
  }, [playerState.currentTrack, setSelectedIndex]);

  const startDiscovery = useCallback(() => {
    void import("../../services/radio/discovery-queue.service.ts").then(
      ({ DISCOVERY_RADIO_SEED }) => {
        setStatus({ kind: "info", text: "Starting Discovery Queue…" });
        void startRadio(DISCOVERY_RADIO_SEED).then(success => {
          setStatus(
            success
              ? { kind: "success", text: "Discovery Queue started." }
              : { kind: "warning", text: "No discovery tracks available." },
          );
        });
      },
    );
  }, [startRadio]);

  useKeyBinding(["d"], startDiscovery);
  useKeyBinding(resolveKeybinding("BACK"), () => {
    dispatch({ category: "GO_BACK" });
  });

  const currentTrack = playerState.currentTrack;
  const hasSuggestions = suggestions.length > 0;
  const positionWidth = String(suggestions.length).length;

  return (
    <Screen
      title="Suggestions"
      meta={
        isLoading
          ? "loading"
          : hasSuggestions
            ? `${selectedIndex + 1}/${suggestions.length}`
            : "empty"
      }
      hints={[
        ...(hasSuggestions && !isLoading
          ? ([[formatKeys(resolveKeybinding("SELECT")), "Play"]] as const)
          : []),
        ["d", "Discovery Queue"],
      ]}
    >
      {status ? <Notice kind={status.kind}>{status.text}</Notice> : null}
      {isLoading ? (
        <Notice>Loading suggestions…</Notice>
      ) : !hasSuggestions ? (
        <Notice>
          {currentTrack
            ? "No suggestions for this track."
            : "Nothing is playing, so there is nothing to suggest from."}{" "}
          Press d to start the Discovery Queue.
        </Notice>
      ) : (
        <>
          {currentTrack ? (
            <Notice>Based on {trackName(currentTrack)}</Notice>
          ) : null}
          <ScrollList
            items={suggestions}
            selectedIndex={selectedIndex}
            onVisibleRowsChange={setPageRows}
            getKey={(track, index) => `${track.videoId}-${index}`}
            renderItem={(track, index, selected) => (
              <TrackRow
                track={track}
                selected={selected}
                position={index + 1}
                positionWidth={positionWidth}
                playing={currentTrack?.videoId === track.videoId}
              />
            )}
          />
        </>
      )}
    </Screen>
  );
}
