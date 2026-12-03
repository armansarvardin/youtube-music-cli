// One ranked line with a bar: "  1. Tycho - Dive            ━━━━━━──── 5 plays"
import { Box, Text } from "ink";

import { useTheme } from "../../hooks/useTheme.ts";

type Props = {
  position: number;
  /** Width reserved for the position, so labels line up. */
  positionWidth: number;
  label: string;
  /** Dim text after the label. */
  detail?: string;
  value: number;
  /** The value that fills the whole bar. */
  max: number;
  barWidth: number;
  /** Dim text after the bar, e.g. "5 plays". */
  trailing: string;
};

export default function BarRow({
  position,
  positionWidth,
  label,
  detail,
  value,
  max,
  barWidth,
  trailing,
}: Props) {
  const { theme } = useTheme();
  const filled = Math.max(
    1,
    Math.min(barWidth, Math.round((value / Math.max(1, max)) * barWidth)),
  );

  return (
    <Box
      width="100%"
      height={1}
      flexShrink={0}
    >
      <Box flexShrink={0}>
        <Text color={theme.colors.dim}>
          {"  "}
          {String(position).padStart(positionWidth)}.{" "}
        </Text>
      </Box>
      <Box
        flexGrow={1}
        flexBasis={0}
        height={1}
        overflow="hidden"
      >
        <Text wrap="truncate-end">
          {label}
          {detail ? <Text color={theme.colors.dim}> · {detail}</Text> : null}
        </Text>
      </Box>
      <Box flexShrink={0}>
        {/* Thin lines, like the seek bar: full-height blocks on
            neighbouring rows merge into one shape. */}
        <Text color={theme.colors.primary}> {"━".repeat(filled)}</Text>
        <Text color={theme.colors.dim}>
          {"─".repeat(barWidth - filled)} {trailing}
        </Text>
      </Box>
    </Box>
  );
}
