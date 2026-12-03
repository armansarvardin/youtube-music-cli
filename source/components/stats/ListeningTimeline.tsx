// Plays per day as a small column chart, one column per day.
import { Box, Text } from "ink";

import { useTheme } from "../../hooks/useTheme.ts";
import type { ListeningTimeBucket } from "../../types/stats.types.ts";
import Notice from "../shell/Notice.tsx";
import SectionHeader from "../shell/SectionHeader.tsx";

type Props = {
  buckets: ListeningTimeBucket[];
  /** Width of the view area. */
  columns: number;
  /** Height of the columns, in terminal rows. */
  barRows: number;
};

// Eighths of a cell, so a column three rows tall has 24 steps.
const LEVELS = [" ", "▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"];
const STEPS_PER_ROW = LEVELS.length - 1;
const INDENT = 2;
const WIDE_COLUMN = 6; // "MM-DD" plus a gap
const NARROW_COLUMN = 3; // "DD" plus a gap

/** Rows the chart takes for a given column height (heading, bars, labels). */
export function getTimelineRows(barRows: number): number {
  return barRows + 2;
}

/**
 * Height of one day's column in eighths of a cell. A day with any plays
 * always shows at least one step.
 */
export function getColumnSteps(
  playCount: number,
  maxPlays: number,
  barRows: number,
): number {
  if (playCount <= 0 || maxPlays <= 0) {
    return 0;
  }
  const steps = Math.round((playCount / maxPlays) * barRows * STEPS_PER_ROW);
  return Math.max(1, Math.min(barRows * STEPS_PER_ROW, steps));
}

/** The character for one cell of a column: `row` 0 is the top row. */
export function getCell(steps: number, row: number, barRows: number): string {
  const below = (barRows - 1 - row) * STEPS_PER_ROW;
  const level = Math.max(0, Math.min(STEPS_PER_ROW, steps - below));
  return LEVELS[level] ?? " ";
}

export default function ListeningTimeline({
  buckets,
  columns,
  barRows,
}: Props) {
  const { theme } = useTheme();
  const available = Math.max(NARROW_COLUMN, columns - INDENT);
  const columnWidth =
    available >= buckets.length * WIDE_COLUMN ? WIDE_COLUMN : NARROW_COLUMN;
  const visible = buckets.slice(-Math.floor(available / columnWidth));
  const maxPlays = Math.max(...visible.map(bucket => bucket.playCount), 0);
  const rows = Array.from({ length: Math.max(1, barRows) }, (_, row) => row);

  return (
    <Box
      flexDirection="column"
      flexShrink={0}
    >
      <SectionHeader
        title={`Last ${visible.length || buckets.length} Days`}
        meta={
          maxPlays > 0
            ? `busiest day ${maxPlays} ${maxPlays === 1 ? "play" : "plays"}`
            : undefined
        }
      />
      {visible.length === 0 ? <Notice>No listening data yet.</Notice> : null}
      {visible.length > 0
        ? rows.map(row => (
            <Box
              key={row}
              height={1}
              overflow="hidden"
            >
              <Text wrap="truncate-end">
                {" ".repeat(INDENT)}
                {visible.map(bucket => {
                  const steps = getColumnSteps(
                    bucket.playCount,
                    maxPlays,
                    rows.length,
                  );
                  // A quiet day still gets a faint baseline.
                  const baseline = steps === 0 && row === rows.length - 1;
                  const cell = baseline
                    ? LEVELS[1]!
                    : getCell(steps, row, rows.length);
                  return (
                    <Text
                      key={bucket.date}
                      color={baseline ? theme.colors.dim : theme.colors.primary}
                    >
                      {cell.repeat(columnWidth - 1)}{" "}
                    </Text>
                  );
                })}
              </Text>
            </Box>
          ))
        : null}
      {visible.length > 0 ? (
        <Box
          height={1}
          overflow="hidden"
        >
          <Text
            color={theme.colors.dim}
            wrap="truncate-end"
          >
            {" ".repeat(INDENT)}
            {visible
              .map(bucket =>
                (columnWidth === WIDE_COLUMN
                  ? bucket.date.slice(5)
                  : bucket.date.slice(8)
                ).padEnd(columnWidth),
              )
              .join("")}
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}
