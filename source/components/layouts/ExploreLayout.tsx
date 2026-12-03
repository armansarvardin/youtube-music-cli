// Explore / Genre browsing view — shows curated sections from YouTube Music
import { useCallback, useEffect, useMemo, useState } from "react";

import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { getMusicService } from "../../services/youtube-music/api.ts";
import type { Track } from "../../types/youtube-music.types.ts";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import TrackRow from "../shell/TrackRow.tsx";
import SectionTabs from "./SectionTabs.tsx";

interface Section {
  title: string;
  tracks: Track[];
}

/** The API fills in "Unknown" for items without an artist; leave it out. */
function withoutPlaceholderArtist(track: Track): Track {
  const artists = (track.artists ?? []).filter(
    artist => artist.name && artist.name !== "Unknown",
  );
  return artists.length === (track.artists ?? []).length
    ? track
    : { ...track, artists };
}

export default function ExploreLayout() {
  const { dispatch } = useNavigation();
  const { play, state: playerState } = usePlayer();
  const [sections, setSections] = useState<Section[]>([]);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getMusicService()
      .getExploreSections()
      .then(results => {
        if (!cancelled) {
          setSections(results);
          setIsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load explore",
          );
          setIsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentSection = sections[sectionIndex];
  const tracks = useMemo(() => currentSection?.tracks ?? [], [currentSection]);

  const { selectedIndex, setSelectedIndex, setPageRows } = useListNavigation(
    tracks.length,
    {
      onSelect: index => {
        const track = tracks[index];
        if (track) play(track);
      },
    },
  );

  const goToPrevSection = useCallback(() => {
    setSectionIndex(i => Math.max(0, i - 1));
    setSelectedIndex(0);
  }, [setSelectedIndex]);

  const goToNextSection = useCallback(() => {
    setSectionIndex(i => Math.min(sections.length - 1, i + 1));
    setSelectedIndex(0);
  }, [sections.length, setSelectedIndex]);

  const goBack = useCallback(() => {
    dispatch({ category: "GO_BACK" });
  }, [dispatch]);

  useKeyBinding(resolveKeybinding("BACK"), goBack);
  // In this view the arrows switch sections instead of seeking.
  useKeyBinding(["left"], goToPrevSection);
  useKeyBinding(["right"], goToNextSection);
  // Section navigation. These intentionally shadow the global single-key
  // bindings (e.g. 'l' for lyrics) while this view is focused — dispatch is
  // LIFO so the focused view wins and globals resume when leaving.
  useKeyBinding(["h"], goToPrevSection);
  useKeyBinding(["l"], goToNextSection);

  const hasSections = sections.length > 0;
  const positionWidth = String(tracks.length).length;

  return (
    <Screen
      title="Explore"
      meta={
        isLoading
          ? "loading"
          : tracks.length > 0
            ? `${selectedIndex + 1}/${tracks.length}`
            : "empty"
      }
      hints={
        hasSections
          ? [
              [formatKeys(resolveKeybinding("SELECT")), "Play"],
              ["←→", "Section"],
            ]
          : []
      }
    >
      {isLoading ? (
        <Notice>Loading explore sections…</Notice>
      ) : error ? (
        <Notice kind="error">{error}</Notice>
      ) : !hasSections ? (
        <Notice>No sections found.</Notice>
      ) : (
        <>
          <SectionTabs
            titles={sections.map(section => section.title)}
            activeIndex={sectionIndex}
          />
          {tracks.length === 0 ? (
            <Notice>Nothing in this section.</Notice>
          ) : (
            <ScrollList
              items={tracks}
              selectedIndex={selectedIndex}
              onVisibleRowsChange={setPageRows}
              getKey={(track, index) => `${track.videoId}-${index}`}
              renderItem={(track, index, selected) => (
                <TrackRow
                  track={withoutPlaceholderArtist(track)}
                  selected={selected}
                  position={index + 1}
                  positionWidth={positionWidth}
                  playing={playerState.currentTrack?.videoId === track.videoId}
                />
              )}
            />
          )}
        </>
      )}
    </Screen>
  );
}
