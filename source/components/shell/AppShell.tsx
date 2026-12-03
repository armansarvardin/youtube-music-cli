// The frame every view lives in: the player deck on top, the current view
// (plus the status panel when there is room) in the middle, key hints at the
// bottom. It always fills the terminal exactly, so nothing ever scrolls off.
import { Box, type DOMElement, useBoxMetrics, useWindowSize } from "ink";
import { type ReactNode, useMemo, useRef, useState } from "react";

import { type Hint, HintsProvider } from "../../contexts/hints.context.tsx";
import { ViewportProvider } from "../../contexts/viewport.context.tsx";
import { VIEW } from "../../utils/constants.ts";
import Deck from "./Deck.tsx";
import HintBar from "./HintBar.tsx";
import StatusPanel, { STATUS_PANEL_WIDTH } from "./StatusPanel.tsx";

const PANEL_GAP = 3;
/** Views that need the whole width, so the status panel steps aside. */
const FULL_WIDTH_VIEWS: ReadonlySet<string> = new Set([
  VIEW.LYRICS,
  VIEW.STATS,
  VIEW.AI_CHAT,
  VIEW.AI_RECOMMENDATIONS,
]);
const MIN_WIDTH_FOR_PANEL = 96;

const VIEW_TITLES: Record<string, string> = {
  [VIEW.PLAYER]: "Queue",
  [VIEW.HOME]: "Browse",
  [VIEW.SEARCH]: "Search",
  [VIEW.SEARCH_HISTORY]: "Search History",
  [VIEW.PLAYLISTS]: "Playlists",
  [VIEW.SMART_PLAYLISTS]: "Smart Playlists",
  [VIEW.SUGGESTIONS]: "Suggestions",
  [VIEW.HISTORY]: "History",
  [VIEW.SETTINGS]: "Settings",
  [VIEW.FAVORITES]: "Favorites",
  [VIEW.ACCOUNT_LIBRARY]: "Library",
  [VIEW.PLUGINS]: "Plugins",
  [VIEW.CONFIG]: "Config",
  [VIEW.LYRICS]: "Lyrics",
  [VIEW.KEYBINDINGS]: "Keybindings",
  [VIEW.TRENDING]: "Trending",
  [VIEW.EXPLORE]: "Explore",
  [VIEW.NEW_RELEASES]: "New Releases",
  [VIEW.GENRES]: "Genres",
  [VIEW.IMPORT]: "Import",
  [VIEW.EXPORT_PLAYLISTS]: "Export",
  [VIEW.HELP]: "Keys",
  [VIEW.AI_CHAT]: "AI Chat",
  [VIEW.AI_RECOMMENDATIONS]: "AI Picks",
  [VIEW.AI_PLAYLIST]: "AI Playlist",
  [VIEW.STATS]: "Stats",
  [VIEW.RADIO]: "Radio",
  [VIEW.LIVE_STREAMS]: "Live",
  [VIEW.MOOD_RADIO]: "Mood Radio",
  [VIEW.LOGIN]: "Account",
  [VIEW.OFFLINE]: "Offline",
};

/** Rows for the spectrum: generous on tall terminals, gone on short ones. */
export function getVisualizerRows(terminalRows: number): number {
  if (terminalRows >= 44) return 7;
  if (terminalRows >= 36) return 5;
  if (terminalRows >= 28) return 3;
  return 0;
}

type Props = {
  view: string;
  children: ReactNode;
};

export default function AppShell({ view, children }: Props) {
  const { columns, rows } = useWindowSize();
  const paddingX = columns >= 100 ? 3 : 1;
  const paddingTop = rows >= 30 ? 1 : 0;
  const width = Math.max(20, columns - paddingX * 2);
  const visualizerRows = getVisualizerRows(rows);

  const showPanel = !FULL_WIDTH_VIEWS.has(view) && width >= MIN_WIDTH_FOR_PANEL;
  const viewColumns = showPanel
    ? width - STATUS_PANEL_WIDTH - PANEL_GAP
    : width;

  const [viewHints, setViewHints] = useState<readonly Hint[] | null>(null);
  const viewRef = useRef<DOMElement>(null);
  const { height: measuredRows } = useBoxMetrics(viewRef);
  // Until the first layout pass, assume the deck and hint bar take ~8 rows.
  const viewRows =
    measuredRows > 0
      ? measuredRows
      : Math.max(3, rows - paddingTop - visualizerRows - 8);

  const viewport = useMemo(
    () => ({ columns: viewColumns, rows: viewRows }),
    [viewColumns, viewRows],
  );

  return (
    <Box
      flexDirection="column"
      height={rows}
      paddingX={paddingX}
      paddingTop={paddingTop}
    >
      <Deck
        width={width}
        visualizerRows={visualizerRows}
        viewTitle={VIEW_TITLES[view] ?? view}
      />

      <Box
        flexGrow={1}
        flexDirection="row"
        gap={PANEL_GAP}
      >
        <Box
          ref={viewRef}
          flexGrow={1}
          flexDirection="column"
          overflow="hidden"
        >
          {/* Absolutely positioned so a tall view is clipped instead of
              pushing the hint bar off screen; minHeight lets views that
              grow fill the area. */}
          <Box
            position="absolute"
            width="100%"
            minHeight={viewRows}
            flexDirection="column"
          >
            <ViewportProvider value={viewport}>
              <HintsProvider value={setViewHints}>{children}</HintsProvider>
            </ViewportProvider>
          </Box>
        </Box>
        {showPanel ? <StatusPanel /> : null}
      </Box>

      {/* A blank line above the hints, when the terminal can spare it. */}
      <Box
        flexShrink={0}
        marginTop={rows >= 30 ? 1 : 0}
      >
        <HintBar
          view={view}
          viewHints={viewHints}
        />
      </Box>
    </Box>
  );
}
