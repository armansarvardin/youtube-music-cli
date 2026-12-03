// Internet radio: favorites, the built-in stations and Radio Browser results
// in one list, with a filter and a country switch.
import { Text } from "ink";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useKeyboardBlocker } from "../../hooks/useKeyboardBlocker.tsx";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import {
  getRadioFavorites,
  isRadioFavorite,
  toggleRadioFavorite,
} from "../../services/radio-stations/radio-favorites.service.ts";
import {
  getBuiltinStations,
  loadBrowseStations,
  loadRandomStation,
  loadSearchStations,
} from "../../services/radio-stations/radio-stations.service.ts";
import type { RadioStation } from "../../types/radio-station.types.ts";
import { RADIO_COUNTRY_OPTIONS } from "../../types/radio-station.types.ts";
import { ICONS } from "../../utils/icons.ts";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import InputLine from "../shell/InputLine.tsx";
import MenuRow from "../shell/MenuRow.tsx";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ScrollList from "../shell/ScrollList.tsx";

type ListMode = "browse" | "search";

// Only stations can be selected; the other rows give the list its sections.
type ListRow =
  | { kind: "header"; id: string; label: string }
  | { kind: "spacer"; id: string }
  | { kind: "note"; id: string; label: string }
  | { kind: "station"; id: string; station: RadioStation };

function buildRows(
  favorites: readonly RadioStation[],
  builtins: readonly RadioStation[],
  remote: RadioStation[],
  remoteLabel: string,
  emptyRemoteNote: string | null,
): ListRow[] {
  const rows: ListRow[] = [];
  const favoriteIds = new Set(favorites.map(station => station.id));
  const startSection = (id: string, label: string) => {
    if (rows.length > 0) {
      rows.push({ kind: "spacer", id: `gap-${id}` });
    }
    rows.push({ kind: "header", id: `hdr-${id}`, label });
  };

  if (favorites.length > 0) {
    startSection("fav", "Favorites");
    for (const station of favorites) {
      rows.push({ kind: "station", id: `fav-${station.id}`, station });
    }
  }

  const localStations = builtins.filter(
    station => !favoriteIds.has(station.id),
  );
  if (localStations.length > 0) {
    startSection("local", "Local");
    for (const station of localStations) {
      rows.push({ kind: "station", id: station.id, station });
    }
  }

  startSection("remote", remoteLabel);
  const remoteStations = remote.filter(station => !favoriteIds.has(station.id));
  for (const station of remoteStations) {
    rows.push({ kind: "station", id: station.id, station });
  }
  if (remoteStations.length === 0 && emptyRemoteNote) {
    rows.push({ kind: "note", id: "note-remote", label: emptyRemoteNote });
  }

  return rows;
}

function countryLabel(code: string): string {
  return (
    RADIO_COUNTRY_OPTIONS.find(option => option.code === code)?.label ?? code
  );
}

function friendlyNetworkError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (
    message.includes("ECONNRESET") ||
    message.includes("ECONNREFUSED") ||
    message.includes("ETIMEDOUT") ||
    message.includes("abort") ||
    message.includes("fetch failed")
  ) {
    return "Network error talking to Radio Browser (will retry / use cache)";
  }
  return message;
}

