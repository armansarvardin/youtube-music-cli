// Keys: every shortcut in one scrollable list (replaces the old help page,
// which was taller than most terminals).
import { Box, Text } from "ink";

import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useListNavigation } from "../../hooks/useListNavigation.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import type { KEYBINDINGS } from "../../utils/constants.ts";
import { formatKeys } from "../../utils/key-labels.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import ScrollList from "../shell/ScrollList.tsx";
import SectionHeader from "../shell/SectionHeader.tsx";

type Action = keyof typeof KEYBINDINGS;

type Row =
  | { kind: "heading"; label: string }
  | { kind: "key"; keys: string; label: string };

const KEY_COLUMN_WIDTH = 22;

function heading(label: string): Row {
  return { kind: "heading", label };
}

function keysFor(...actions: Action[]): string {
  return actions
    .map(action => formatKeys(resolveKeybinding(action)))
    .join("  ");
}

function bound(action: Action, label: string): Row {
  return { kind: "key", keys: keysFor(action), label };
}

function fixed(keys: string, label: string): Row {
  return { kind: "key", keys, label };
}

function buildRows(): Row[] {
  return [
    heading("Playback"),
    bound("PLAY_PAUSE", "Play / pause"),
    bound("NEXT", "Next track"),
    bound("PREVIOUS", "Previous track"),
    fixed(keysFor("SEEK_BACKWARD", "SEEK_FORWARD"), "Seek 5 seconds"),
    fixed(
      keysFor("SEEK_BACKWARD_LARGE", "SEEK_FORWARD_LARGE"),
      "Seek 30 seconds",
    ),
    fixed(keysFor("VOLUME_UP", "VOLUME_DOWN"), "Volume up / down"),
    fixed(keysFor("SPEED_DOWN", "SPEED_UP"), "Slower / faster"),
    bound("SHUFFLE", "Toggle shuffle"),
    bound("REPEAT", "Cycle repeat (off, all, one)"),
    bound("AUTOPLAY_TOGGLE", "Toggle autoplay"),
    bound("TOGGLE_FAVORITE", "Favorite the playing track"),
    bound("TOGGLE_RADIO", "Start / stop radio from the playing track"),
    bound("EQUALIZER_CYCLE", "Cycle equalizer preset"),
    bound("GAPLESS_TOGGLE", "Toggle gapless playback"),
    bound("CROSSFADE_CYCLE", "Cycle crossfade duration"),
    fixed(
      keysFor("AB_LOOP_A", "AB_LOOP_B", "AB_LOOP_CLEAR"),
      "A-B loop: set start, set end, clear",
    ),
    bound("TOGGLE_SUBTITLES", "Toggle subtitles"),

    heading("Moving around"),
    fixed("↑ ↓  k j", "Move up / down (the mouse wheel works too)"),
    fixed("PgUp  PgDn", "Move a page"),
    fixed("Home  End", "Jump to the first / last row"),
    fixed("Enter", "Open or play the selected row"),
    bound("BACK", "Back"),
    bound("QUIT", "Back, or quit from the first screen"),
    fixed("Ctrl+C", "Quit"),

    heading("Screens"),
    fixed("1", "Queue"),
    fixed("2", "Browse"),
    fixed("3", "Search"),
    fixed("4", "Favorites"),
    fixed("5", "Playlists"),
    bound("SEARCH", "Search"),
    bound("HOME", "Browse"),
    bound("FAVORITES_VIEW", "Favorites"),
    bound("PLAYLISTS", "Playlists"),
    bound("SMART_PLAYLISTS", "Smart playlists"),
    bound("ACCOUNT_LIBRARY", "Account library"),
    bound("HISTORY", "Queue and history"),
    bound("SUGGESTIONS", "Suggestions"),
    bound("NEW_RELEASES", "New releases"),
    bound("GENRES", "Genres"),
    fixed("e", "Explore"),
    bound("RADIO_STREAMS", "Radio streams"),
    bound("LIVE_STREAMS", "Live streams"),
    bound("MOOD_RADIO", "Mood radio"),
    bound("AI_PLAYLIST", "AI playlist"),
    bound("OFFLINE_QUEUE", "Offline downloads"),
    bound("STATS_VIEW", "Listening stats"),
    fixed("l", "Lyrics"),
    bound("PLUGINS", "Plugins"),
    bound("SETTINGS", "Settings"),
    bound("HELP", "This list"),
    fixed("v", "Mini player"),

    heading("Queue"),
    fixed("Enter", "Play the selected track"),
    fixed("d  Del", "Remove the selected track"),
    fixed("c", "Clear the queue"),

    heading("Search results"),
    fixed("Tab", "Switch search type"),
    bound("ADD_TO_QUEUE", "Add to queue"),
    bound("PLAY_NEXT", "Play next"),
    bound("CREATE_MIX", "Create a mix playlist"),
    bound("DOWNLOAD", "Download"),
    fixed(
      keysFor("DECREASE_RESULTS", "INCREASE_RESULTS"),
      "Fewer / more results",
    ),

    heading("Playlists"),
    bound("CREATE_PLAYLIST", "Create playlist"),
    bound("ADD_TO_PLAYLIST", "Add to playlist"),
    bound("REMOVE_FROM_PLAYLIST", "Remove from playlist"),
    bound("DELETE_PLAYLIST", "Delete playlist"),

    heading("App"),
    bound("DETACH", "Quit but keep the music playing"),
    bound("RESUME_BACKGROUND", "Take back control of background playback"),
    bound("REFRESH_NETWORK", "Re-check the network"),
  ];
}

export default function KeysView() {
  const { theme } = useTheme();
  const { dispatch } = useNavigation();
  const rows = buildRows();
  const { selectedIndex, setPageRows } = useListNavigation(rows.length);

  useKeyBinding(resolveKeybinding("SELECT"), () => {
    dispatch({ category: "GO_BACK" });
  });

  return (
    <Box
      flexDirection="column"
      flexGrow={1}
    >
      <SectionHeader
        title="Keys"
        meta={`${selectedIndex + 1}/${rows.length}`}
      />
      <ScrollList
        items={rows}
        selectedIndex={selectedIndex}
        onVisibleRowsChange={setPageRows}
        renderItem={(row, _index, selected) => (
          <Text wrap="truncate-end">
            <Text
              bold
              color={theme.colors.accent}
            >
              {selected ? "> " : "  "}
            </Text>
            {row.kind === "heading" ? (
              <Text
                bold
                color={theme.colors.accent}
              >
                {row.label}
              </Text>
            ) : (
              <>
                <Text bold={selected}>
                  {"  "}
                  {row.keys.padEnd(KEY_COLUMN_WIDTH)}
                </Text>
                <Text color={selected ? undefined : theme.colors.dim}>
                  {row.label}
                </Text>
              </>
            )}
          </Text>
        )}
      />
    </Box>
  );
}
