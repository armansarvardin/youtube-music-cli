// New releases: albums and singles by section; Enter plays the whole release.
import { useCallback, useEffect, useMemo, useState } from "react";

import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import { getOfflineState } from "../../services/offline/offline-mode.service.ts";
import { getMusicService } from "../../services/youtube-music/api.ts";
import type { Release } from "../../types/youtube-music.types.ts";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import { formatNetworkStatusLabel } from "../../utils/network-status-label.ts";
import MenuRow from "../shell/MenuRow.tsx";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import SectionTabs from "./SectionTabs.tsx";

interface Section {
  title: string;
  releases: Release[];
}

export default function NewReleasesLayout() {
  const { dispatch } = useNavigation();
  const { dispatch: playerDispatch } = usePlayer();
  const [sections, setSections] = useState<Section[]>([]);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  // Set while the tracks of the chosen release are being fetched.
  const [openingTitle, setOpeningTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const showNetworkStatus = getConfigService().get("showNetworkStatus") ?? true;

  useEffect(() => {
    let cancelled = false;
    getMusicService()
      .getNewReleases()
      .then(results => {
        if (!cancelled) {
          setSections(results);
          setIsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load new releases",
          );
          setIsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentSection = sections[sectionIndex];
  const releases = useMemo(
    () => currentSection?.releases ?? [],
    [currentSection],
  );
  const isOpening = openingTitle !== null;

  const playRelease = useCallback(
    (index: number) => {
      const release = releases[index];
      if (release?.browseId) {
        setError(null);
        setOpeningTitle(release.title);
        getMusicService()
          .getReleaseTracks(release.browseId)
          .then(tracks => {
            setOpeningTitle(null);
            if (tracks.length > 0) {
              playerDispatch({ category: "CLEAR_QUEUE" });
              playerDispatch({ category: "SET_QUEUE", queue: tracks });
              playerDispatch({ category: "PLAY", track: tracks[0]! });
            } else {
              setError("No tracks found in release");
            }
          })
          .catch((err: unknown) => {
            setOpeningTitle(null);
            setError(
              err instanceof Error
                ? err.message
                : "Failed to load release tracks",
            );
          });
      }
    },
    [releases, playerDispatch],
  );

  const goBack = useCallback(() => {
    dispatch({ category: "GO_BACK" });
  }, [dispatch]);

  const { selectedIndex, setSelectedIndex, setPageRows } = useListNavigation(
    releases.length,
    // One release at a time: the list waits while a release is opening.
    { enabled: !isOpening, onSelect: playRelease },
  );

  const goToPrevSection = useCallback(() => {
    setSectionIndex(i => Math.max(0, i - 1));
    setSelectedIndex(0);
    setError(null);
  }, [setSelectedIndex]);

  const goToNextSection = useCallback(() => {
    setSectionIndex(i => Math.min(sections.length - 1, i + 1));
    setSelectedIndex(0);
    setError(null);
  }, [sections.length, setSelectedIndex]);

  // In this view the arrows switch sections instead of seeking.
  useKeyBinding(["left"], goToPrevSection);
  useKeyBinding(["right"], goToNextSection);
  useKeyBinding(["h"], goToPrevSection);
  useKeyBinding(["l"], goToNextSection);
  useKeyBinding(resolveKeybinding("BACK"), goBack);

  const hasSections = sections.length > 0;
  const state =
    isLoading || isOpening
      ? "loading"
      : releases.length > 0
        ? `${selectedIndex + 1}/${releases.length}`
        : "empty";
  const network = showNetworkStatus
    ? ` · ${formatNetworkStatusLabel(getOfflineState().isOffline)}`
    : "";

  return (
    <Screen
      title="New Releases"
      meta={`${state}${network}`}
      hints={
        hasSections
          ? [
              [formatKeys(resolveKeybinding("SELECT")), "Play release"],
              ["←→", "Section"],
            ]
          : []
      }
    >
      {isLoading ? (
        <Notice>Loading new releases…</Notice>
      ) : !hasSections ? (
        error ? (
          <Notice kind="error">{error}</Notice>
        ) : (
          <Notice>No new releases found.</Notice>
        )
      ) : (
        <>
          <SectionTabs
            titles={sections.map(section => section.title)}
            activeIndex={sectionIndex}
          />
          {isOpening ? (
            <Notice>Loading {openingTitle}…</Notice>
          ) : error ? (
            <Notice kind="error">{error}</Notice>
          ) : null}
          {releases.length === 0 ? (
            <Notice>Nothing in this section.</Notice>
          ) : (
            <ScrollList
              items={releases}
              selectedIndex={selectedIndex}
              onVisibleRowsChange={setPageRows}
              getKey={(release, index) => `${release.browseId}-${index}`}
              renderItem={(release, _index, selected) => (
                <MenuRow
                  selected={selected}
                  label={release.title}
                  detail={release.artist || undefined}
                />
              )}
            />
          )}
        </>
      )}
    </Screen>
  );
}
