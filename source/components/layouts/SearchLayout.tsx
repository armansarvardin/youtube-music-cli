// Search view: the query, its type and filters, then the results.
import { Box, Text } from "ink";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { type Hint, useViewHints } from "../../contexts/hints.context.tsx";
import { useViewport } from "../../contexts/viewport.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useKeyboardBlocker } from "../../hooks/useKeyboardBlocker.tsx";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import { useYouTubeMusic } from "../../hooks/useYouTubeMusic.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import { getOfflineState } from "../../services/offline/offline-mode.service.ts";
import type {
  SearchDurationFilter,
  SearchResult,
} from "../../types/youtube-music.types.ts";
import { VIEW } from "../../utils/constants.ts";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import { formatNetworkStatusLabel } from "../../utils/network-status-label.ts";
import { applySearchFilters } from "../../utils/search-filters.ts";
import SearchBar from "../search/SearchBar.tsx";
import SearchResults from "../search/SearchResults.tsx";
import InputLine from "../shell/InputLine.tsx";
import Notice from "../shell/Notice.tsx";
import SectionHeader from "../shell/SectionHeader.tsx";

type FilterField = "artist" | "album" | "year";

const FILTER_LABELS: Record<FilterField, string> = {
  artist: "Artist",
  album: "Album",
  year: "Year",
};

const DURATION_ORDER: SearchDurationFilter[] = [
  "all",
  "short",
  "medium",
  "long",
];

/** Columns the filter line needs to also name the key for each filter. */
const MIN_COLUMNS_FOR_FILTER_KEYS = 92;

const TYPING_HINTS: readonly Hint[] = [
  ["Enter", "Find"],
  ["Tab", "Type"],
  ["Esc", "Back"],
];

const FILTER_HINTS: readonly Hint[] = [
  ["Enter", "Save"],
  ["Esc", "Cancel"],
];

function FilterTag({
  label,
  value,
  keys,
}: {
  label: string;
  value?: string;
  keys?: string;
}) {
  const { theme } = useTheme();
  const isSet = Boolean(value);

  return (
    <Text color={theme.colors.dim}>
      {label}{" "}
      <Text
        bold={isSet}
        color={isSet ? theme.colors.accent : theme.colors.dim}
      >
        [{value || "Any"}]
      </Text>
      {keys ? ` ${keys}` : ""}
    </Text>
  );
}

