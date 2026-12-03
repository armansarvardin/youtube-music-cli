// Moods and genres: pick a genre, then a playlist of that genre to play.
import { useCallback, useEffect, useMemo, useState } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import { getOfflineState } from "../../services/offline/offline-mode.service.ts";
import { getMusicService } from "../../services/youtube-music/api.ts";
import type { Genre, Release } from "../../types/youtube-music.types.ts";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import { formatNetworkStatusLabel } from "../../utils/network-status-label.ts";
import MenuRow from "../shell/MenuRow.tsx";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";
import SectionTabs from "./SectionTabs.tsx";

interface GenreSection {
  title: string;
  genres: Genre[];
}

export default function GenresLayout() {
  const { dispatch } = useNavigation();
  const { dispatch: playerDispatch } = usePlayer();
  const [sections, setSections] = useState<GenreSection[]>([]);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  // Set while a genre's playlists or a playlist's tracks are being fetched.
  const [openingTitle, setOpeningTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Detail view state
  const [viewMode, setViewMode] = useState<"genres" | "playlists">("genres");
  const [playlists, setPlaylists] = useState<Release[]>([]);
  const [activeGenreTitle, setActiveGenreTitle] = useState("");
  const showNetworkStatus = getConfigService().get("showNetworkStatus") ?? true;

  useEffect(() => {
    let cancelled = false;
    getMusicService()
      .getGenres()
      .then(results => {
        if (!cancelled) {
          setSections(results);
          setIsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load genres",
          );
          setIsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentSection = sections[sectionIndex];
  const genres = useMemo(() => currentSection?.genres ?? [], [currentSection]);
  const inGenres = viewMode === "genres";
  const isOpening = openingTitle !== null;

  const playPlaylist = useCallback(
    (index: number) => {
      const release = playlists[index];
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
              setError("No tracks found in playlist");
            }
          })
          .catch((err: unknown) => {
            setOpeningTitle(null);
            setError(
              err instanceof Error
                ? err.message
                : "Failed to load playlist tracks",
            );
          });
      }
    },
    [playlists, playerDispatch],
  );

  // Two lists, one on screen at a time. Each keeps its own position, so
  // coming back from a genre's playlists lands on that genre again.
  const genreNav = useListNavigation(genres.length, {
    enabled: inGenres && !isOpening,
    onSelect: index => {
      const genre = genres[index];
      if (genre) void loadPlaylistsForGenre(genre);
    },
  });
  const playlistNav = useListNavigation(playlists.length, {
    enabled: !inGenres && !isOpening,
    onSelect: playPlaylist,
  });
  const setPlaylistIndex = playlistNav.setSelectedIndex;
  const setGenreIndex = genreNav.setSelectedIndex;

  const loadPlaylistsForGenre = async (genre: Genre) => {
    setOpeningTitle(genre.title);
    setError(null);
    try {
      const results = await getMusicService().getGenrePlaylists(
        genre.browseId,
        genre.params,
      );
      setPlaylists(results);
      setPlaylistIndex(0);
      setActiveGenreTitle(genre.title);
      setViewMode("playlists");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load playlists");
    } finally {
      setOpeningTitle(null);
    }
  };

  const goBack = useCallback(() => {
    if (viewMode === "playlists") {
      setViewMode("genres");
      setPlaylists([]);
      setError(null);
      return;
    }
    dispatch({ category: "GO_BACK" });
  }, [viewMode, dispatch]);

  const goToPrevSection = useCallback(() => {
    if (!inGenres) return;
    setSectionIndex(i => Math.max(0, i - 1));
    setGenreIndex(0);
    setError(null);
  }, [inGenres, setGenreIndex]);

  const goToNextSection = useCallback(() => {
    if (!inGenres) return;
    setSectionIndex(i => Math.min(sections.length - 1, i + 1));
    setGenreIndex(0);
    setError(null);
  }, [inGenres, sections.length, setGenreIndex]);

  // In this view the arrows switch sections instead of seeking.
  useKeyBinding(["left"], goToPrevSection);
  useKeyBinding(["right"], goToNextSection);
  // Shadow global bindings (e.g. 'l' → Lyrics) while this view is focused.
  useKeyBinding(["h"], goToPrevSection);
  useKeyBinding(["l"], goToNextSection);
  useKeyBinding(resolveKeybinding("BACK"), goBack);

  const hasSections = sections.length > 0;
  const count = inGenres ? genres.length : playlists.length;
  const selectedIndex = inGenres
    ? genreNav.selectedIndex
    : playlistNav.selectedIndex;
  const state =
    isLoading || isOpening
      ? "loading"
      : count > 0
        ? `${selectedIndex + 1}/${count}`
        : "empty";
  const network = showNetworkStatus
    ? ` · ${formatNetworkStatusLabel(getOfflineState().isOffline)}`
    : "";

  const selectKey = formatKeys(resolveKeybinding("SELECT"));
  const hints: readonly Hint[] = !hasSections
    ? []
    : inGenres
      ? [
          [selectKey, "Open"],
          ["←→", "Section"],
        ]
      : [
          [selectKey, "Play playlist"],
          [formatKeys(resolveKeybinding("BACK")), "Genres"],
        ];

  const status = isOpening ? (
    <Notice>Loading {openingTitle}…</Notice>
  ) : error ? (
    <Notice kind="error">{error}</Notice>
  ) : null;

  return (
    <Screen
      title={inGenres ? "Genres" : `Genres · ${activeGenreTitle}`}
      meta={`${state}${network}`}
      hints={hints}
    >
      {isLoading ? (
        <Notice>Loading genres…</Notice>
      ) : !hasSections ? (
        error ? (
          <Notice kind="error">{error}</Notice>
        ) : (
          <Notice>No genres found.</Notice>
        )
      ) : inGenres ? (
        <>
          <SectionTabs
            titles={sections.map(section => section.title)}
            activeIndex={sectionIndex}
          />
          {status}
          {genres.length === 0 ? (
            <Notice>Nothing in this section.</Notice>
          ) : (
            <ScrollList
              items={genres}
              selectedIndex={genreNav.selectedIndex}
              onVisibleRowsChange={genreNav.setPageRows}
              getKey={(genre, index) => `${genre.browseId}-${index}`}
              renderItem={(genre, _index, selected) => (
                <MenuRow
                  selected={selected}
                  label={genre.title}
                />
              )}
            />
          )}
        </>
      ) : (
        <>
          {status}
          {playlists.length === 0 ? (
            <Notice>No playlists found for this genre.</Notice>
          ) : (
            <ScrollList
              items={playlists}
              selectedIndex={playlistNav.selectedIndex}
              onVisibleRowsChange={playlistNav.setPageRows}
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