export default function RadioStationsList() {
  const { theme } = useTheme();
  const { playStream, state: playerState } = usePlayer();
  const { dispatch } = useNavigation();
  const builtins = getBuiltinStations();

  const [favorites, setFavorites] = useState<readonly RadioStation[]>(() =>
    getRadioFavorites(),
  );
  const [remote, setRemote] = useState<RadioStation[]>([]);
  const [mode, setMode] = useState<ListMode>("browse");
  const [countryIndex, setCountryIndex] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useKeyboardBlocker(isSearching);

  const country =
    RADIO_COUNTRY_OPTIONS[countryIndex] ?? RADIO_COUNTRY_OPTIONS[0]!;

  const remoteLabel =
    mode === "search" && searchQuery.trim()
      ? `Search: ${searchQuery.trim()}`
      : `Browse · ${country.label}`;
  const emptyRemoteNote = loading
    ? "Loading stations…"
    : error
      ? null
      : mode === "search"
        ? "No stations found"
        : "No remote stations loaded";

  const listRows = useMemo(
    () => buildRows(favorites, builtins, remote, remoteLabel, emptyRemoteNote),
    [favorites, builtins, remote, remoteLabel, emptyRemoteNote],
  );

  // Row index of every station, in list order: the cursor moves over these.
  const stationRowIndexes = useMemo(
    () =>
      listRows
        .map((row, index) => (row.kind === "station" ? index : -1))
        .filter(index => index >= 0),
    [listRows],
  );

  const stationAt = useCallback(
    (position: number): RadioStation | null => {
      const row = listRows[stationRowIndexes[position] ?? -1];
      return row?.kind === "station" ? row.station : null;
    },
    [listRows, stationRowIndexes],
  );

  const playAt = useCallback(
    (position: number) => {
      const station = stationAt(position);
      if (station) {
        playStream(station);
      }
    },
    [stationAt, playStream],
  );

  const {
    selectedIndex: stationPosition,
    setSelectedIndex: setStationPosition,
    setPageRows,
  } = useListNavigation(stationRowIndexes.length, {
    enabled: !isSearching,
    onSelect: playAt,
  });
  const selectedRowIndex = stationRowIndexes[stationPosition] ?? 0;

  const loadBrowse = useCallback(async (countrycode: string) => {
    setLoading(true);
    setError(null);
    try {
      const list = await loadBrowseStations({ countrycode, limit: 50 });
      setRemote(list.remote);
      setMode("browse");
      setFavorites(getRadioFavorites());
      const cacheNote = list.fromCache
        ? list.stale
          ? " · cached (offline)"
          : " · cached"
        : "";
      setStatus(
        `${list.remote.length} ${countryLabel(countrycode)} stations${cacheNote}`,
      );
      return true;
    } catch (loadError) {
      setRemote([]);
      setError(friendlyNetworkError(loadError));
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const list = await loadBrowseStations({
          countrycode: country.code,
          limit: 50,
        });
        if (cancelled) {
          return;
        }
        setRemote(list.remote);
        setMode("browse");
        setFavorites(getRadioFavorites());
        const cacheNote = list.fromCache
          ? list.stale
            ? " · cached (offline)"
            : " · cached"
          : "";
        setStatus(
          `${list.remote.length} ${countryLabel(country.code)} stations${cacheNote}`,
        );
      } catch (loadError) {
        if (cancelled) {
          return;
        }
        setRemote([]);
        setError(friendlyNetworkError(loadError));
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [country.code]);

  const goBack = useCallback(() => {
    if (isSearching) {
      setIsSearching(false);
      return;
    }

    if (mode === "search") {
      setSearchQuery("");
      void loadBrowse(country.code);
      return;
    }

    dispatch({ category: "GO_BACK" });
  }, [dispatch, isSearching, mode, loadBrowse, country.code]);

  const startSearch = useCallback(() => {
    setIsSearching(true);
    setSearchQuery("");
    setError(null);
    setStatus("Type a station name, then Enter");
  }, []);

  const submitSearch = useCallback(async () => {
    const query = searchQuery.trim();
    setIsSearching(false);
    if (!query) {
      return;
    }

    setLoading(true);
    setError(null);
    setStatus(`Searching “${query}”…`);
    try {
      const list = await loadSearchStations(query);
      const currentFavorites = getRadioFavorites();
      const favoriteIds = new Set(currentFavorites.map(station => station.id));
      setRemote(list.remote);
      setMode("search");
      setFavorites(currentFavorites);
      setStatus(`${list.remote.length} results for “${query}”`);
      // Put the cursor on the first result, which sits below the favorites
      // and the built-in stations.
      const hasResults = list.remote.some(
        station => !favoriteIds.has(station.id),
      );
      setStationPosition(
        hasResults
          ? currentFavorites.length +
              builtins.filter(station => !favoriteIds.has(station.id)).length
          : 0,
      );
    } catch (searchError) {
      setError(friendlyNetworkError(searchError));
    } finally {
      setLoading(false);
    }
  }, [builtins, searchQuery, setStationPosition]);

  const playRandom = useCallback(async () => {
    setStatus("Picking random station…");
    setError(null);
    try {
      const station = await loadRandomStation({ countrycode: country.code });
      if (!station) {
        setStatus("No random station found");
        return;
      }

      setStatus(`Random: ${station.name}`);
      playStream(station);
    } catch (randomError) {
      setError(friendlyNetworkError(randomError));
    }
  }, [playStream, country.code]);

  const cycleCountry = useCallback(() => {
    if (isSearching || mode === "search") {
      return;
    }

    setCountryIndex(prev => (prev + 1) % RADIO_COUNTRY_OPTIONS.length);
    setStationPosition(0);
  }, [isSearching, mode, setStationPosition]);

  const toggleFavoriteSelected = useCallback(() => {
    const station = stationAt(stationPosition);
    if (!station) {
      return;
    }

    const added = toggleRadioFavorite(station);
    setFavorites(getRadioFavorites());
    setStatus(
      added
        ? `Favorited ${station.name}`
        : `Removed ${station.name} from favorites`,
    );
  }, [stationAt, stationPosition]);

  useKeyBinding(resolveKeybinding("QUIT"), goBack);
  useKeyBinding(resolveKeybinding("BACK"), goBack, { bypassBlock: true });
  useKeyBinding(resolveKeybinding("SEARCH"), startSearch);
  useKeyBinding(["r"], () => {
    void playRandom();
  });
  useKeyBinding(["c"], cycleCountry);
  useKeyBinding(["f"], toggleFavoriteSelected);

  const playingId =
    playerState.playbackMode === "stream"
      ? (playerState.currentStation?.id ?? null)
      : null;

  const findKey = formatKeys(resolveKeybinding("SEARCH"));
  const hints: Hint[] = isSearching
    ? [
        ["Enter", "Find"],
        ["Esc", "Cancel"],
      ]
    : mode === "search"
      ? [
          ["Enter", "Play"],
          [findKey, "Find"],
          ["f", "Favorite"],
          ["r", "Random"],
          ["Esc", "All stations"],
        ]
      : [
          ["Enter", "Play"],
          [findKey, "Find"],
          ["c", "Country"],
          ["f", "Favorite"],
          ["r", "Random"],
        ];

  const scope = mode === "search" ? "search" : country.label;
  const position =
    stationRowIndexes.length > 0
      ? `${stationPosition + 1}/${stationRowIndexes.length}`
      : "none";

  return (
    <Screen
      title="Radio"
      meta={loading ? `${scope} · loading` : `${scope} · ${position}`}
      hints={hints}
    >
      {isSearching ? (
        <InputLine
          label="Find"
          value={searchQuery}
          onChange={setSearchQuery}
          onSubmit={() => {
            void submitSearch();
          }}
          placeholder="station name…"
        />
      ) : null}
      <ScrollList
        items={listRows}
        selectedIndex={selectedRowIndex}
        onVisibleRowsChange={setPageRows}
        getKey={row => row.id}
        renderItem={(row, index) => {
          if (row.kind === "spacer") {
            return <Text> </Text>;
          }

          if (row.kind === "header") {
            return (
              <Text
                bold
                color={theme.colors.accent}
                wrap="truncate-end"
              >
                {"  "}
                {row.label}
              </Text>
            );
          }

          if (row.kind === "note") {
            return (
              <Text
                color={theme.colors.dim}
                wrap="truncate-end"
              >
                {"     "}
                {row.label}
              </Text>
            );
          }

          const { station } = row;
          const isPlaying = station.id === playingId;
          return (
            <MenuRow
              selected={!isSearching && index === selectedRowIndex}
              icon={isRadioFavorite(station.id) ? ICONS.HEART : ""}
              label={station.name}
              detail={
                [station.region, station.genre].filter(Boolean).join(" · ") ||
                undefined
              }
              active={isPlaying}
              trailing={isPlaying ? "LIVE" : undefined}
            />
          );
        }}
      />
      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : status ? (
        <Notice>{status}</Notice>
      ) : null}
    </Screen>
  );
}