function SearchLayout() {
  const { theme } = useTheme();
  const viewport = useViewport();
  const { state: navState, dispatch } = useNavigation();
  const { isLoading, error, search } = useYouTubeMusic();
  const [rawResults, setRawResults] = useState<SearchResult[]>([]);
  const filteredResults = useMemo(
    () => applySearchFilters(rawResults, navState.searchFilters),
    [rawResults, navState.searchFilters],
  );
  const [isTyping, setIsTyping] = useState(true);
  const showNetworkStatus = getConfigService().get("showNetworkStatus") ?? true;
  const [isSearching, setIsSearching] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastAutoSearchedQueryRef = useRef<string | null>(null);
  const [editingFilter, setEditingFilter] = useState<FilterField | null>(null);
  const [filterDraft, setFilterDraft] = useState("");

  // Block global shortcuts while editing a filter value so typing doesn't
  // trigger app actions. Escape still works via the bypass BACK handler.
  useKeyboardBlocker(editingFilter !== null);

  const handleFilterSubmit = useCallback(
    (value: string) => {
      if (!editingFilter) return;
      dispatch({
        category: "SET_SEARCH_FILTERS",
        filters: { [editingFilter]: value.trim() },
      });
      setEditingFilter(null);
      setFilterDraft("");
    },
    [dispatch, editingFilter],
  );

  const beginFilterEdit = useCallback(
    (field: FilterField) => {
      setEditingFilter(field);
      setFilterDraft(navState.searchFilters[field] ?? "");
    },
    [navState.searchFilters],
  );

  const cycleDurationFilter = useCallback(() => {
    const currentIndex = DURATION_ORDER.indexOf(
      navState.searchFilters.duration ?? "all",
    );
    const nextIndex = (currentIndex + 1) % DURATION_ORDER.length;
    const nextDuration = DURATION_ORDER[nextIndex];
    dispatch({
      category: "SET_SEARCH_FILTERS",
      filters: { duration: nextDuration },
    });
  }, [dispatch, navState.searchFilters.duration]);

  // Handle search action
  const performSearch = useCallback(
    async (query: string, limitOverride?: number) => {
      if (!query || isSearching) return;

      setIsSearching(true);
      const response = await search(query, {
        type: navState.searchType,
        limit: limitOverride ?? navState.searchLimit,
      });

      if (response) {
        setRawResults(response.results);
        dispatch({ category: "SET_SELECTED_RESULT", index: 0 });
        dispatch({ category: "SET_HAS_SEARCHED", hasSearched: true });
        // Defer focus switch to avoid consuming the same Enter key
        // Use longer delay to ensure key event has been fully processed
        setTimeout(() => setIsTyping(false), 100);
      }
      setIsSearching(false);
    },
    [search, navState.searchType, navState.searchLimit, dispatch, isSearching],
  );

  // Adjust results limit and re-run search when results are showing
  const increaseLimit = useCallback(() => {
    const nextLimit = Math.min(50, navState.searchLimit + 5);
    dispatch({ category: "SET_SEARCH_LIMIT", limit: nextLimit });
    const query = navState.searchQuery.trim();
    if (navState.hasSearched && query) {
      void performSearch(query, nextLimit);
    }
  }, [
    navState.searchLimit,
    navState.searchQuery,
    navState.hasSearched,
    dispatch,
    performSearch,
  ]);

  const decreaseLimit = useCallback(() => {
    const nextLimit = Math.max(1, navState.searchLimit - 5);
    dispatch({ category: "SET_SEARCH_LIMIT", limit: nextLimit });
    const query = navState.searchQuery.trim();
    if (navState.hasSearched && query) {
      void performSearch(query, nextLimit);
    }
  }, [
    navState.searchLimit,
    navState.searchQuery,
    navState.hasSearched,
    dispatch,
    performSearch,
  ]);

  useKeyBinding(resolveKeybinding("INCREASE_RESULTS"), increaseLimit, {
    bypassBlock: true,
  });
  useKeyBinding(resolveKeybinding("DECREASE_RESULTS"), decreaseLimit, {
    bypassBlock: true,
  });

  // Open search history
  const goToHistory = useCallback(() => {
    if (!isTyping) {
      dispatch({ category: "NAVIGATE", view: VIEW.SEARCH_HISTORY });
    }
  }, [isTyping, dispatch]);

  useKeyBinding(["h"], goToHistory);
  useKeyBinding(
    resolveKeybinding("SEARCH_FILTER_ARTIST"),
    () => beginFilterEdit("artist"),
    {
      bypassBlock: true,
    },
  );
  useKeyBinding(
    resolveKeybinding("SEARCH_FILTER_ALBUM"),
    () => beginFilterEdit("album"),
    {
      bypassBlock: true,
    },
  );
  useKeyBinding(
    resolveKeybinding("SEARCH_FILTER_YEAR"),
    () => beginFilterEdit("year"),
    {
      bypassBlock: true,
    },
  );
  useKeyBinding(
    resolveKeybinding("SEARCH_FILTER_DURATION"),
    cycleDurationFilter,
    {
      bypassBlock: true,
    },
  );

  // Initial search if query is in state (usually from CLI flags)
  useEffect(() => {
    const query = navState.searchQuery.trim();
    if (!query || navState.hasSearched) {
      return;
    }

    if (lastAutoSearchedQueryRef.current === query) {
      return;
    }

    lastAutoSearchedQueryRef.current = query;
    queueMicrotask(() => {
      void performSearch(query);
    });
  }, [navState.searchQuery, navState.hasSearched, performSearch]);

  // Handle going back (staged): cancel filter edit first, then return from
  // results to typing, then leave the search view. Registered with
  // bypassBlock so Escape works while the search/filter inputs are focused.
  const goBack = useCallback(() => {
    if (editingFilter) {
      setEditingFilter(null);
      setFilterDraft("");
      return;
    }
    if (!isTyping) {
      setIsTyping(true); // Back to typing if in results
      dispatch({ category: "SET_HAS_SEARCHED", hasSearched: false });
    } else {
      dispatch({ category: "GO_BACK" });
    }
  }, [editingFilter, isTyping, dispatch]);

  useKeyBinding(resolveKeybinding("BACK"), goBack, { bypassBlock: true });

  const handleMixCreated = useCallback((message: string) => {
    setActionMessage(message);
    if (actionTimeoutRef.current) {
      clearTimeout(actionTimeoutRef.current);
    }
    actionTimeoutRef.current = setTimeout(() => {
      setActionMessage(null);
      actionTimeoutRef.current = null;
    }, 4000);
  }, []);

  const handleDownloadStatus = useCallback((message: string) => {
    setActionMessage(message);
    if (actionTimeoutRef.current) {
      clearTimeout(actionTimeoutRef.current);
    }
    // Downloads can take minutes; keep status visible between track updates.
    const clearAfterMs = message.startsWith("[") ? 90_000 : 8_000;
    actionTimeoutRef.current = setTimeout(() => {
      setActionMessage(null);
      actionTimeoutRef.current = null;
    }, clearAfterMs);
  }, []);

  useEffect(() => {
    return () => {
      if (actionTimeoutRef.current) {
        clearTimeout(actionTimeoutRef.current);
      }
    };
  }, []);

  // Reset search state when leaving view
  useEffect(() => {
    return () => {
      setRawResults([]);
      dispatch({ category: "SET_HAS_SEARCHED", hasSearched: false });
      dispatch({ category: "SET_SEARCH_QUERY", query: "" });
      lastAutoSearchedQueryRef.current = null;
    };
  }, [dispatch]);

  useEffect(() => {
    if (
      filteredResults.length > 0 &&
      navState.selectedResult >= filteredResults.length
    ) {
      dispatch({ category: "SET_SELECTED_RESULT", index: 0 });
    }
  }, [dispatch, filteredResults.length, navState.selectedResult]);

  const durationFilter =
    navState.searchFilters.duration && navState.searchFilters.duration !== "all"
      ? navState.searchFilters.duration
      : undefined;
  const showFilterKeys =
    (viewport?.columns ?? MIN_COLUMNS_FOR_FILTER_KEYS) >=
    MIN_COLUMNS_FOR_FILTER_KEYS;
  const filterKeys = (action: Parameters<typeof resolveKeybinding>[0]) =>
    showFilterKeys ? formatKeys(resolveKeybinding(action)) : undefined;

  const searching = isLoading || isSearching;
  const showResults = !isLoading && navState.hasSearched;
  const resultCount = filteredResults.length;

  const resultHints = useMemo<readonly Hint[]>(
    () => [
      ["Enter", "Play"],
      [formatKeys(resolveKeybinding("ADD_TO_QUEUE")), "Queue"],
      [formatKeys(resolveKeybinding("PLAY_NEXT")), "Next"],
      [formatKeys(resolveKeybinding("CREATE_MIX")), "Mix"],
      ["Esc", "Edit"],
    ],
    [],
  );
  useViewHints(
    editingFilter ? FILTER_HINTS : isTyping ? TYPING_HINTS : resultHints,
  );

  return (
    <Box
      flexDirection="column"
      flexGrow={1}
    >
      <SectionHeader
        title="Search"
        meta={`limit ${navState.searchLimit}${
          showNetworkStatus
            ? ` · ${formatNetworkStatusLabel(getOfflineState().isOffline)}`
            : ""
        }`}
      />

      <SearchBar
        isActive={!editingFilter && isTyping && !isSearching}
        tabEnabled={!editingFilter}
        onInput={input => {
          void performSearch(input);
        }}
      />

      {editingFilter ? (
        <InputLine
          label={`${FILTER_LABELS[editingFilter]} filter`}
          value={filterDraft}
          onChange={setFilterDraft}
          onSubmit={handleFilterSubmit}
          placeholder="type a value, leave empty for any"
        />
      ) : (
        <Box
          flexShrink={0}
          height={1}
          overflow="hidden"
        >
          <Text
            color={theme.colors.dim}
            wrap="truncate-end"
          >
            {"  "}Filter{" "}
            <FilterTag
              label="Artist"
              value={navState.searchFilters.artist?.trim()}
              keys={filterKeys("SEARCH_FILTER_ARTIST")}
            />
            {" · "}
            <FilterTag
              label="Album"
              value={navState.searchFilters.album?.trim()}
              keys={filterKeys("SEARCH_FILTER_ALBUM")}
            />
            {" · "}
            <FilterTag
              label="Year"
              value={navState.searchFilters.year?.trim()}
              keys={filterKeys("SEARCH_FILTER_YEAR")}
            />
            {" · "}
            <FilterTag
              label="Length"
              value={durationFilter}
              keys={filterKeys("SEARCH_FILTER_DURATION")}
            />
          </Text>
        </Box>
      )}

      {searching ? <Notice>Searching…</Notice> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}

      {showResults ? (
        <>
          <SectionHeader
            title="Results"
            meta={
              resultCount > 0
                ? `${Math.min(navState.selectedResult, resultCount - 1) + 1}/${resultCount}`
                : "none"
            }
          />
          <SearchResults
            results={filteredResults}
            selectedIndex={navState.selectedResult}
            isActive={!isTyping}
            onMixCreated={handleMixCreated}
            onDownloadStatus={handleDownloadStatus}
          />
          {resultCount === 0 && !error ? (
            <Notice>
              {rawResults.length > 0
                ? "Nothing matches the filters. Esc edits the search."
                : "No results found. Esc edits the search."}
            </Notice>
          ) : null}
        </>
      ) : null}

      {actionMessage ? <Notice kind="success">{actionMessage}</Notice> : null}
    </Box>
  );
}

export default React.memo(SearchLayout);
