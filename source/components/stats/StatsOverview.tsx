// The headline numbers, as "Label value" pairs packed onto one or two lines.
import { Box, Text } from "ink";

import { useTheme } from "../../hooks/useTheme.ts";
import type { ListeningStats } from "../../types/stats.types.ts";

export type OverviewItem = readonly [label: string, value: string];

const ITEM_GAP = 3;
const INDENT = 2;

type Props = {
  stats: ListeningStats;
  /** Width of the view area. */
  columns: number;
  maxLines?: number;
};

function formatMinutes(minutes: number): string {
  if (minutes < 60) {
    return `${minutes}m`;
  }

  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function getOverviewItems(stats: ListeningStats): OverviewItem[] {
  const items: OverviewItem[] = [
    ["Plays", stats.totalPlays.toLocaleString()],
    ["Time", formatMinutes(stats.totalListeningMinutes)],
    ["Avg/day", formatMinutes(stats.averageDailyMinutes)],
    ["Streak", `${stats.currentStreak}d`],
    ["Best streak", `${stats.longestStreak}d`],
    ["Tracks", stats.uniqueTracks.toLocaleString()],
    ["Artists", stats.uniqueArtists.toLocaleString()],
  ];
  if (stats.firstPlayDate) {
    items.push(["Since", stats.firstPlayDate]);
  }
  return items;
}

/**
 * Fill lines of at most `width` characters with as many items as fit, in
 * order. Items that do not fit on the last allowed line are left out.
 */
export function packOverview(
  items: readonly OverviewItem[],
  width: number,
  maxLines: number,
): OverviewItem[][] {
  const lines: OverviewItem[][] = [];
  let line: OverviewItem[] = [];
  let used = 0;

  for (const item of items) {
    const length = item[0].length + 1 + item[1].length;
    const needed = line.length === 0 ? length : used + ITEM_GAP + length;
    if (line.length > 0 && needed > width) {
      lines.push(line);
      if (lines.length >= maxLines) {
        return lines;
      }
      line = [item];
      used = length;
    } else {
      line.push(item);
      used = needed;
    }
  }

  if (line.length > 0 && lines.length < maxLines) {
    lines.push(line);
  }
  return lines;
}

export default function StatsOverview({ stats, columns, maxLines = 2 }: Props) {
  const { theme } = useTheme();
  const lines = packOverview(
    getOverviewItems(stats),
    Math.max(10, columns - INDENT),
    maxLines,
  );

  return (
    <Box
      flexDirection="column"
      flexShrink={0}
    >
      {lines.map(line => (
        <Box
          key={line[0]?.[0]}
          height={1}
          overflow="hidden"
        >
          <Text wrap="truncate-end">
            {" ".repeat(INDENT)}
            {line.map(([label, value], index) => (
              <Text key={label}>
                {index > 0 ? " ".repeat(ITEM_GAP) : ""}
                <Text color={theme.colors.dim}>{label} </Text>
                <Text
                  bold
                  color={theme.colors.primary}
                >
                  {value}
                </Text>
              </Text>
            ))}
          </Text>
        </Box>
      ))}
    </Box>
  );
}
