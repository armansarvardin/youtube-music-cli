// Listening stats: headline numbers, top tracks and artists, plays per day.
// Everything is sized from the view area, so it never needs to scroll.
import { Box, Text } from "ink";
import { useCallback, useState } from "react";

import { useViewport } from "../../contexts/viewport.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import {
  copyTextToClipboard,
  formatStatsShareCard,
  writeStatsShareFile,
} from "../../services/stats/stats-share.ts";
import { useStats } from "../../stores/stats.store.tsx";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import ListeningTimeline, { getTimelineRows } from "./ListeningTimeline.tsx";
import StatsOverview, {
  getOverviewItems,
  packOverview,
} from "./StatsOverview.tsx";
import TopArtistsList from "./TopArtistsList.tsx";
import TopTracksList from "./TopTracksList.tsx";

const SIDE_BY_SIDE_MIN_COLUMNS = 90;
const COLUMN_GAP = 3;
const HINTS = [
  ["s", "Copy card"],
  ["e", "Export file"],
] as const;

export type StatsLayoutPlan = {
  overviewLines: number;
  sideBySide: boolean;
  trackRows: number;
  artistRows: number;
  /** Zero when there is no room for the chart. */
  timelineBarRows: number;
};

/**
 * Split the view area between the blocks. `rows` is the height left under
 * the screen heading; the counts are how many tracks and artists exist.
 * The lists come first: the chart only gets the rows they can spare, and
 * grows taller as more become free.
 */
export function planStatsLayout(
  rows: number,
  columns: number,
  overviewLines: number,
  trackCount: number,
  artistCount: number,
): StatsLayoutPlan {
  const sideBySide = columns >= SIDE_BY_SIDE_MIN_COLUMNS;
  const headings = sideBySide ? 1 : 2;
  const everything = sideBySide
    ? Math.max(trackCount, artistCount)
    : trackCount + artistCount;
  let left = Math.max(0, rows - overviewLines);

  // Rows of list entries wanted before the chart may be this tall.
  const wanted: ReadonlyArray<readonly [barRows: number, entries: number]> = [
    [6, everything],
    [5, everything],
    [4, everything],
    [3, everything],
    [2, Math.min(everything, sideBySide ? 7 : 8)],
    [1, Math.min(everything, sideBySide ? 3 : 4)],
  ];
  let timelineBarRows = 0;
  for (const [barRows, entries] of wanted) {
    if (left - getTimelineRows(barRows) >= headings + entries) {
      timelineBarRows = barRows;
      break;
    }
  }
  if (timelineBarRows > 0) {
    left -= getTimelineRows(timelineBarRows);
  }

  const listRows = Math.max(0, left - headings);
  if (sideBySide) {
    return {
      overviewLines,
      sideBySide,
      trackRows: Math.min(trackCount, listRows),
      artistRows: Math.min(artistCount, listRows),
      timelineBarRows,
    };
  }

  // Stacked: share the rows, and let one list use what the other leaves.
  const artistRows = Math.min(artistCount, Math.floor(listRows / 2));
  const trackRows = Math.min(trackCount, listRows - artistRows);
  return {
    overviewLines,
    sideBySide,
    trackRows,
    artistRows: Math.min(artistCount, listRows - trackRows),
    timelineBarRows,
  };
}

export default function StatsDashboard() {
  const { theme } = useTheme();
  const { stats } = useStats();
  const { dispatch } = useNavigation();
  const viewport = useViewport();
  const columns = viewport?.columns ?? 80;
  const rows = viewport?.rows ?? 20;
  const [status, setStatus] = useState<string | null>(null);

  useKeyBinding(resolveKeybinding("BACK"), () => {
    dispatch({ category: "GO_BACK" });
  });

  const shareToClipboard = useCallback(() => {
    void (async () => {
      const card = formatStatsShareCard(stats);
      const copied = await copyTextToClipboard(card);
      setStatus(
        copied
          ? "Share card copied to clipboard"
          : "Clipboard unavailable — press E to export to a file",
      );
    })();
  }, [stats]);

  const exportToFile = useCallback(() => {
    void (async () => {
      const card = formatStatsShareCard(stats);
      const filePath = await writeStatsShareFile(card);
      setStatus(`Exported share card to ${filePath}`);
    })();
  }, [stats]);

  useKeyBinding(["s"], shareToClipboard);
  useKeyBinding(["e"], exportToFile);

  const meta = `${stats.totalPlays.toLocaleString()} ${stats.totalPlays === 1 ? "play" : "plays"}`;

  if (stats.totalPlays === 0) {
    return (
      <Screen
        title="Stats"
        meta="no plays yet"
        hints={[]}
      >
        <Notice>Nothing to count yet. Play some music and come back.</Notice>
      </Screen>
    );
  }

  const overviewLines = packOverview(
    getOverviewItems(stats),
    Math.max(10, columns - 2),
    2,
  ).length;
  // One row is the screen heading; a status message borrows one more.
  const plan = planStatsLayout(
    rows - 1 - (status ? 1 : 0),
    columns,
    overviewLines,
    stats.topTracks.length,
    stats.topArtists.length,
  );
  const leftWidth = Math.floor((columns - COLUMN_GAP) / 2);
  const rightWidth = columns - COLUMN_GAP - leftWidth;

  return (
    <Screen
      title="Stats"
      meta={meta}
      hints={HINTS}
    >
      <StatsOverview
        stats={stats}
        columns={columns}
        maxLines={plan.overviewLines}
      />
      {status ? (
        <Box
          flexShrink={0}
          height={1}
          overflow="hidden"
        >
          {/* Cut in the middle: the end of a file path is the useful part. */}
          <Text
            color={theme.colors.success}
            wrap="truncate-middle"
          >
            {"  "}
            {status}
          </Text>
        </Box>
      ) : null}

      {plan.sideBySide ? (
        <Box
          flexDirection="row"
          flexShrink={0}
          gap={COLUMN_GAP}
        >
          <Box
            flexDirection="column"
            width={leftWidth}
          >
            <TopTracksList
              tracks={stats.topTracks}
              maxRows={plan.trackRows}
              width={leftWidth}
            />
          </Box>
          <Box
            flexDirection="column"
            width={rightWidth}
          >
            <TopArtistsList
              artists={stats.topArtists}
              maxRows={plan.artistRows}
              width={rightWidth}
            />
          </Box>
        </Box>
      ) : (
        <>
          <TopTracksList
            tracks={stats.topTracks}
            maxRows={plan.trackRows}
            width={columns}
          />
          <TopArtistsList
            artists={stats.topArtists}
            maxRows={plan.artistRows}
            width={columns}
          />
        </>
      )}

      {plan.timelineBarRows > 0 ? (
        <ListeningTimeline
          buckets={stats.listeningByDay}
          columns={columns}
          barRows={plan.timelineBarRows}
        />
      ) : null}
    </Screen>
  );
}
