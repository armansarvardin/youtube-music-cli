// Ruled section heading: "── Queue ── [3/42] ─────────────────"
import { Box, Text } from "ink";

import { useTheme } from "../../hooks/useTheme.ts";

type Props = {
  title: string;
  /** Short status shown after the title, e.g. "3/42". */
  meta?: string;
};

const RULE = "─".repeat(400);

export default function SectionHeader({ title, meta }: Props) {
  const { theme } = useTheme();

  return (
    <Box
      flexShrink={0}
      height={1}
    >
      <Box flexShrink={0}>
        <Text
          bold
          color={theme.colors.accent}
        >
          ── {title}{" "}
        </Text>
        {meta ? <Text color={theme.colors.dim}>── [{meta}] </Text> : null}
      </Box>
      {/* The rule takes the rest of the line and is clipped to it. */}
      <Box
        flexGrow={1}
        flexBasis={0}
        height={1}
        overflow="hidden"
      >
        <Text color={theme.colors.dim}>{RULE}</Text>
      </Box>
    </Box>
  );
}
