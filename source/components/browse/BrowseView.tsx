// Browse: the start screen. One list of everywhere you can go, with the
// shortcut that jumps straight there.
import { Box, Text } from "ink";

import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { usePlayer } from "../../hooks/usePlayer.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import { getMusicService } from "../../services/youtube-music/api.ts";
import { useFavorites } from "../../stores/favorites.store.tsx";
import type { Track } from "../../types/youtube-music.types.ts";
import { type KEYBINDINGS, VIEW } from "../../utils/constants.ts";
import { ICONS } from "../../utils/icons.ts";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import ScrollList from "../shell/ScrollList.tsx";
import SectionHeader from "../shell/SectionHeader.tsx";

type ViewName = (typeof VIEW)[keyof typeof VIEW];

type Destination = {
  icon: string;
  label: string;
  /** Shortcut shown on the right. */
  keys?: string;
  view?: ViewName;
  action?: () => void;
};

// "≡" rather than ICONS.PLAYLIST ("☰"): terminals draw that one a single
// column wide while Ink measures it as two, which shifts the rest of the row.
const LIST_ICON = "≡";

const RANDOM_QUERIES = [
  "top hits",
  "popular songs",
  "trending music",
  "chill vibes",
  "rock classics",
  "indie hits",
  "hip hop bangers",
  "electronic dance",
  "acoustic favorites",
  "feel good music",
  "jazz essentials",
  "r&b hits",
];

function shortcut(action: keyof typeof KEYBINDINGS): string {
  return formatKeys(resolveKeybinding(action));
}

export default function BrowseView() {
  const { theme } = useTheme();
  const { dispatch } = useNavigation();
  const { play, startRadio } = usePlayer();
  const { favorites } = useFavorites();

  const playRandomSong = () => {
    const query =
      RANDOM_QUERIES[Math.floor(Math.random() * RANDOM_QUERIES.length)]!;
    getMusicService()
      .search(query, { type: "songs", limit: 10 })
      .then(response => {
        const tracks = response.results
          .filter(result => result.type === "song")
          .map(result => result.data as Track);
        const track = tracks[Math.floor(Math.random() * tracks.length)];
        if (track) {
          play(track, { clearQueue: true });
        }
      })
      .catch(() => {});
  };

  const playRandomFavorite = () => {
    const track = favorites[Math.floor(Math.random() * favorites.length)];
    if (track) {
      play(track, { clearQueue: true });
    }
  };

  const startDiscoveryQueue = () => {
    void import("../../services/radio/discovery-queue.service.ts").then(
      ({ DISCOVERY_RADIO_SEED }) => {
        void startRadio(DISCOVERY_RADIO_SEED);
      },
    );
  };

  const destinations: Destination[] = [
    {
      icon: ICONS.MAGNIFY,
      label: "Search",
      keys: shortcut("SEARCH"),
      view: VIEW.SEARCH,
    },
    { icon: ICONS.PLAY, label: "Queue", keys: "1", view: VIEW.PLAYER },
    {
      icon: ICONS.HEART,
      label: "Favorites",
      keys: shortcut("FAVORITES_VIEW"),
      view: VIEW.FAVORITES,
    },
    {
      icon: LIST_ICON,
      label: "Playlists",
      keys: shortcut("PLAYLISTS"),
      view: VIEW.PLAYLISTS,
    },
    {
      icon: LIST_ICON,
      label: "Smart Playlists",
      keys: shortcut("SMART_PLAYLISTS"),
      view: VIEW.SMART_PLAYLISTS,
    },
    {
      icon: LIST_ICON,
      label: "Account Library",
      keys: shortcut("ACCOUNT_LIBRARY"),
      view: VIEW.ACCOUNT_LIBRARY,
    },
    {
      icon: ICONS.CLOCK,
      label: "History",
      keys: shortcut("HISTORY"),
      view: VIEW.HISTORY,
    },
    { icon: ICONS.TRENDING, label: "Trending", view: VIEW.TRENDING },
    {
      icon: ICONS.NEW,
      label: "New Releases",
      keys: shortcut("NEW_RELEASES"),
      view: VIEW.NEW_RELEASES,
    },
    { icon: ICONS.MAGNIFY, label: "Explore", keys: "e", view: VIEW.EXPLORE },
    {
      icon: LIST_ICON,
      label: "Genres",
      keys: shortcut("GENRES"),
      view: VIEW.GENRES,
    },
    {
      icon: ICONS.RADIO,
      label: "Radio Streams",
      keys: shortcut("RADIO_STREAMS"),
      view: VIEW.RADIO,
    },
    {
      icon: ICONS.LIVE_STREAM,
      label: "Live Streams",
      keys: shortcut("LIVE_STREAMS"),
      view: VIEW.LIVE_STREAMS,
    },
    {
      icon: ICONS.MOOD,
      label: "Mood Radio",
      keys: shortcut("MOOD_RADIO"),
      view: VIEW.MOOD_RADIO,
    },
    {
      icon: ICONS.AUTOPLAY,
      label: "Discovery Queue",
      action: startDiscoveryQueue,
    },
    { icon: ICONS.DICE, label: "Play a Random Song", action: playRandomSong },
    {
      icon: ICONS.VOLUME,
      label: "Play a Random Favorite",
      action: playRandomFavorite,
    },
    {
      icon: ICONS.AI,
      label: "AI Playlist",
      keys: shortcut("AI_PLAYLIST"),
      view: VIEW.AI_PLAYLIST,
    },
    {
      icon: ICONS.FILE_DOWNLOAD,
      label: "Offline Downloads",
      keys: shortcut("OFFLINE_QUEUE"),
      view: VIEW.OFFLINE,
    },
    { icon: "¶", label: "Lyrics", keys: "l", view: VIEW.LYRICS },
    {
      icon: "∑",
      label: "Listening Stats",
      keys: shortcut("STATS_VIEW"),
      view: VIEW.STATS,
    },
    {
      icon: "+",
      label: "Plugins",
      keys: shortcut("PLUGINS"),
      view: VIEW.PLUGINS,
    },
    {
      icon: "*",
      label: "Settings",
      keys: shortcut("SETTINGS"),
      view: VIEW.SETTINGS,
    },
    { icon: "?", label: "Keys", keys: shortcut("HELP"), view: VIEW.HELP },
  ];

  const open = (index: number) => {
    const destination = destinations[index];
    if (destination?.action) {
      destination.action();
    } else if (destination?.view) {
      dispatch({ category: "NAVIGATE", view: destination.view });
    }
  };

  const { selectedIndex, setPageRows } = useListNavigation(
    destinations.length,
    { onSelect: open },
  );

  return (
    <Box
      flexDirection="column"
      flexGrow={1}
    >
      <SectionHeader
        title="Browse"
        meta={`${selectedIndex + 1}/${destinations.length}`}
      />
      <ScrollList
        items={destinations}
        selectedIndex={selectedIndex}
        onVisibleRowsChange={setPageRows}
        getKey={destination => destination.label}
        renderItem={(destination, _index, selected) => (
          <Box width="100%">
            <Text
              bold
              color={theme.colors.accent}
            >
              {selected ? "> " : "  "}
            </Text>
            <Text color={selected ? theme.colors.primary : theme.colors.dim}>
              {destination.icon.padEnd(2)}{" "}
            </Text>
            <Box flexGrow={1}>
              <Text
                bold={selected}
                wrap="truncate-end"
              >
                {destination.label}
              </Text>
            </Box>
            {destination.keys ? (
              <Text color={theme.colors.dim}>{destination.keys}</Text>
            ) : null}
          </Box>
        )}
      />
    </Box>
  );
}
